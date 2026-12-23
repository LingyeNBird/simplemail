package store

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"fmt"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"strings"
	"time"

	"tempmail/model"

	_ "github.com/glebarez/sqlite"
	"github.com/google/uuid"
)

type Store struct {
	db *sql.DB
}

var initSQL = `
CREATE TABLE IF NOT EXISTS accounts (
    id                   TEXT PRIMARY KEY,
    username             TEXT NOT NULL UNIQUE,
    api_key              TEXT NOT NULL UNIQUE,
    remark               TEXT NOT NULL DEFAULT '',
    is_admin             INTEGER NOT NULL DEFAULT 0,
    is_active            INTEGER NOT NULL DEFAULT 1,
    expires_at           DATETIME,
    max_active_mailboxes INTEGER,
    max_pinned_mailboxes INTEGER,
    rate_limit           INTEGER,
    can_submit_domain    INTEGER NOT NULL DEFAULT 1,
    created_at           DATETIME NOT NULL DEFAULT (datetime('now')),
    updated_at           DATETIME NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_accounts_api_key ON accounts (api_key);

CREATE TABLE IF NOT EXISTS api_keys (
    id                 TEXT PRIMARY KEY,
    account_id         TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    name               TEXT NOT NULL DEFAULT '主密钥',
    key_value          TEXT NOT NULL UNIQUE,
    scope              TEXT NOT NULL DEFAULT 'read_write',
    allowed_domain_ids TEXT NOT NULL DEFAULT '[]',
    expires_at         DATETIME,
    created_at         DATETIME NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_api_keys_key_value ON api_keys (key_value);
CREATE INDEX IF NOT EXISTS idx_api_keys_account_id ON api_keys (account_id);

CREATE TABLE IF NOT EXISTS domains (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    domain           TEXT NOT NULL UNIQUE,
    hostname         TEXT NOT NULL DEFAULT '',
    is_active        INTEGER NOT NULL DEFAULT 1,
    status           TEXT NOT NULL DEFAULT 'active',
    owner_account_id TEXT NOT NULL DEFAULT '',
    mx_checked_at    DATETIME,
    created_at       DATETIME NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_domains_active ON domains (is_active) WHERE is_active = 1;
CREATE INDEX IF NOT EXISTS idx_domains_status ON domains (status) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS domain_groups (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    is_default  INTEGER NOT NULL DEFAULT 0,
    created_at  DATETIME NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS domain_group_members (
    group_id  INTEGER NOT NULL REFERENCES domain_groups(id) ON DELETE CASCADE,
    domain_id INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    PRIMARY KEY (group_id, domain_id)
);

CREATE TABLE IF NOT EXISTS account_domain_groups (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    group_id   INTEGER NOT NULL REFERENCES domain_groups(id) ON DELETE CASCADE,
    PRIMARY KEY (account_id, group_id)
);

CREATE TABLE IF NOT EXISTS account_domains (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    domain_id  INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    PRIMARY KEY (account_id, domain_id)
);

CREATE TABLE IF NOT EXISTS mailboxes (
    id           TEXT PRIMARY KEY,
    account_id   TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    address      TEXT NOT NULL,
    domain_id    INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    full_address TEXT NOT NULL UNIQUE,
    remark       TEXT NOT NULL DEFAULT '',
    created_at   DATETIME NOT NULL DEFAULT (datetime('now')),
    expires_at   DATETIME NOT NULL DEFAULT (datetime('now', '+30 minutes')),
    is_pinned    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_mailboxes_account_id ON mailboxes (account_id);
CREATE INDEX IF NOT EXISTS idx_mailboxes_expires_at ON mailboxes (expires_at);

CREATE TABLE IF NOT EXISTS emails (
    id           TEXT PRIMARY KEY,
    mailbox_id   TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE,
    sender       TEXT NOT NULL DEFAULT '',
    subject      TEXT NOT NULL DEFAULT '',
    body_text    TEXT NOT NULL DEFAULT '',
    body_html    TEXT NOT NULL DEFAULT '',
    raw_message  TEXT NOT NULL DEFAULT '',
    size_bytes   INTEGER NOT NULL DEFAULT 0,
    is_starred   INTEGER NOT NULL DEFAULT 0,
    received_at  DATETIME NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_emails_mailbox_received ON emails (mailbox_id, received_at DESC);

CREATE TABLE IF NOT EXISTS retained_mails (
    id                TEXT PRIMARY KEY,
    recipient_address TEXT NOT NULL,
    sender            TEXT NOT NULL DEFAULT '',
    subject           TEXT NOT NULL DEFAULT '',
    body_text         TEXT NOT NULL DEFAULT '',
    body_html         TEXT NOT NULL DEFAULT '',
    raw_message       TEXT NOT NULL DEFAULT '',
    size_bytes        INTEGER NOT NULL DEFAULT 0,
    is_starred        INTEGER NOT NULL DEFAULT 0,
    received_at       DATETIME NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_retained_mails_received ON retained_mails (received_at DESC);
CREATE INDEX IF NOT EXISTS idx_retained_mails_recipient ON retained_mails (recipient_address);

CREATE TABLE IF NOT EXISTS starred_emails (
    id              TEXT NOT NULL,
    account_id      TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    source_type     TEXT NOT NULL DEFAULT 'mailbox',
    mailbox_id      TEXT NOT NULL DEFAULT '',
    mailbox_address TEXT NOT NULL DEFAULT '',
    mailbox_remark  TEXT NOT NULL DEFAULT '',
    sender          TEXT NOT NULL DEFAULT '',
    subject         TEXT NOT NULL DEFAULT '',
    body_text       TEXT NOT NULL DEFAULT '',
    body_html       TEXT NOT NULL DEFAULT '',
    raw_message     TEXT NOT NULL DEFAULT '',
    size_bytes      INTEGER NOT NULL DEFAULT 0,
    received_at     DATETIME NOT NULL DEFAULT (datetime('now')),
    starred_at      DATETIME NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (account_id, id)
);
CREATE INDEX IF NOT EXISTS idx_starred_emails_account_starred ON starred_emails (account_id, starred_at DESC);

CREATE TABLE IF NOT EXISTS app_settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL DEFAULT '',
    updated_at DATETIME NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO app_settings (key, value) VALUES ('registration_open', 'true');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('smtp_server_ip', '');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('smtp_hostname', '');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('mailbox_ttl_minutes', '30');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('retained_domain_patterns', '[]');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('privacy_block_remote_images', 'true');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('privacy_strip_tracking_params', 'true');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('privacy_strict_sandbox', 'true');
`

