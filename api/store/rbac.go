package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"tempmail/model"

	"github.com/google/uuid"
)

var (
	ErrAccountFrozen   = errors.New("account is frozen")
	ErrAccountExpired  = errors.New("account has expired")
	ErrKeyExpired      = errors.New("api key has expired")
	ErrLastAdmin       = errors.New("cannot disable, demote, or delete the last active admin")
	ErrDefaultGroupDel = errors.New("cannot delete the default public domain group")
)

const DefaultDomainGroupName = "公共池"

// initRBACDefaults ensures the built-in default group exists and performs idempotent
// one-time backfills for existing production SQLite databases.
func (s *Store) initRBACDefaults(ctx context.Context) error {
	// 1. Ensure default group "公共池" exists
	var defaultGroupID int
	err := s.db.QueryRowContext(ctx, `SELECT id FROM domain_groups WHERE is_default = 1 LIMIT 1`).Scan(&defaultGroupID)
	if err == sql.ErrNoRows {
		res, insErr := s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO domain_groups (name, description, is_default) VALUES (?, ?, 1)`,
			DefaultDomainGroupName, "默认公共域名池，普通账号默认可访问",
		)
		if insErr != nil {
			return fmt.Errorf("seed default domain group: %w", insErr)
		}
		id, _ := res.LastInsertId()
		if id > 0 {
			defaultGroupID = int(id)
		} else {
			_ = s.db.QueryRowContext(ctx, `SELECT id FROM domain_groups WHERE name = ? LIMIT 1`, DefaultDomainGroupName).Scan(&defaultGroupID)
			_, _ = s.db.ExecContext(ctx, `UPDATE domain_groups SET is_default = 1 WHERE id = ?`, defaultGroupID)
		}
	} else if err != nil {
		return fmt.Errorf("check default domain group: %w", err)
	}

	// 2. One-time backfill: existing domains -> 公共池, existing accounts -> 公共池
	if done, _ := s.GetSetting(ctx, "migration_v2_domain_groups_done"); done != "true" {
		if defaultGroupID > 0 {
			if _, err := s.db.ExecContext(ctx,
				`INSERT OR IGNORE INTO domain_group_members (group_id, domain_id)
				 SELECT ?, id FROM domains WHERE owner_account_id = ''`,
				defaultGroupID,
			); err != nil {
				return fmt.Errorf("backfill domain group members: %w", err)
			}
			if _, err := s.db.ExecContext(ctx,
				`INSERT OR IGNORE INTO account_domain_groups (account_id, group_id)
				 SELECT id, ? FROM accounts`,
				defaultGroupID,
			); err != nil {
				return fmt.Errorf("backfill account domain groups: %w", err)
			}
		}
		_ = s.SetSetting(ctx, "migration_v2_domain_groups_done", "true")
	}

	// 3. Idempotent backfill: ensure every account with legacy api_key has an api_keys row
	rows, err := s.db.QueryContext(ctx,
		`SELECT a.id, a.api_key FROM accounts a
		 WHERE a.api_key != ''
		   AND NOT EXISTS (SELECT 1 FROM api_keys k WHERE k.key_value = a.api_key)`)
	if err != nil {
		return fmt.Errorf("query legacy api keys: %w", err)
	}
	type pair struct {
		acctID string
		keyVal string
	}
	var pairs []pair
	for rows.Next() {
		var p pair
		if err := rows.Scan(&p.acctID, &p.keyVal); err == nil {
			pairs = append(pairs, p)
		}
	}
	rows.Close()

	for _, p := range pairs {
		_, _ = s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO api_keys (id, account_id, name, key_value, scope, allowed_domain_ids)
			 VALUES (?, ?, '主密钥', ?, 'read_write', '[]')`,
			uuid.New().String(), p.acctID, p.keyVal,
		)
	}

	return nil
}

func (s *Store) GetDefaultDomainGroupID(ctx context.Context) (int, error) {
	var id int
	err := s.db.QueryRowContext(ctx, `SELECT id FROM domain_groups WHERE is_default = 1 LIMIT 1`).Scan(&id)
	return id, err
}

// ==================== Account Scan & CRUD ====================

