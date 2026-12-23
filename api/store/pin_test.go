package store

import (
	"context"
	"testing"
	"time"
)

func TestMailboxPinLifecycle(t *testing.T) {
	s, cleanup := newTestStore(t)
	defer cleanup()
	ctx := context.Background()

	acct, err := s.CreateAccount(ctx, "testuser")
	if err != nil {
		t.Fatalf("CreateAccount: %v", err)
	}
	d, err := s.AddDomain(ctx, "pin.example.com", "mail.x.com")
	if err != nil {
		t.Fatalf("AddDomain: %v", err)
	}

	mb, err := s.CreateMailbox(ctx, acct.ID, "alice", d.ID, "alice@pin.example.com", 30, "")
	if err != nil {
		t.Fatalf("CreateMailbox: %v", err)
	}
	if mb.IsPinned {
		t.Errorf("new mailbox IsPinned = true, want false")
	}

	pinned, err := s.SetMailboxPinned(ctx, mb.ID, acct.ID, true, 30)
	if err != nil {
		t.Fatalf("SetMailboxPinned(true): %v", err)
	}
	if !pinned.IsPinned {
		t.Errorf("after pin IsPinned = false, want true")
	}

	if _, err := s.db.ExecContext(ctx,
		`UPDATE mailboxes SET expires_at = datetime('now', '-1 hour') WHERE id = ?`, mb.ID.String()); err != nil {
		t.Fatalf("force expire: %v", err)
	}
	deleted, err := s.DeleteExpiredMailboxes(ctx)
	if err != nil {
		t.Fatalf("DeleteExpiredMailboxes: %v", err)
	}
	if deleted != 0 {
		t.Errorf("DeleteExpiredMailboxes removed %d mailboxes, want 0", deleted)
	}

	unpinned, err := s.SetMailboxPinned(ctx, mb.ID, acct.ID, false, 30)
	if err != nil {
		t.Fatalf("SetMailboxPinned(false): %v", err)
	}
	if unpinned.IsPinned {
		t.Errorf("after unpin IsPinned = true, want false")
	}
	if unpinned.ExpiresAt.Before(time.Now().UTC().Add(29 * time.Minute)) {
		t.Errorf("ExpiresAt after unpin not reset: got %v", unpinned.ExpiresAt)
	}
}