var migrations = []string{
	`ALTER TABLE domains ADD COLUMN hostname TEXT NOT NULL DEFAULT '';`,
	`ALTER TABLE domains ADD COLUMN owner_account_id TEXT NOT NULL DEFAULT '';`,
	`ALTER TABLE mailboxes ADD COLUMN remark TEXT NOT NULL DEFAULT '';`,
	`ALTER TABLE mailboxes ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;`,
	`ALTER TABLE emails ADD COLUMN is_starred INTEGER NOT NULL DEFAULT 0;`,
	`ALTER TABLE retained_mails ADD COLUMN is_starred INTEGER NOT NULL DEFAULT 0;`,
	`ALTER TABLE accounts ADD COLUMN remark TEXT NOT NULL DEFAULT '';`,
	`ALTER TABLE accounts ADD COLUMN expires_at DATETIME;`,
	`ALTER TABLE accounts ADD COLUMN max_active_mailboxes INTEGER;`,
	`ALTER TABLE accounts ADD COLUMN max_pinned_mailboxes INTEGER;`,
	`ALTER TABLE accounts ADD COLUMN rate_limit INTEGER;`,
	`ALTER TABLE accounts ADD COLUMN can_submit_domain INTEGER NOT NULL DEFAULT 1;`,
}

func New(ctx context.Context, dbPath string) (*Store, error) {
	if dbPath == "" {
		dbPath = "/data/tempmail.db"
	}

	dir := filepath.Dir(dbPath)
	if dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return nil, fmt.Errorf("create db dir: %w", err)
		}
	}

	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}

	for _, p := range []string{
		"PRAGMA journal_mode=WAL",
		"PRAGMA busy_timeout=5000",
		"PRAGMA synchronous=NORMAL",
		"PRAGMA cache_size=-64000",
		"PRAGMA foreign_keys=ON",
	} {
		if _, err := db.Exec(p); err != nil {
			return nil, fmt.Errorf("pragma %s: %w", p, err)
		}
	}

	if _, err := db.ExecContext(ctx, initSQL); err != nil {
		return nil, fmt.Errorf("init schema: %w", err)
	}
	// Run idempotent column migrations on existing DBs
	for _, m := range migrations {
		if _, err := db.ExecContext(ctx, m); err != nil {
			if !strings.Contains(strings.ToLower(err.Error()), "duplicate column name") {
				return nil, fmt.Errorf("migrate schema (%s): %w", m, err)
			}
		}
	}

	// Migrate: backfill hostname from old smtp_hostname setting
	var oldHostname string
	if err := db.QueryRowContext(ctx, `SELECT value FROM app_settings WHERE key = 'smtp_hostname'`).Scan(&oldHostname); err == nil && oldHostname != "" {
		db.ExecContext(ctx, `UPDATE domains SET hostname = ? WHERE hostname = ''`, oldHostname)
	}

	var count int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM accounts WHERE is_admin = 1`).Scan(&count); err != nil {
		return nil, fmt.Errorf("check admin: %w", err)
	}
	if count == 0 {
		adminKey := "tm_admin_" + generateAPIKey()
		adminID := uuid.New().String()
		if _, err := db.ExecContext(ctx,
			`INSERT INTO accounts (id, username, api_key, is_admin) VALUES (?, ?, ?, 1)`,
			adminID, "admin", adminKey,
		); err != nil {
			return nil, fmt.Errorf("seed admin: %w", err)
		}
	}

	db.SetMaxOpenConns(1)

	s := &Store{db: db}
	if err := s.initRBACDefaults(ctx); err != nil {
		return nil, fmt.Errorf("init rbac defaults: %w", err)
	}
	if err := s.initStarredBackfill(ctx); err != nil {
		return nil, fmt.Errorf("init starred backfill: %w", err)
	}

	return s, nil
}

func (s *Store) Close() {
	s.db.Close()
}

func (s *Store) GetAccountByAPIKey(ctx context.Context, apiKey string) (*model.Account, error) {
	acct, _, err := s.AuthenticateAPIKey(ctx, apiKey)
	if err != nil {
		return nil, err
	}
	return acct, nil
}

func (s *Store) CreateAccount(ctx context.Context, username string) (*model.Account, error) {
	return s.CreateAccountWithOptions(ctx, model.CreateAccountReq{Username: username})
}

func (s *Store) DeleteAccount(ctx context.Context, accountID uuid.UUID) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM accounts WHERE id = ?`, accountID.String())
	return err
}