type rowScanner interface {
	Scan(dest ...any) error
}

func scanAccountRow(sc rowScanner) (*model.Account, error) {
	var a model.Account
	var id, createdAt, updatedAt string
	var isAdmin, isActive, canSubmit int
	var expiresAt sql.NullString
	var maxActive, maxPinned, rateLimit sql.NullInt64

	if err := sc.Scan(
		&id, &a.Username, &a.APIKey, &a.Remark, &isAdmin, &isActive, &expiresAt,
		&maxActive, &maxPinned, &rateLimit, &canSubmit, &createdAt, &updatedAt,
	); err != nil {
		return nil, err
	}
	a.ID = parseUUID(id)
	a.IsAdmin = isAdmin == 1
	a.IsActive = isActive == 1
	a.CanSubmitDomain = canSubmit == 1
	a.ExpiresAt = parseNullPtrTime(expiresAt)
	if maxActive.Valid {
		v := int(maxActive.Int64)
		a.MaxActiveMailboxes = &v
	}
	if maxPinned.Valid {
		v := int(maxPinned.Int64)
		a.MaxPinnedMailboxes = &v
	}
	if rateLimit.Valid {
		v := int(rateLimit.Int64)
		a.RateLimit = &v
	}
	a.CreatedAt = parseTime(createdAt)
	a.UpdatedAt = parseTime(updatedAt)
	return &a, nil
}

func (s *Store) GetAccountByID(ctx context.Context, accountID uuid.UUID) (*model.Account, error) {
	row := s.db.QueryRowContext(ctx,
		`SELECT id, username, api_key, remark, is_admin, is_active, expires_at,
		        max_active_mailboxes, max_pinned_mailboxes, rate_limit, can_submit_domain,
		        created_at, updated_at
		 FROM accounts WHERE id = ?`, accountID.String(),
	)
	a, err := scanAccountRow(row)
	if err != nil {
		return nil, err
	}
	_ = s.enrichAccountMetadata(ctx, a)
	return a, nil
}

func (s *Store) enrichAccountMetadata(ctx context.Context, a *model.Account) error {
	aid := a.ID.String()

	// Group IDs
	gRows, err := s.db.QueryContext(ctx, `SELECT group_id FROM account_domain_groups WHERE account_id = ? ORDER BY group_id`, aid)
	if err == nil {
		groups := []int{}
		for gRows.Next() {
			var gid int
			if gRows.Scan(&gid) == nil {
				groups = append(groups, gid)
			}
		}
		gRows.Close()
		a.GroupIDs = groups
	}

	// Direct Domain IDs
	dRows, err := s.db.QueryContext(ctx, `SELECT domain_id FROM account_domains WHERE account_id = ? ORDER BY domain_id`, aid)
	if err == nil {
		doms := []int{}
		for dRows.Next() {
			var did int
			if dRows.Scan(&did) == nil {
				doms = append(doms, did)
			}
		}
		dRows.Close()
		a.DomainIDs = doms
	}

	// Counts
	_ = s.db.QueryRowContext(ctx,
		`SELECT
		   (SELECT COUNT(*) FROM mailboxes WHERE account_id = ? AND (is_pinned = 1 OR datetime(expires_at) > datetime('now'))),
		   (SELECT COUNT(*) FROM mailboxes WHERE account_id = ? AND is_pinned = 1),
		   (SELECT COUNT(*) FROM api_keys WHERE account_id = ?)`,
		aid, aid, aid,
	).Scan(&a.ActiveMailboxesCount, &a.PinnedMailboxesCount, &a.KeysCount)

	return nil
}

