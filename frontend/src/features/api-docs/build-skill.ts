export function buildSimpleMailSkill(baseUrl: string): string {
  const origin = baseUrl.replace(/\/+$/, '')

  return `---
name: simple-mail
description: Operate a Simple Mail disposable email server via REST API — create/pin/renew/delete temporary mailboxes, poll and read incoming emails or OTP verification codes, manage multiple scoped API keys, configure domains/domain groups, and administer multi-account quotas.
---

# Simple Mail API Skill

Use this skill whenever the user asks to create temporary email addresses, receive/read verification codes or emails, manage disposable domains, issue scoped API keys, or administer Simple Mail accounts.

## 1. Connection & Authentication

- **Base URL**: \`${origin}\` (override via \`SIMPLEMAIL_BASE_URL\` if needed)
- **API Key**: Read from environment variable \`SIMPLEMAIL_API_KEY\` (never hardcode secrets in committed files; users can create scoped/read-only keys at \`${origin}/api-keys\`).
- **Auth Header** (preferred):
  \`\`\`
  Authorization: Bearer $SIMPLEMAIL_API_KEY
  \`\`\`
  (Query param \`?api_key=$SIMPLEMAIL_API_KEY\` is also accepted.)
- **Content-Type**: \`application/json\` for all \`POST\` / \`PUT\` requests.

### Permission & Scoping Rules
1. **API Key Scope**:
   - \`read_write\`: Full access allowed by the owning account.
   - \`read_only\`: Only \`GET\` / \`HEAD\` / \`OPTIONS\` requests succeed; any write/delete returns \`403\`.
2. **Domain Visibility & Intersection**:
   - Effective accessible domains = \`Account Authorized Domains (groups ∪ direct domains ∪ self-owned private domains) ∩ Key allowed_domain_ids\`.
   - If \`allowed_domain_ids\` is empty (\`[]\`), the key inherits all domains accessible to the account.
   - Mailboxes and emails outside the key's allowed domains return \`404\`.
3. **Quotas (Non-Admin Accounts)**:
   - \`max_active_mailboxes = 0\`: Account cannot self-create mailboxes (can only use admin-assigned ones).
   - \`max_pinned_mailboxes = 0\`: Account cannot pin mailboxes permanently.
   - \`can_submit_domain = false\`: Account cannot submit custom domains.
   - Frozen (\`is_active = false\`) or expired accounts/keys return \`403\` / \`401\`.

---

## 2. Standard Agent Workflow: Receive a Verification Code (OTP)

\`\`\`bash
BASE="\${SIMPLEMAIL_BASE_URL:-${origin}}"
AUTH="Authorization: Bearer \$SIMPLEMAIL_API_KEY"

# 1. Create a random temporary mailbox (or pass {"address":"custom","domain":"example.com","remark":"signup"})
MB=$(curl -sS -X POST "$BASE/api/mailboxes" -H "$AUTH" -H "Content-Type: application/json" -d '{}')
MB_ID=$(echo "$MB" | jq -r '.mailbox.id')
MB_ADDR=$(echo "$MB" | jq -r '.mailbox.full_address')
echo "Mailbox: $MB_ADDR ($MB_ID)"

# 2. Poll inbox until a message arrives (every 3-5s)
for i in $(seq 1 12); do
  LIST=$(curl -sS "$BASE/api/mailboxes/$MB_ID/emails" -H "$AUTH")
  EMAIL_ID=$(echo "$LIST" | jq -r '.data[0].id // empty')
  [ -n "$EMAIL_ID" ] && break
  sleep 4
done

# 3. Read full email content (subject, body_text, body_html, raw_message)
curl -sS "$BASE/api/mailboxes/$MB_ID/emails/$EMAIL_ID" -H "$AUTH" | jq '.email | {sender, subject, body_text}'

# 4. Clean up when done (skip if user wants to keep/pin the mailbox)
curl -sS -X DELETE "$BASE/api/mailboxes/$MB_ID" -H "$AUTH"
\`\`\`

---

## 3. Complete REST API Reference

### 3.1 Public & Health (No Auth)

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`GET\` | \`/health\` | Service health check | — |
| \`GET\` | \`/public/settings\` | Public site config (\`site_title\`, \`registration_open\`, \`smtp_server_ip\`, \`announcement\`, privacy flags) | — |
| \`GET\` | \`/public/stats\` | Platform aggregate counts | — |
| \`POST\` | \`/public/register\` | Self-register account (when \`registration_open=true\`) | \`{"username":"alice"}\` → returns \`id\`, \`username\`, \`api_key\` |

### 3.2 Identity & Multi-API-Key Management

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`GET\` | \`/api/me\` | Current account profile, quotas, domain grants, and \`current_key\` metadata | — |
| \`GET\` | \`/api/keys\` | List all API keys owned by current account | — |
| \`POST\` | \`/api/keys\` | Create a new API key for current account | \`{"name":"CI ReadOnly","scope":"read_only","allowed_domain_ids":[1],"expires_at":"2026-12-31T23:59:59Z"}\` (all fields optional; \`scope\`: \`read_write\` \\| \`read_only\`) |
| \`DELETE\` | \`/api/keys/:key_id\` | Revoke an owned API key | — |

### 3.3 Mailboxes

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`POST\` | \`/api/mailboxes\` | Create a temporary mailbox | \`{"address":"optional-prefix","domain":"optional.domain","remark":"optional <=64 chars"}\` (all optional; empty prefix auto-generates with collision retry) |
| \`GET\` | \`/api/mailboxes\` | List mailboxes owned by current account (filtered by key domain scope) | \`?page=1&size=20\` |
| \`PUT\` | \`/api/mailboxes/:id/renew\` | Extend an active mailbox's TTL or restore an expired mailbox | \`{"minutes":30}\` (1–1440; extends from \`max(now, expires_at)\`) |
| \`PUT\` | \`/api/mailboxes/:id/pin\` | Pin permanently (skip TTL cleanup) or unpin | \`{"pinned":true}\` |
| \`PUT\` | \`/api/mailboxes/:id/remark\` | Set or clear mailbox label/remark | \`{"remark":"Stripe test"}\` (<=64 chars) |
| \`DELETE\` | \`/api/mailboxes/:id\` | Permanently delete mailbox and all its emails | — |

### 3.4 Emails

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`GET\` | \`/api/mailboxes/:id/emails\` | List emails in mailbox (newest first) | \`?page=1&size=20\` |
| \`GET\` | \`/api/mailboxes/:id/emails/:email_id\` | Read full email (\`sender\`, \`subject\`, \`body_text\`, \`body_html\`, \`raw_message\`, \`size_bytes\`, \`is_starred\`, \`received_at\`) | — |
| \`PUT\` | \`/api/mailboxes/:id/emails/:email_id/star\` | Star or unstar an email (starred emails are archived independently and survive mailbox deletion/expiry) | \`{"starred":true}\` |
| \`GET\` | \`/api/starred-emails\` | List all starred emails across mailboxes & retained mails with source mailbox metadata | \`?page=1&size=50\` |
| \`GET\` | \`/api/starred-emails/:id\` | Read full archived starred email content | — |
| \`DELETE\` | \`/api/starred-emails/:id\` | Remove an email from starred archive (also unstars original if still present) | — |
| \`DELETE\` | \`/api/mailboxes/:id/emails/:email_id\` | Delete a single email | — |

### 3.5 Domains & Stats

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`GET\` | \`/api/domains\` | List domains accessible to current account & key | — |
| \`GET\` | \`/api/domains/:id/status\` | Check domain MX verification status (\`active\` / \`pending\` / \`disabled\`) | — |
| \`POST\` | \`/api/domains/submit\` | Submit a domain for automatic MX verification (non-admin submissions become private to submitter) | \`{"domain":"mail.example.com","hostname":"mx.example.com"}\` (\`hostname\` optional) |
| \`GET\` | \`/api/stats\` | Platform statistics (\`total_mailboxes\`, \`active_mailboxes\`, \`total_emails\`, \`active_domains\`, \`pending_domains\`, \`total_accounts\`) | — |

---

## 4. Admin API Reference (Requires \`is_admin: true\` + \`read_write\` Key)

### 4.1 Accounts, Delegated Mailboxes & Account Keys

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`GET\` | \`/api/admin/accounts\` | List all accounts with quotas, domain grants, and usage counts | \`?page=1&size=100\` |
| \`POST\` | \`/api/admin/accounts\` | Create a new account (auto-issues primary API key) | \`{"username":"bob","remark":"QA","is_admin":false,"expires_at":null,"max_active_mailboxes":10,"max_pinned_mailboxes":2,"rate_limit":null,"can_submit_domain":true,"group_ids":[1],"domain_ids":[]}\` |
| \`PUT\` | \`/api/admin/accounts/:id\` | Update role, freeze/unfreeze, expiry, domain groups/direct domains, or quotas (protected against self-lockout / removing last admin) | Any subset of \`remark\`, \`is_admin\`, \`is_active\`, \`expires_at\`, \`clear_expires_at\`, \`max_active_mailboxes\`, \`clear_max_active_mailboxes\`, \`max_pinned_mailboxes\`, \`clear_max_pinned_mailboxes\`, \`rate_limit\`, \`clear_rate_limit\`, \`can_submit_domain\`, \`group_ids\`, \`domain_ids\` |
| \`DELETE\` | \`/api/admin/accounts/:id\` | Delete an account and all its keys/mailboxes | — |
| \`GET\` | \`/api/admin/accounts/:id/mailboxes\` | List mailboxes belonging to a target account | \`?page=1&size=100\` |
| \`POST\` | \`/api/admin/accounts/:id/mailboxes\` | Create/assign a specific mailbox for a target account (bypasses user's \`max_active_mailboxes\` cap) | \`{"address":"vip","domain":"example.com","remark":"Assigned","is_pinned":true,"ttl_minutes":30}\` |
| \`DELETE\` | \`/api/admin/accounts/:id/mailboxes/:mailbox_id\` | Delete a mailbox belonging to a target account | — |
| \`GET\` | \`/api/admin/accounts/:id/keys\` | List all API keys of a target account | — |
| \`POST\` | \`/api/admin/accounts/:id/keys\` | Issue a new scoped API key for a target account | \`{"name":"script","scope":"read_only","allowed_domain_ids":[1],"expires_at":null}\` |
| \`DELETE\` | \`/api/admin/accounts/:id/keys/:key_id\` | Revoke a specific API key of a target account | — |

### 4.2 Domain Groups

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`GET\` | \`/api/admin/domain-groups\` | List all domain groups (includes built-in default group \`公共池\`) | — |
| \`POST\` | \`/api/admin/domain-groups\` | Create a domain group | \`{"name":"VIP","description":"Clean domains","domain_ids":[1,2]}\` |
| \`PUT\` | \`/api/admin/domain-groups/:id\` | Update group name, description, or member \`domain_ids\` | \`{"name":"VIP","description":"...","domain_ids":[1,2]}\` |
| \`DELETE\` | \`/api/admin/domain-groups/:id\` | Delete a custom group (cannot delete default group; domains themselves are kept) | — |
| \`PUT\` | \`/api/admin/domains/:id/groups\` | Replace the group memberships of a single domain (\`[]\` makes it ungrouped/private) | \`{"group_ids":[1,2]}\` |

### 4.3 Domain Pool & Cloudflare Automation

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`POST\` | \`/api/admin/domains\` | Force-add an active domain to the pool | \`{"domain":"example.com","hostname":"mx.example.com"}\` |
| \`POST\` | \`/api/admin/domains/mx-import\` | Check MX record and import (set \`force:true\` to bypass MX check) | \`{"domain":"example.com","hostname":"mx.example.com","force":false}\` |
| \`POST\` | \`/api/admin/domains/mx-register\` | Submit domain to auto-MX verification queue | \`{"domain":"example.com","hostname":"mx.example.com"}\` |
| \`POST\` | \`/api/admin/domains/cf-create\` | Create MX record via Cloudflare API and add domain | \`{"domain":"sub.example.com","hostname":"mx.example.com","zone":"optional"}\` |
| \`PUT\` | \`/api/admin/domains/:id/toggle\` | Enable or disable a domain | \`{"active":true}\` |
| \`PUT\` | \`/api/admin/domains/:id/hostname\` | Update MX target hostname | \`{"hostname":"mx2.example.com"}\` |
| \`DELETE\` | \`/api/admin/domains/:id\` | Delete domain locally (and its mailboxes/emails) | — |
| \`DELETE\` | \`/api/admin/domains/:id/cf\` | Delete Cloudflare MX record and remove domain locally | — |
| \`PUT\` | \`/api/admin/domains/batch/toggle\` | Batch enable/disable domains | \`{"ids":[1,2],"active":true}\` |
| \`PUT\` | \`/api/admin/domains/batch/delete\` | Batch delete domains locally | \`{"ids":[1,2]}\` |
| \`PUT\` | \`/api/admin/domains/batch/cf-delete\` | Batch delete Cloudflare MX records and local domains | \`{"ids":[1,2]}\` |

### 4.4 Settings & Retained Mails

| Method | Path | Description | Body / Query |
| --- | --- | --- | --- |
| \`GET\` | \`/api/admin/settings\` | Read all system settings (SMTP IP, TTL, registration, CF token, retained patterns, privacy flags) | — |
| \`PUT\` | \`/api/admin/settings\` | Update system settings (key-value string map) | \`{"mailbox_ttl_minutes":"30","registration_open":"false"}\` |
| \`GET\` | \`/api/admin/retained-mails\` | List catch-all / retained emails sent to nonexistent or expired addresses | \`?page=1&size=20\` |
| \`GET\` | \`/api/admin/retained-mails/:id\` | Read full retained email content & raw MIME | — |
| \`PUT\` | \`/api/admin/retained-mails/:id/star\` | Star or unstar a retained email (syncs into \`/api/starred-emails\`) | \`{"starred":true}\` |
| \`DELETE\` | \`/api/admin/retained-mails/:id\` | Delete a retained email | — |

---

## 5. Error Handling Guide

| HTTP Status | Meaning & Recommended Agent Action |
| --- | --- |
| \`401 Unauthorized\` | Missing, invalid, or expired API key. Ask user to verify \`SIMPLEMAIL_API_KEY\`. |
| \`403 Forbidden\` | Frozen/expired account, \`read_only\` key attempting a write, domain not authorized, or quota limit reached (e.g., \`max_active_mailboxes\` / \`max_pinned_mailboxes\`). Read the JSON \`error\` message and report clearly to user. |
| \`404 Not Found\` | Resource does not exist or is outside the API key's \`allowed_domain_ids\` scope. |
| \`409 Conflict\` | Custom mailbox address or domain/username already taken. Retry with a different prefix or domain. |
| \`429 Too Many Requests\` | Per-account or global rate limit exceeded. Back off before retrying. |
`
}