func (s *Store) ListAccounts(ctx context.Context, page, size int) ([]model.Account, int, error) {
	var total int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM accounts`).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := s.db.QueryContext(ctx,
		`SELECT id, username, api_key, remark, is_admin, is_active, expires_at,
		        max_active_mailboxes, max_pinned_mailboxes, rate_limit, can_submit_domain,
		        created_at, updated_at
		 FROM accounts ORDER BY is_admin DESC, created_at DESC LIMIT ? OFFSET ?`,
		size, (page-1)*size,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var accounts []model.Account
	for rows.Next() {
		a, err := scanAccountRow(rows)
		if err != nil {
			return nil, 0, err
		}
		accounts = append(accounts, *a)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	for i := range accounts {
		_ = s.enrichAccountMetadata(ctx, &accounts[i])
	}
	return accounts, total, nil
}

func (s *Store) GetAdminAPIKey(ctx context.Context) (string, error) {
	var apiKey string
	err := s.db.QueryRowContext(ctx,
		`SELECT api_key FROM accounts WHERE is_admin = 1 ORDER BY created_at LIMIT 1`,
	).Scan(&apiKey)
	return apiKey, err
}

// ==================== Domain ====================

func (s *Store) AddDomain(ctx context.Context, domain, hostname string) (*model.Domain, error) {
	return s.AddDomainWithOwner(ctx, domain, hostname, "", true, nil)
}

func (s *Store) AddDomainPending(ctx context.Context, domain, hostname string) (*model.Domain, error) {
	return s.AddDomainPendingWithOwner(ctx, domain, hostname, "", nil)
}

func (s *Store) ListDomains(ctx context.Context) ([]model.Domain, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, domain, hostname, is_active, status, owner_account_id, created_at, mx_checked_at FROM domains ORDER BY created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	domains, err := scanDomains(rows)
	if err != nil {
		return nil, err
	}
	_ = s.attachDomainGroups(ctx, domains)
	return domains, nil
}

func (s *Store) GetActiveDomains(ctx context.Context) ([]model.Domain, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, domain, hostname, is_active, status, owner_account_id, created_at, mx_checked_at FROM domains WHERE is_active = 1`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanDomains(rows)
}