func (s *Store) CountActiveAdmins(ctx context.Context) (int, error) {
	var count int
	err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM accounts
		 WHERE is_admin = 1 AND is_active = 1
		   AND (expires_at IS NULL OR expires_at = '' OR datetime(expires_at) > datetime('now'))`,
	).Scan(&count)
	return count, err
}

func (s *Store) CreateAccountWithOptions(ctx context.Context, req model.CreateAccountReq) (*model.Account, error) {
	apiKey := generateAPIKey()
	if req.IsAdmin {
		apiKey = "tm_admin_" + apiKey
	}
	id := uuid.New()
	now := time.Now().UTC()
	canSubmit := true
	if req.CanSubmitDomain != nil {
		canSubmit = *req.CanSubmitDomain
	}

	var expiresArg any = nil
	if req.ExpiresAt != nil {
		expiresArg = req.ExpiresAt.UTC().Format(time.RFC3339)
	}
	var maxActiveArg any = nil
	if req.MaxActiveMailboxes != nil {
		maxActiveArg = *req.MaxActiveMailboxes
	}
	var maxPinnedArg any = nil
	if req.MaxPinnedMailboxes != nil {
		maxPinnedArg = *req.MaxPinnedMailboxes
	}
	var rateLimitArg any = nil
	if req.RateLimit != nil {
		rateLimitArg = *req.RateLimit
	}

	_, err := s.db.ExecContext(ctx,
		`INSERT INTO accounts (
			id, username, api_key, remark, is_admin, is_active, expires_at,
			max_active_mailboxes, max_pinned_mailboxes, rate_limit, can_submit_domain
		 ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
		id.String(), strings.TrimSpace(req.Username), apiKey, strings.TrimSpace(req.Remark),
		boolToInt(req.IsAdmin), expiresArg, maxActiveArg, maxPinnedArg, rateLimitArg, boolToInt(canSubmit),
	)
	if err != nil {
		return nil, err
	}

	// Insert initial primary key in api_keys
	_, _ = s.db.ExecContext(ctx,
		`INSERT INTO api_keys (id, account_id, name, key_value, scope, allowed_domain_ids)
		 VALUES (?, ?, '主密钥', ?, 'read_write', '[]')`,
		uuid.New().String(), id.String(), apiKey,
	)

	// Domain group grants: default to 公共池 when neither group_ids nor domain_ids specified
	groupIDs := req.GroupIDs
	if req.GroupIDs == nil && len(req.DomainIDs) == 0 {
		if defID, err := s.GetDefaultDomainGroupID(ctx); err == nil && defID > 0 {
			groupIDs = []int{defID}
		}
	}
	for _, gid := range groupIDs {
		_, _ = s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO account_domain_groups (account_id, group_id) VALUES (?, ?)`,
			id.String(), gid,
		)
	}
	for _, did := range req.DomainIDs {
		_, _ = s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO account_domains (account_id, domain_id) VALUES (?, ?)`,
			id.String(), did,
		)
	}

	acct, err := s.GetAccountByID(ctx, id)
	if err != nil {
		return &model.Account{
			ID: id, Username: req.Username, APIKey: apiKey, Remark: strings.TrimSpace(req.Remark),
			IsAdmin: req.IsAdmin, IsActive: true, ExpiresAt: req.ExpiresAt,
			MaxActiveMailboxes: req.MaxActiveMailboxes, MaxPinnedMailboxes: req.MaxPinnedMailboxes,
			RateLimit: req.RateLimit, CanSubmitDomain: canSubmit,
			GroupIDs: groupIDs, DomainIDs: req.DomainIDs, KeysCount: 1,
			CreatedAt: now, UpdatedAt: now,
		}, nil
	}
	return acct, nil
}

