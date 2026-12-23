package store

import (
	"context"
	"database/sql"
	"strings"
	"time"

	"tempmail/model"

	"github.com/google/uuid"
)

// initStarredBackfill idempotently snapshots any pre-existing starred mailbox emails
// into starred_emails so users upgrading from older versions immediately see them in /starred.
func (s *Store) initStarredBackfill(ctx context.Context) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT OR IGNORE INTO starred_emails (
		     id, account_id, source_type, mailbox_id, mailbox_address, mailbox_remark,
		     sender, subject, body_text, body_html, raw_message, size_bytes, received_at, starred_at
		 )
		 SELECT
		     e.id, m.account_id, 'mailbox', e.mailbox_id, m.full_address, m.remark,
		     e.sender, e.subject, e.body_text, e.body_html, e.raw_message, e.size_bytes, e.received_at, e.received_at
		 FROM emails e
		 JOIN mailboxes m ON m.id = e.mailbox_id
		 WHERE e.is_starred = 1`,
	)
	return err
}

func (s *Store) UpsertStarredFromEmail(ctx context.Context, accountID uuid.UUID, mb *model.Mailbox, email *model.Email) error {
	now := time.Now().UTC().Format(time.RFC3339)
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO starred_emails (
		     id, account_id, source_type, mailbox_id, mailbox_address, mailbox_remark,
		     sender, subject, body_text, body_html, raw_message, size_bytes, received_at, starred_at
		 ) VALUES (?, ?, 'mailbox', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(account_id, id) DO UPDATE SET
		     mailbox_address = excluded.mailbox_address,
		     mailbox_remark = excluded.mailbox_remark,
		     starred_at = excluded.starred_at`,
		email.ID.String(),
		accountID.String(),
		mb.ID.String(),
		mb.FullAddress,
		mb.Remark,
		email.Sender,
		email.Subject,
		email.BodyText,
		email.BodyHTML,
		email.RawMessage,
		email.SizeBytes,
		email.ReceivedAt.UTC().Format(time.RFC3339),
		now,
	)
	return err
}

func (s *Store) DeleteStarredByID(ctx context.Context, accountID uuid.UUID, emailID uuid.UUID) error {
	_, err := s.db.ExecContext(ctx,
		`DELETE FROM starred_emails WHERE id = ? AND account_id = ?`,
		emailID.String(), accountID.String(),
	)
	return err
}

func (s *Store) ToggleRetainedMailStar(ctx context.Context, accountID uuid.UUID, retainedMailID uuid.UUID, starred bool) (*model.RetainedMail, error) {
	result, err := s.db.ExecContext(ctx,
		`UPDATE retained_mails SET is_starred = ? WHERE id = ?`,
		boolToInt(starred), retainedMailID.String(),
	)
	if err != nil {
		return nil, err
	}
	if n, _ := result.RowsAffected(); n == 0 {
		return nil, sql.ErrNoRows
	}

	mail, err := s.GetRetainedMail(ctx, retainedMailID)
	if err != nil {
		return nil, err
	}

	if starred {
		now := time.Now().UTC().Format(time.RFC3339)
		_, _ = s.db.ExecContext(ctx,
			`INSERT INTO starred_emails (
			     id, account_id, source_type, mailbox_id, mailbox_address, mailbox_remark,
			     sender, subject, body_text, body_html, raw_message, size_bytes, received_at, starred_at
			 ) VALUES (?, ?, 'retained', '', ?, '', ?, ?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT(account_id, id) DO UPDATE SET
			     starred_at = excluded.starred_at`,
			mail.ID.String(),
			accountID.String(),
			mail.RecipientAddress,
			mail.Sender,
			mail.Subject,
			mail.BodyText,
			mail.BodyHTML,
			mail.RawMessage,
			mail.SizeBytes,
			mail.ReceivedAt.UTC().Format(time.RFC3339),
			now,
		)
	} else {
		_, _ = s.db.ExecContext(ctx,
			`DELETE FROM starred_emails WHERE id = ? AND account_id = ? AND source_type = 'retained'`,
			mail.ID.String(), accountID.String(),
		)
	}

	return mail, nil
}

func (s *Store) allowedDomainNamesSet(ctx context.Context, allowedDomainIDs map[int]bool) map[string]bool {
	if allowedDomainIDs == nil {
		return nil
	}
	all, err := s.ListDomains(ctx)
	if err != nil {
		return map[string]bool{}
	}
	names := make(map[string]bool)
	for _, d := range all {
		if allowedDomainIDs[d.ID] {
			names[strings.ToLower(d.Domain)] = true
		}
	}
	return names
}

func extractDomainFromAddress(addr string) string {
	idx := strings.LastIndex(addr, "@")
	if idx < 0 || idx+1 >= len(addr) {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(addr[idx+1:]))
}