func (s *Store) GetRandomActiveDomain(ctx context.Context) (*model.Domain, error) {
	var d model.Domain
	var isActive int
	var createdAt, mxCheckedAt sql.NullString
	err := s.db.QueryRowContext(ctx,
		`SELECT id, domain, hostname, is_active, status, owner_account_id, created_at, mx_checked_at FROM domains
		 WHERE is_active = 1 ORDER BY RANDOM() LIMIT 1`,
	).Scan(&d.ID, &d.Domain, &d.Hostname, &isActive, &d.Status, &d.OwnerAccountID, &createdAt, &mxCheckedAt)
	if err != nil {
		return nil, err
	}
	d.IsActive = isActive == 1
	d.CreatedAt = parseNullTime(createdAt)
	d.MxCheckedAt = parseNullPtrTime(mxCheckedAt)
	return &d, nil
}

func (s *Store) GetDomainByName(ctx context.Context, domain string) (*model.Domain, error) {
	var d model.Domain
	var isActive int
	var createdAt, mxCheckedAt sql.NullString
	err := s.db.QueryRowContext(ctx,
		`SELECT id, domain, hostname, is_active, status, owner_account_id, created_at, mx_checked_at
		 FROM domains WHERE domain = ? AND is_active = 1`,
		strings.ToLower(domain),
	).Scan(&d.ID, &d.Domain, &d.Hostname, &isActive, &d.Status, &d.OwnerAccountID, &createdAt, &mxCheckedAt)
	if err != nil {
		return nil, err
	}
	d.IsActive = isActive == 1
	d.CreatedAt = parseNullTime(createdAt)
	d.MxCheckedAt = parseNullPtrTime(mxCheckedAt)
	return &d, nil
}

func (s *Store) GetDomainByID(ctx context.Context, domainID int) (*model.Domain, error) {
	var d model.Domain
	var isActive int
	var createdAt, mxCheckedAt sql.NullString
	err := s.db.QueryRowContext(ctx,
		`SELECT id, domain, hostname, is_active, status, owner_account_id, created_at, mx_checked_at FROM domains WHERE id = ?`,
		domainID,
	).Scan(&d.ID, &d.Domain, &d.Hostname, &isActive, &d.Status, &d.OwnerAccountID, &createdAt, &mxCheckedAt)
	if err != nil {
		return nil, err
	}
	d.IsActive = isActive == 1
	d.CreatedAt = parseNullTime(createdAt)
	d.MxCheckedAt = parseNullPtrTime(mxCheckedAt)
	return &d, nil
}

func (s *Store) ListPendingDomains(ctx context.Context) ([]model.Domain, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, domain, hostname, is_active, status, owner_account_id, created_at, mx_checked_at
		 FROM domains WHERE status = 'pending' ORDER BY created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanDomains(rows)
}

func (s *Store) PromoteDomainToActive(ctx context.Context, domainID int) error {
	_, err := s.db.ExecContext(ctx,
		`UPDATE domains SET is_active = 1, status = 'active', mx_checked_at = datetime('now') WHERE id = ?`, domainID)
	return err
}

func (s *Store) TouchDomainCheckTime(ctx context.Context, domainID int) error {
	_, err := s.db.ExecContext(ctx,
		`UPDATE domains SET mx_checked_at = datetime('now') WHERE id = ?`, domainID)
	return err
}

func (s *Store) DisableDomainMX(ctx context.Context, domainID int) error {
	_, err := s.db.ExecContext(ctx,
		`UPDATE domains SET is_active = 0, status = 'disabled', mx_checked_at = datetime('now') WHERE id = ?`, domainID)
	return err
}

func (s *Store) DeleteDomain(ctx context.Context, domainID int) error {
	// 先删除关联的 mailboxes（emails 通过 ON DELETE CASCADE 自动级联删除）
	if _, err := s.db.ExecContext(ctx, `DELETE FROM mailboxes WHERE domain_id = ?`, domainID); err != nil {
		return err
	}
	_, err := s.db.ExecContext(ctx, `DELETE FROM domains WHERE id = ?`, domainID)
	return err
}

func (s *Store) ToggleDomain(ctx context.Context, domainID int, active bool) error {
	status := "disabled"
	if active {
		status = "active"
	}
	_, err := s.db.ExecContext(ctx,
		`UPDATE domains SET is_active = ?, status = ? WHERE id = ?`, boolToInt(active), status, domainID)
	return err
}

func (s *Store) UpdateDomainHostname(ctx context.Context, domainID int, hostname string) error {
	_, err := s.db.ExecContext(ctx,
		`UPDATE domains SET hostname = ? WHERE id = ?`, hostname, domainID)
	return err
}