func (s *Store) UpdateAccount(ctx context.Context, accountID uuid.UUID, req model.UpdateAccountReq) (*model.Account, error) {
	current, err := s.GetAccountByID(ctx, accountID)
	if err != nil {
		return nil, err
	}

	// Protect against leaving 0 active admins
	nextIsAdmin := current.IsAdmin
	if req.IsAdmin != nil {
		nextIsAdmin = *req.IsAdmin
	}
	nextIsActive := current.IsActive
	if req.IsActive != nil {
		nextIsActive = *req.IsActive
	}
	if current.IsAdmin && current.IsActive && (!nextIsAdmin || !nextIsActive) {
		cnt, err := s.CountActiveAdmins(ctx)
		if err == nil && cnt <= 1 {
			return nil, ErrLastAdmin
		}
	}

	remark := current.Remark
	if req.Remark != nil {
		remark = strings.TrimSpace(*req.Remark)
	}
	canSubmit := current.CanSubmitDomain
	if req.CanSubmitDomain != nil {
		canSubmit = *req.CanSubmitDomain
	}

	expiresAt := current.ExpiresAt
	if req.ClearExpiresAt {
		expiresAt = nil
	} else if req.ExpiresAt != nil {
		expiresAt = req.ExpiresAt
	}

	maxActive := current.MaxActiveMailboxes
	if req.ClearMaxActive {
		maxActive = nil
	} else if req.MaxActiveMailboxes != nil {
		maxActive = req.MaxActiveMailboxes
	}

	maxPinned := current.MaxPinnedMailboxes
	if req.ClearMaxPinned {
		maxPinned = nil
	} else if req.MaxPinnedMailboxes != nil {
		maxPinned = req.MaxPinnedMailboxes
	}

	rateLimit := current.RateLimit
	if req.ClearRateLimit {
		rateLimit = nil
	} else if req.RateLimit != nil {
		rateLimit = req.RateLimit
	}

	var expiresArg any = nil
	if expiresAt != nil {
		expiresArg = expiresAt.UTC().Format(time.RFC3339)
	}
	var maxActiveArg any = nil
	if maxActive != nil {
		maxActiveArg = *maxActive
	}
	var maxPinnedArg any = nil
	if maxPinned != nil {
		maxPinnedArg = *maxPinned
	}
	var rateLimitArg any = nil
	if rateLimit != nil {
		rateLimitArg = *rateLimit
	}

	_, err = s.db.ExecContext(ctx,
		`UPDATE accounts
		 SET remark = ?, is_admin = ?, is_active = ?, expires_at = ?,
		     max_active_mailboxes = ?, max_pinned_mailboxes = ?, rate_limit = ?,
		     can_submit_domain = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		remark, boolToInt(nextIsAdmin), boolToInt(nextIsActive), expiresArg,
		maxActiveArg, maxPinnedArg, rateLimitArg, boolToInt(canSubmit), accountID.String(),
	)
	if err != nil {
		return nil, err
	}

	if req.GroupIDs != nil {
		_, _ = s.db.ExecContext(ctx, `DELETE FROM account_domain_groups WHERE account_id = ?`, accountID.String())
		for _, gid := range *req.GroupIDs {
			_, _ = s.db.ExecContext(ctx,
				`INSERT OR IGNORE INTO account_domain_groups (account_id, group_id) VALUES (?, ?)`,
				accountID.String(), gid,
			)
		}
	}

	if req.DomainIDs != nil {
		_, _ = s.db.ExecContext(ctx, `DELETE FROM account_domains WHERE account_id = ?`, accountID.String())
		for _, did := range *req.DomainIDs {
			_, _ = s.db.ExecContext(ctx,
				`INSERT OR IGNORE INTO account_domains (account_id, domain_id) VALUES (?, ?)`,
				accountID.String(), did,
			)
		}
	}

	return s.GetAccountByID(ctx, accountID)
}

// ==================== Multi API Keys ====================

func scanAPIKeyRow(sc rowScanner) (*model.APIKey, error) {
	var k model.APIKey
	var id, acctID, allowedJSON, createdAt string
	var expiresAt sql.NullString
	if err := sc.Scan(&id, &acctID, &k.Name, &k.KeyValue, &k.Scope, &allowedJSON, &expiresAt, &createdAt); err != nil {
		return nil, err
	}
	k.ID = parseUUID(id)
	k.AccountID = parseUUID(acctID)
	k.ExpiresAt = parseNullPtrTime(expiresAt)
	k.CreatedAt = parseTime(createdAt)
	k.AllowedDomainIDs = []int{}
	if strings.TrimSpace(allowedJSON) != "" {
		_ = json.Unmarshal([]byte(allowedJSON), &k.AllowedDomainIDs)
	}
	if k.Scope == "" {
		k.Scope = "read_write"
	}
	return &k, nil
}

// AuthenticateAPIKey verifies a key against api_keys (with legacy accounts.api_key fallback)
// and enforces key expiry, account active status, and account expiry.
func (s *Store) AuthenticateAPIKey(ctx context.Context, keyValue string) (*model.Account, *model.APIKey, error) {
	row := s.db.QueryRowContext(ctx,
		`SELECT id, account_id, name, key_value, scope, allowed_domain_ids, expires_at, created_at
		 FROM api_keys WHERE key_value = ?`, keyValue,
	)
	key, err := scanAPIKeyRow(row)
	if err != nil {
		if err != sql.ErrNoRows {
			return nil, nil, err
		}
		// Fallback for legacy single key not yet mirrored
		accRow := s.db.QueryRowContext(ctx,
			`SELECT id, username, api_key, remark, is_admin, is_active, expires_at,
			        max_active_mailboxes, max_pinned_mailboxes, rate_limit, can_submit_domain,
			        created_at, updated_at
			 FROM accounts WHERE api_key = ?`, keyValue,
		)
		acct, accErr := scanAccountRow(accRow)
		if accErr != nil {
			return nil, nil, accErr
		}
		key = &model.APIKey{
			ID:               uuid.Nil,
			AccountID:        acct.ID,
			Name:             "主密钥",
			KeyValue:         acct.APIKey,
			Scope:            "read_write",
			AllowedDomainIDs: []int{},
			CreatedAt:        acct.CreatedAt,
		}
		if err := validateAccountActive(acct); err != nil {
			return nil, nil, err
		}
		_ = s.enrichAccountMetadata(ctx, acct)
		return acct, key, nil
	}

	if key.ExpiresAt != nil && key.ExpiresAt.Before(time.Now().UTC()) {
		return nil, nil, ErrKeyExpired
	}

	acct, err := s.GetAccountByID(ctx, key.AccountID)
	if err != nil {
		return nil, nil, err
	}
	if err := validateAccountActive(acct); err != nil {
		return nil, nil, err
	}
	return acct, key, nil
}

func validateAccountActive(acct *model.Account) error {
	if !acct.IsActive {
		return ErrAccountFrozen
	}
	if acct.ExpiresAt != nil && acct.ExpiresAt.Before(time.Now().UTC()) {
		return ErrAccountExpired
	}
	return nil
}

func (s *Store) ListAPIKeys(ctx context.Context, accountID uuid.UUID) ([]model.APIKey, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, account_id, name, key_value, scope, allowed_domain_ids, expires_at, created_at
		 FROM api_keys WHERE account_id = ? ORDER BY created_at ASC`, accountID.String(),
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	keys := []model.APIKey{}
	for rows.Next() {
		k, err := scanAPIKeyRow(rows)
		if err != nil {
			return nil, err
		}
		keys = append(keys, *k)
	}
	return keys, rows.Err()
}

func (s *Store) CreateAPIKey(ctx context.Context, accountID uuid.UUID, req model.CreateAPIKeyReq) (*model.APIKey, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		name = "API 密钥"
	}
	scope := req.Scope
	if scope != "read_only" {
		scope = "read_write"
	}
	allowedIDs := req.AllowedDomainIDs
	if allowedIDs == nil {
		allowedIDs = []int{}
	}
	allowedJSON, _ := json.Marshal(allowedIDs)

	var expiresArg any = nil
	if req.ExpiresAt != nil {
		expiresArg = req.ExpiresAt.UTC().Format(time.RFC3339)
	}

	id := uuid.New()
	keyVal := "tm_key_" + generateAPIKey()
	now := time.Now().UTC()

	_, err := s.db.ExecContext(ctx,
		`INSERT INTO api_keys (id, account_id, name, key_value, scope, allowed_domain_ids, expires_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id.String(), accountID.String(), name, keyVal, scope, string(allowedJSON), expiresArg,
	)
	if err != nil {
		return nil, err
	}

	return &model.APIKey{
		ID:               id,
		AccountID:        accountID,
		Name:             name,
		KeyValue:         keyVal,
		Scope:            scope,
		AllowedDomainIDs: allowedIDs,
		ExpiresAt:        req.ExpiresAt,
		CreatedAt:        now,
	}, nil
}

func (s *Store) DeleteAPIKey(ctx context.Context, accountID uuid.UUID, keyID uuid.UUID) error {
	var keyVal string
	if err := s.db.QueryRowContext(ctx,
		`SELECT key_value FROM api_keys WHERE id = ? AND account_id = ?`,
		keyID.String(), accountID.String(),
	).Scan(&keyVal); err != nil {
		return err
	}

	result, err := s.db.ExecContext(ctx,
		`DELETE FROM api_keys WHERE id = ? AND account_id = ?`,
		keyID.String(), accountID.String(),
	)
	if err != nil {
		return err
	}
	if n, _ := result.RowsAffected(); n == 0 {
		return sql.ErrNoRows
	}

	// If the revoked key was mirrored in accounts.api_key, update accounts.api_key to another remaining key (or clear)
	var fallbackKey string
	_ = s.db.QueryRowContext(ctx,
		`SELECT key_value FROM api_keys WHERE account_id = ? ORDER BY created_at ASC LIMIT 1`,
		accountID.String(),
	).Scan(&fallbackKey)
	_, _ = s.db.ExecContext(ctx,
		`UPDATE accounts SET api_key = ? WHERE id = ? AND api_key = ?`,
		fallbackKey, accountID.String(), keyVal,
	)
	return nil
}

// ==================== Domain Groups & Domain Authorization ====================

func (s *Store) attachDomainGroups(ctx context.Context, domains []model.Domain) error {
	if len(domains) == 0 {
		return nil
	}
	rows, err := s.db.QueryContext(ctx, `SELECT domain_id, group_id FROM domain_group_members ORDER BY group_id`)
	if err != nil {
		return err
	}
	defer rows.Close()

	byDomain := make(map[int][]int)
	for rows.Next() {
		var did, gid int
		if rows.Scan(&did, &gid) == nil {
			byDomain[did] = append(byDomain[did], gid)
		}
	}
	for i := range domains {
		if gids, ok := byDomain[domains[i].ID]; ok {
			domains[i].GroupIDs = gids
		} else {
			domains[i].GroupIDs = []int{}
		}
	}
	return nil
}

func (s *Store) ListDomainGroups(ctx context.Context) ([]model.DomainGroup, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, name, description, is_default, created_at FROM domain_groups ORDER BY is_default DESC, id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	groups := []model.DomainGroup{}
	for rows.Next() {
		var g model.DomainGroup
		var isDefault int
		var createdAt string
		if err := rows.Scan(&g.ID, &g.Name, &g.Description, &isDefault, &createdAt); err != nil {
			return nil, err
		}
		g.IsDefault = isDefault == 1
		g.CreatedAt = parseTime(createdAt)
		g.DomainIDs = []int{}
		groups = append(groups, g)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	mRows, err := s.db.QueryContext(ctx, `SELECT group_id, domain_id FROM domain_group_members ORDER BY domain_id`)
	if err == nil {
		byGroup := make(map[int][]int)
		for mRows.Next() {
			var gid, did int
			if mRows.Scan(&gid, &did) == nil {
				byGroup[gid] = append(byGroup[gid], did)
			}
		}
		mRows.Close()
		for i := range groups {
			if dids, ok := byGroup[groups[i].ID]; ok {
				groups[i].DomainIDs = dids
				groups[i].DomainCount = len(dids)
			}
		}
	}
	return groups, nil
}

func (s *Store) CreateDomainGroup(ctx context.Context, req model.CreateDomainGroupReq) (*model.DomainGroup, error) {
	name := strings.TrimSpace(req.Name)
	desc := strings.TrimSpace(req.Description)
	res, err := s.db.ExecContext(ctx,
		`INSERT INTO domain_groups (name, description, is_default) VALUES (?, ?, 0)`,
		name, desc,
	)
	if err != nil {
		return nil, err
	}
	id, _ := res.LastInsertId()
	for _, did := range req.DomainIDs {
		_, _ = s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO domain_group_members (group_id, domain_id) VALUES (?, ?)`,
			id, did,
		)
	}
	return &model.DomainGroup{
		ID:          int(id),
		Name:        name,
		Description: desc,
		IsDefault:   false,
		DomainIDs:   req.DomainIDs,
		DomainCount: len(req.DomainIDs),
		CreatedAt:   time.Now().UTC(),
	}, nil
}