func (s *Store) ListStarredEmails(ctx context.Context, accountID uuid.UUID, isAdmin bool, allowedDomainIDs map[int]bool, page, size int) ([]model.StarredEmailSummary, int, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT
		     s.id, s.source_type, s.mailbox_id, s.mailbox_address,
		     COALESCE(NULLIF(m.remark, ''), s.mailbox_remark),
		     CASE WHEN s.source_type = 'mailbox' AND m.id IS NULL THEN 1 ELSE 0 END,
		     s.sender, s.subject, s.size_bytes, s.received_at, s.starred_at
		 FROM starred_emails s
		 LEFT JOIN mailboxes m ON s.source_type = 'mailbox' AND m.id = s.mailbox_id
		 WHERE s.account_id = ?
		 ORDER BY s.starred_at DESC, s.received_at DESC`,
		accountID.String(),
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	allowedNames := s.allowedDomainNamesSet(ctx, allowedDomainIDs)

	var all []model.StarredEmailSummary
	for rows.Next() {
		var item model.StarredEmailSummary
		var id, receivedAt, starredAt string
		var mbDeleted int
		if err := rows.Scan(
			&id, &item.SourceType, &item.MailboxID, &item.MailboxAddress, &item.MailboxRemark,
			&mbDeleted, &item.Sender, &item.Subject, &item.SizeBytes, &receivedAt, &starredAt,
		); err != nil {
			return nil, 0, err
		}
		if item.SourceType == "retained" && !isAdmin {
			continue
		}
		if allowedNames != nil {
			dom := extractDomainFromAddress(item.MailboxAddress)
			if !allowedNames[dom] {
				continue
			}
		}
		item.ID = parseUUID(id)
		item.MailboxDeleted = mbDeleted == 1
		item.ReceivedAt = parseTime(receivedAt)
		item.StarredAt = parseTime(starredAt)
		all = append(all, item)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	total := len(all)
	start := (page - 1) * size
	if start >= total {
		return []model.StarredEmailSummary{}, total, nil
	}
	end := start + size
	if end > total {
		end = total
	}
	return all[start:end], total, nil
}

func (s *Store) GetStarredEmail(ctx context.Context, accountID uuid.UUID, isAdmin bool, allowedDomainIDs map[int]bool, emailID uuid.UUID) (*model.StarredEmail, error) {
	var item model.StarredEmail
	var id, receivedAt, starredAt string
	var mbDeleted int
	err := s.db.QueryRowContext(ctx,
		`SELECT
		     s.id, s.source_type, s.mailbox_id, s.mailbox_address,
		     COALESCE(NULLIF(m.remark, ''), s.mailbox_remark),
		     CASE WHEN s.source_type = 'mailbox' AND m.id IS NULL THEN 1 ELSE 0 END,
		     s.sender, s.subject, s.body_text, s.body_html, s.raw_message,
		     s.size_bytes, s.received_at, s.starred_at
		 FROM starred_emails s
		 LEFT JOIN mailboxes m ON s.source_type = 'mailbox' AND m.id = s.mailbox_id
		 WHERE s.id = ? AND s.account_id = ?`,
		emailID.String(), accountID.String(),
	).Scan(
		&id, &item.SourceType, &item.MailboxID, &item.MailboxAddress, &item.MailboxRemark,
		&mbDeleted, &item.Sender, &item.Subject, &item.BodyText, &item.BodyHTML, &item.RawMessage,
		&item.SizeBytes, &receivedAt, &starredAt,
	)
	if err != nil {
		return nil, err
	}
	if item.SourceType == "retained" && !isAdmin {
		return nil, sql.ErrNoRows
	}
	if allowedDomainIDs != nil {
		allowedNames := s.allowedDomainNamesSet(ctx, allowedDomainIDs)
		if !allowedNames[extractDomainFromAddress(item.MailboxAddress)] {
			return nil, sql.ErrNoRows
		}
	}
	item.ID = parseUUID(id)
	item.MailboxDeleted = mbDeleted == 1
	item.ReceivedAt = parseTime(receivedAt)
	item.StarredAt = parseTime(starredAt)
	return &item, nil
}

func (s *Store) UnstarEmailByID(ctx context.Context, accountID uuid.UUID, emailID uuid.UUID) error {
	var sourceType, mailboxID string
	if err := s.db.QueryRowContext(ctx,
		`SELECT source_type, mailbox_id FROM starred_emails WHERE id = ? AND account_id = ?`,
		emailID.String(), accountID.String(),
	).Scan(&sourceType, &mailboxID); err != nil {
		return err
	}

	if _, err := s.db.ExecContext(ctx,
		`DELETE FROM starred_emails WHERE id = ? AND account_id = ?`,
		emailID.String(), accountID.String(),
	); err != nil {
		return err
	}

	if sourceType == "retained" {
		_, _ = s.db.ExecContext(ctx, `UPDATE retained_mails SET is_starred = 0 WHERE id = ?`, emailID.String())
	} else if mailboxID != "" {
		_, _ = s.db.ExecContext(ctx, `UPDATE emails SET is_starred = 0 WHERE id = ? AND mailbox_id = ?`, emailID.String(), mailboxID)
	}
	return nil
}