func (s *Store) GetStats(ctx context.Context) (*model.Stats, error) {
	var st model.Stats
	err := s.db.QueryRowContext(ctx, `
		SELECT
		  (SELECT COUNT(*) FROM mailboxes),
		  (SELECT COUNT(*) FROM mailboxes WHERE is_pinned = 1 OR datetime(expires_at) > datetime('now')),
		  (SELECT COUNT(*) FROM emails),
		  (SELECT COUNT(*) FROM domains WHERE is_active = 1),
		  (SELECT COUNT(*) FROM domains WHERE status = 'pending'),
		  (SELECT COUNT(*) FROM accounts WHERE is_active = 1)
	`).Scan(
		&st.TotalMailboxes, &st.ActiveMailboxes,
		&st.TotalEmails, &st.ActiveDomains,
		&st.PendingDomains, &st.TotalAccounts,
	)
	if err != nil {
		return nil, err
	}
	return &st, nil
}

// ==================== Mailbox ====================

func (s *Store) CreateMailbox(ctx context.Context, accountID uuid.UUID, address string, domainID int, fullAddress string, ttlMinutes int, remark string) (*model.Mailbox, error) {
	if ttlMinutes <= 0 {
		ttlMinutes = 30
	}
	id := uuid.New()
	expiresAt := time.Now().UTC().Add(time.Duration(ttlMinutes) * time.Minute)
	now := time.Now().UTC()
	remark = strings.TrimSpace(remark)

	_, err := s.db.ExecContext(ctx,
		`INSERT INTO mailboxes (id, account_id, address, domain_id, full_address, remark, expires_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id.String(), accountID.String(), address, domainID, fullAddress, remark, expiresAt.UTC().Format(time.RFC3339),
	)
	if err != nil {
		return nil, err
	}

	return &model.Mailbox{
		ID: id, AccountID: accountID, Address: address, DomainID: domainID,
		FullAddress: fullAddress, Remark: remark, CreatedAt: now, ExpiresAt: expiresAt, IsPinned: false,
	}, nil
}

func (s *Store) ListMailboxes(ctx context.Context, accountID uuid.UUID, page, size int) ([]model.Mailbox, int, error) {
	var total int
	if err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM mailboxes WHERE account_id = ?`, accountID.String()).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := s.db.QueryContext(ctx,
		`SELECT id, account_id, address, domain_id, full_address, remark, created_at, expires_at, is_pinned
		 FROM mailboxes WHERE account_id = ?
		 ORDER BY is_pinned DESC, created_at DESC LIMIT ? OFFSET ?`,
		accountID.String(), size, (page-1)*size,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var mailboxes []model.Mailbox
	for rows.Next() {
		var m model.Mailbox
		var id, acctID, createdAt, expiresAt string
		var isPinned int
		if err := rows.Scan(&id, &acctID, &m.Address, &m.DomainID, &m.FullAddress, &m.Remark, &createdAt, &expiresAt, &isPinned); err != nil {
			return nil, 0, err
		}
		m.ID = parseUUID(id)
		m.AccountID = parseUUID(acctID)
		m.CreatedAt = parseTime(createdAt)
		m.ExpiresAt = parseTime(expiresAt)
		m.IsPinned = isPinned != 0
		mailboxes = append(mailboxes, m)
	}
	return mailboxes, total, rows.Err()
}

func (s *Store) GetMailbox(ctx context.Context, mailboxID uuid.UUID, accountID uuid.UUID) (*model.Mailbox, error) {
	var m model.Mailbox
	var id, acctID, createdAt, expiresAt string
	var isPinned int
	err := s.db.QueryRowContext(ctx,
		`SELECT id, account_id, address, domain_id, full_address, remark, created_at, expires_at, is_pinned
		 FROM mailboxes WHERE id = ? AND account_id = ?`,
		mailboxID.String(), accountID.String(),
	).Scan(&id, &acctID, &m.Address, &m.DomainID, &m.FullAddress, &m.Remark, &createdAt, &expiresAt, &isPinned)
	if err != nil {
		return nil, err
	}
	m.ID = parseUUID(id)
	m.AccountID = parseUUID(acctID)
	m.CreatedAt = parseTime(createdAt)
	m.ExpiresAt = parseTime(expiresAt)
	m.IsPinned = isPinned != 0
	return &m, nil
}

func (s *Store) UpdateMailboxRemark(ctx context.Context, mailboxID uuid.UUID, accountID uuid.UUID, remark string) (*model.Mailbox, error) {
	remark = strings.TrimSpace(remark)
	result, err := s.db.ExecContext(ctx,
		`UPDATE mailboxes SET remark = ? WHERE id = ? AND account_id = ?`,
		remark, mailboxID.String(), accountID.String(),
	)
	if err != nil {
		return nil, err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return nil, sql.ErrNoRows
	}
	return s.GetMailbox(ctx, mailboxID, accountID)
}

func (s *Store) DeleteMailbox(ctx context.Context, mailboxID uuid.UUID, accountID uuid.UUID) error {
	result, err := s.db.ExecContext(ctx,
		`DELETE FROM mailboxes WHERE id = ? AND account_id = ?`, mailboxID.String(), accountID.String())
	if err != nil {
		return err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func (s *Store) RenewMailbox(ctx context.Context, mailboxID uuid.UUID, accountID uuid.UUID, ttlMinutes int) (*model.Mailbox, error) {
	if ttlMinutes <= 0 {
		ttlMinutes = 30
	}

	current, err := s.GetMailbox(ctx, mailboxID, accountID)
	if err != nil {
		return nil, err
	}

	base := time.Now().UTC()
	if current.ExpiresAt.After(base) {
		base = current.ExpiresAt
	}
	expiresAt := base.Add(time.Duration(ttlMinutes) * time.Minute)
	result, err := s.db.ExecContext(ctx,
		`UPDATE mailboxes SET expires_at = ? WHERE id = ? AND account_id = ?`,
		expiresAt.Format(time.RFC3339), mailboxID.String(), accountID.String(),
	)
	if err != nil {
		return nil, err
	}

	n, _ := result.RowsAffected()
	if n == 0 {
		return nil, sql.ErrNoRows
	}

	return s.GetMailbox(ctx, mailboxID, accountID)
}

func (s *Store) GetMailboxByFullAddress(ctx context.Context, fullAddress string) (*model.Mailbox, error) {
	var m model.Mailbox
	var id, acctID, createdAt, expiresAt string
	var isPinned int
	err := s.db.QueryRowContext(ctx,
		`SELECT id, account_id, address, domain_id, full_address, remark, created_at, expires_at, is_pinned
		 FROM mailboxes WHERE full_address = ?`,
		strings.ToLower(fullAddress),
	).Scan(&id, &acctID, &m.Address, &m.DomainID, &m.FullAddress, &m.Remark, &createdAt, &expiresAt, &isPinned)
	if err != nil {
		return nil, err
	}
	m.ID = parseUUID(id)
	m.AccountID = parseUUID(acctID)
	m.CreatedAt = parseTime(createdAt)
	m.ExpiresAt = parseTime(expiresAt)
	m.IsPinned = isPinned != 0
	return &m, nil
}

// SetMailboxPinned 切换邮箱的永久标记。
// pinned=true：设置 is_pinned=1，永不过期
// pinned=false：设置 is_pinned=0 并将 expires_at 重置为 now+ttlMinutes（重新计时）
func (s *Store) SetMailboxPinned(ctx context.Context, mailboxID uuid.UUID, accountID uuid.UUID, pinned bool, ttlMinutes int) (*model.Mailbox, error) {
	if ttlMinutes <= 0 {
		ttlMinutes = 30
	}
	var result sql.Result
	var err error
	if pinned {
		result, err = s.db.ExecContext(ctx,
			`UPDATE mailboxes SET is_pinned = 1 WHERE id = ? AND account_id = ?`,
			mailboxID.String(), accountID.String(),
		)
	} else {
		expiresAt := time.Now().UTC().Add(time.Duration(ttlMinutes) * time.Minute)
		result, err = s.db.ExecContext(ctx,
			`UPDATE mailboxes SET is_pinned = 0, expires_at = ? WHERE id = ? AND account_id = ?`,
			expiresAt.Format(time.RFC3339), mailboxID.String(), accountID.String(),
		)
	}
	if err != nil {
		return nil, err
	}
	if n, _ := result.RowsAffected(); n == 0 {
		return nil, sql.ErrNoRows
	}
	return s.GetMailbox(ctx, mailboxID, accountID)
}

func (s *Store) DeleteExpiredMailboxes(ctx context.Context) (int64, error) {
	result, err := s.db.ExecContext(ctx,
		`DELETE FROM mailboxes WHERE datetime(expires_at) < datetime('now') AND is_pinned = 0`)
	if err != nil {
		return 0, err
	}
	return result.RowsAffected()
}

func CheckDomainMX(domain, serverIP string) (matched bool, mxHosts []string, status string) {
	mxRecords, err := net.LookupMX(domain)
	if err != nil {
		return false, nil, fmt.Sprintf("DNS查询失败: %v", err)
	}
	if len(mxRecords) == 0 {
		return false, nil, "未找到MX记录，请先配置MX记录"
	}
	for _, mx := range mxRecords {
		host := strings.TrimSuffix(mx.Host, ".")
		mxHosts = append(mxHosts, host)
		addrs, err := net.LookupHost(host)
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			if addr == serverIP {
				return true, mxHosts, fmt.Sprintf("✓ MX记录匹配：%s → %s", host, addr)
			}
		}
	}
	return false, mxHosts, fmt.Sprintf("MX记录(%s)未指向本服务器(%s)", strings.Join(mxHosts, ","), serverIP)
}

// ==================== Email ====================

func (s *Store) InsertEmail(ctx context.Context, mailboxID uuid.UUID, sender, subject, bodyText, bodyHTML, raw string) (*model.Email, error) {
	id := uuid.New()
	now := time.Now().UTC()

	_, err := s.db.ExecContext(ctx,
		`INSERT INTO emails (id, mailbox_id, sender, subject, body_text, body_html, raw_message, size_bytes, received_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(), mailboxID.String(), sender, subject, bodyText, bodyHTML, raw, len(raw), now.Format(time.RFC3339),
	)
	if err != nil {
		return nil, err
	}

	return &model.Email{
		ID: id, MailboxID: mailboxID, Sender: sender, Subject: subject,
		BodyText: bodyText, BodyHTML: bodyHTML, RawMessage: raw,
		SizeBytes: len(raw), ReceivedAt: now,
	}, nil
}

func (s *Store) ListEmails(ctx context.Context, mailboxID uuid.UUID, page, size int) ([]model.EmailSummary, int, error) {
	var total int
	if err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM emails WHERE mailbox_id = ?`, mailboxID.String()).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := s.db.QueryContext(ctx,
		`SELECT id, sender, subject, size_bytes, is_starred, received_at
		 FROM emails WHERE mailbox_id = ?
		 ORDER BY received_at DESC LIMIT ? OFFSET ?`,
		mailboxID.String(), size, (page-1)*size,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var emails []model.EmailSummary
	for rows.Next() {
		var e model.EmailSummary
		var id, receivedAt string
		var isStarred int
		if err := rows.Scan(&id, &e.Sender, &e.Subject, &e.SizeBytes, &isStarred, &receivedAt); err != nil {
			return nil, 0, err
		}
		e.ID = parseUUID(id)
		e.IsStarred = isStarred == 1
		e.ReceivedAt = parseTime(receivedAt)
		emails = append(emails, e)
	}
	return emails, total, rows.Err()
}

func (s *Store) GetEmail(ctx context.Context, emailID uuid.UUID, mailboxID uuid.UUID) (*model.Email, error) {
	var e model.Email
	var id, mboxID, receivedAt string
	var isStarred int
	err := s.db.QueryRowContext(ctx,
		`SELECT id, mailbox_id, sender, subject, body_text, body_html, raw_message, size_bytes, is_starred, received_at
		 FROM emails WHERE id = ? AND mailbox_id = ?`,
		emailID.String(), mailboxID.String(),
	).Scan(&id, &mboxID, &e.Sender, &e.Subject, &e.BodyText, &e.BodyHTML, &e.RawMessage, &e.SizeBytes, &isStarred, &receivedAt)
	if err != nil {
		return nil, err
	}
	e.ID = parseUUID(id)
	e.MailboxID = parseUUID(mboxID)
	e.IsStarred = isStarred == 1
	e.ReceivedAt = parseTime(receivedAt)
	return &e, nil
}

func (s *Store) ToggleEmailStar(ctx context.Context, emailID uuid.UUID, mailboxID uuid.UUID, starred bool) (*model.Email, error) {
	result, err := s.db.ExecContext(ctx,
		`UPDATE emails SET is_starred = ? WHERE id = ? AND mailbox_id = ?`,
		boolToInt(starred), emailID.String(), mailboxID.String(),
	)
	if err != nil {
		return nil, err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return nil, sql.ErrNoRows
	}
	return s.GetEmail(ctx, emailID, mailboxID)
}

func (s *Store) DeleteEmail(ctx context.Context, emailID uuid.UUID, mailboxID uuid.UUID) error {
	result, err := s.db.ExecContext(ctx,
		`DELETE FROM emails WHERE id = ? AND mailbox_id = ?`, emailID.String(), mailboxID.String())
	if err != nil {
		return err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func (s *Store) InsertRetainedMail(ctx context.Context, recipientAddress, sender, subject, bodyText, bodyHTML, raw string) (*model.RetainedMail, error) {
	id := uuid.New()
	now := time.Now().UTC()
	recipientAddress = strings.ToLower(strings.TrimSpace(recipientAddress))

	_, err := s.db.ExecContext(ctx,
		`INSERT INTO retained_mails (id, recipient_address, sender, subject, body_text, body_html, raw_message, size_bytes, received_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(), recipientAddress, sender, subject, bodyText, bodyHTML, raw, len(raw), now.Format(time.RFC3339),
	)
	if err != nil {
		return nil, err
	}

	return &model.RetainedMail{
		ID:               id,
		RecipientAddress: recipientAddress,
		Sender:           sender,
		Subject:          subject,
		BodyText:         bodyText,
		BodyHTML:         bodyHTML,
		RawMessage:       raw,
		SizeBytes:        len(raw),
		ReceivedAt:       now,
	}, nil
}

func (s *Store) ListRetainedMails(ctx context.Context, page, size int) ([]model.RetainedMailSummary, int, error) {
	var total int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM retained_mails`).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := s.db.QueryContext(ctx,
		`SELECT id, recipient_address, sender, subject, size_bytes, is_starred, received_at
		 FROM retained_mails ORDER BY received_at DESC LIMIT ? OFFSET ?`,
		size, (page-1)*size,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var retained []model.RetainedMailSummary
	for rows.Next() {
		var mail model.RetainedMailSummary
		var id, receivedAt string
		var isStarred int
		if err := rows.Scan(&id, &mail.RecipientAddress, &mail.Sender, &mail.Subject, &mail.SizeBytes, &isStarred, &receivedAt); err != nil {
			return nil, 0, err
		}
		mail.ID = parseUUID(id)
		mail.IsStarred = isStarred == 1
		mail.ReceivedAt = parseTime(receivedAt)
		retained = append(retained, mail)
	}

	return retained, total, rows.Err()
}

func (s *Store) GetRetainedMail(ctx context.Context, retainedMailID uuid.UUID) (*model.RetainedMail, error) {
	var mail model.RetainedMail
	var id, receivedAt string
	var isStarred int
	err := s.db.QueryRowContext(ctx,
		`SELECT id, recipient_address, sender, subject, body_text, body_html, raw_message, size_bytes, is_starred, received_at
		 FROM retained_mails WHERE id = ?`,
		retainedMailID.String(),
	).Scan(&id, &mail.RecipientAddress, &mail.Sender, &mail.Subject, &mail.BodyText, &mail.BodyHTML, &mail.RawMessage, &mail.SizeBytes, &isStarred, &receivedAt)
	if err != nil {
		return nil, err
	}
	mail.ID = parseUUID(id)
	mail.IsStarred = isStarred == 1
	mail.ReceivedAt = parseTime(receivedAt)
	return &mail, nil
}

func (s *Store) DeleteRetainedMail(ctx context.Context, retainedMailID uuid.UUID) error {
	result, err := s.db.ExecContext(ctx,
		`DELETE FROM retained_mails WHERE id = ?`, retainedMailID.String())
	if err != nil {
		return err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// ==================== Helpers ====================

func generateAPIKey() string {
	b := make([]byte, 24)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func GenerateRandomAddress() string {
	const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
	length := 10
	result := make([]byte, length)
	for i := range result {
		n, _ := rand.Int(rand.Reader, big.NewInt(int64(len(chars))))
		result[i] = chars[n.Int64()]
	}
	return string(result)
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func parseUUID(s string) uuid.UUID {
	id, _ := uuid.Parse(s)
	return id
}

func parseTime(s string) time.Time {
	t, _ := time.Parse(time.RFC3339, s)
	if t.IsZero() {
		t, _ = time.Parse("2006-01-02 15:04:05", s)
	}
	return t
}

func parseNullTime(ns sql.NullString) time.Time {
	if !ns.Valid {
		return time.Time{}
	}
	return parseTime(ns.String)
}

func parseNullPtrTime(ns sql.NullString) *time.Time {
	if !ns.Valid {
		return nil
	}
	t := parseTime(ns.String)
	return &t
}

func scanDomains(rows *sql.Rows) ([]model.Domain, error) {
	var domains []model.Domain
	for rows.Next() {
		var d model.Domain
		var isActive int
		var createdAt, mxCheckedAt sql.NullString
		if err := rows.Scan(&d.ID, &d.Domain, &d.Hostname, &isActive, &d.Status, &d.OwnerAccountID, &createdAt, &mxCheckedAt); err != nil {
			return nil, err
		}
		d.IsActive = isActive == 1
		d.CreatedAt = parseNullTime(createdAt)
		d.MxCheckedAt = parseNullPtrTime(mxCheckedAt)
		domains = append(domains, d)
	}
	return domains, rows.Err()
}