func (s *Store) UpdateDomainGroup(ctx context.Context, groupID int, req model.UpdateDomainGroupReq) error {
	var name, desc string
	if err := s.db.QueryRowContext(ctx, `SELECT name, description FROM domain_groups WHERE id = ?`, groupID).Scan(&name, &desc); err != nil {
		return err
	}
	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		name = strings.TrimSpace(*req.Name)
	}
	if req.Description != nil {
		desc = strings.TrimSpace(*req.Description)
	}
	if _, err := s.db.ExecContext(ctx, `UPDATE domain_groups SET name = ?, description = ? WHERE id = ?`, name, desc, groupID); err != nil {
		return err
	}
	if req.DomainIDs != nil {
		_, _ = s.db.ExecContext(ctx, `DELETE FROM domain_group_members WHERE group_id = ?`, groupID)
		for _, did := range *req.DomainIDs {
			_, _ = s.db.ExecContext(ctx,
				`INSERT OR IGNORE INTO domain_group_members (group_id, domain_id) VALUES (?, ?)`,
				groupID, did,
			)
		}
	}
	return nil
}

func (s *Store) DeleteDomainGroup(ctx context.Context, groupID int) error {
	var isDefault int
	if err := s.db.QueryRowContext(ctx, `SELECT is_default FROM domain_groups WHERE id = ?`, groupID).Scan(&isDefault); err != nil {
		return err
	}
	if isDefault == 1 {
		return ErrDefaultGroupDel
	}
	_, err := s.db.ExecContext(ctx, `DELETE FROM domain_groups WHERE id = ?`, groupID)
	return err
}

func (s *Store) SetDomainGroups(ctx context.Context, domainID int, groupIDs []int) error {
	if _, err := s.GetDomainByID(ctx, domainID); err != nil {
		return err
	}
	_, _ = s.db.ExecContext(ctx, `DELETE FROM domain_group_members WHERE domain_id = ?`, domainID)
	for _, gid := range groupIDs {
		_, _ = s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO domain_group_members (group_id, domain_id) VALUES (?, ?)`,
			gid, domainID,
		)
	}
	return nil
}

func (s *Store) AddDomainWithOwner(ctx context.Context, domain, hostname, ownerAccountID string, autoAssignDefault bool, groupIDs []int) (*model.Domain, error) {
	domain = strings.ToLower(domain)
	result, err := s.db.ExecContext(ctx,
		`INSERT INTO domains (domain, hostname, is_active, status, owner_account_id) VALUES (?, ?, 1, 'active', ?)`,
		domain, hostname, ownerAccountID,
	)
	if err != nil {
		return nil, err
	}
	id, _ := result.LastInsertId()

	assigned := groupIDs
	if len(assigned) == 0 && autoAssignDefault && ownerAccountID == "" {
		if defID, err := s.GetDefaultDomainGroupID(ctx); err == nil && defID > 0 {
			assigned = []int{defID}
		}
	}
	for _, gid := range assigned {
		_, _ = s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO domain_group_members (group_id, domain_id) VALUES (?, ?)`,
			gid, id,
		)
	}

	return &model.Domain{
		ID: int(id), Domain: domain, Hostname: hostname, IsActive: true, Status: "active",
		OwnerAccountID: ownerAccountID, GroupIDs: assigned, CreatedAt: time.Now().UTC(),
	}, nil
}

func (s *Store) AddDomainPendingWithOwner(ctx context.Context, domain, hostname, ownerAccountID string, groupIDs []int) (*model.Domain, error) {
	domain = strings.ToLower(domain)
	result, err := s.db.ExecContext(ctx,
		`INSERT INTO domains (domain, hostname, is_active, status, owner_account_id) VALUES (?, ?, 0, 'pending', ?)`,
		domain, hostname, ownerAccountID,
	)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") || strings.Contains(err.Error(), "duplicate") {
			return s.GetDomainByName(context.Background(), domain)
		}
		return nil, err
	}
	id, _ := result.LastInsertId()

	assigned := groupIDs
	if len(assigned) == 0 && ownerAccountID == "" {
		if defID, err := s.GetDefaultDomainGroupID(ctx); err == nil && defID > 0 {
			assigned = []int{defID}
		}
	}
	for _, gid := range assigned {
		_, _ = s.db.ExecContext(ctx,
			`INSERT OR IGNORE INTO domain_group_members (group_id, domain_id) VALUES (?, ?)`,
			gid, id,
		)
	}

	return &model.Domain{
		ID: int(id), Domain: domain, Hostname: hostname, IsActive: false, Status: "pending",
		OwnerAccountID: ownerAccountID, GroupIDs: assigned, CreatedAt: time.Now().UTC(),
	}, nil
}

// ResolveEffectiveDomainSet returns the set of allowed domain IDs for (account, key).
// A nil map means "unrestricted (all domains allowed)". An empty non-nil map means "no domains allowed".
func (s *Store) ResolveEffectiveDomainSet(ctx context.Context, acct *model.Account, key *model.APIKey) (map[int]bool, error) {
	var accountSet map[int]bool // nil = unrestricted (admin)

	if !acct.IsAdmin {
		accountSet = make(map[int]bool)
		aid := acct.ID.String()
		rows, err := s.db.QueryContext(ctx,
			`SELECT d.id FROM domains d
			 WHERE d.owner_account_id = ?
			    OR d.id IN (SELECT domain_id FROM account_domains WHERE account_id = ?)
			    OR d.id IN (
			        SELECT dgm.domain_id
			        FROM domain_group_members dgm
			        JOIN account_domain_groups adg ON adg.group_id = dgm.group_id
			        WHERE adg.account_id = ?
			    )`,
			aid, aid, aid,
		)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var did int
			if rows.Scan(&did) == nil {
				accountSet[did] = true
			}
		}
		rows.Close()
	}

	// Apply API Key narrowing (intersection: accountSet ∩ key.AllowedDomainIDs)
	if key != nil && len(key.AllowedDomainIDs) > 0 {
		narrowed := make(map[int]bool, len(key.AllowedDomainIDs))
		for _, did := range key.AllowedDomainIDs {
			if accountSet == nil || accountSet[did] {
				narrowed[did] = true
			}
		}
		return narrowed, nil
	}

	return accountSet, nil
}

func (s *Store) ListDomainsForContext(ctx context.Context, acct *model.Account, key *model.APIKey) ([]model.Domain, error) {
	all, err := s.ListDomains(ctx)
	if err != nil {
		return nil, err
	}
	allowed, err := s.ResolveEffectiveDomainSet(ctx, acct, key)
	if err != nil {
		return nil, err
	}
	if allowed == nil {
		return all, nil
	}
	filtered := make([]model.Domain, 0, len(all))
	for _, d := range all {
		if allowed[d.ID] {
			filtered = append(filtered, d)
		}
	}
	return filtered, nil
}

// ListMailboxesFiltered returns mailboxes for an account, optionally narrowed by an allowed domain set.
func (s *Store) ListMailboxesFiltered(ctx context.Context, accountID uuid.UUID, allowedDomains map[int]bool, page, size int) ([]model.Mailbox, int, error) {
	if allowedDomains == nil {
		return s.ListMailboxes(ctx, accountID, page, size)
	}
	all, _, err := s.ListMailboxes(ctx, accountID, 1, 1000)
	if err != nil {
		return nil, 0, err
	}
	filtered := make([]model.Mailbox, 0, len(all))
	for _, m := range all {
		if allowedDomains[m.DomainID] {
			filtered = append(filtered, m)
		}
	}
	total := len(filtered)
	start := (page - 1) * size
	if start >= total {
		return []model.Mailbox{}, total, nil
	}
	end := start + size
	if end > total {
		end = total
	}
	return filtered[start:end], total, nil
}

func (s *Store) CountAccountMailboxUsage(ctx context.Context, accountID uuid.UUID) (active int, pinned int, err error) {
	aid := accountID.String()
	err = s.db.QueryRowContext(ctx,
		`SELECT
		   (SELECT COUNT(*) FROM mailboxes WHERE account_id = ? AND (is_pinned = 1 OR datetime(expires_at) > datetime('now'))),
		   (SELECT COUNT(*) FROM mailboxes WHERE account_id = ? AND is_pinned = 1)`,
		aid, aid,
	).Scan(&active, &pinned)
	return
}
