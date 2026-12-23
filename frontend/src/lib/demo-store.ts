import type {
  Account,
  AddDomainResponse,
  AdminSettings,
  APIKeyItem,
  CFCreateResponse,
  CreateAccountInput,
  CreateAPIKeyInput,
  DNSRecord,
  Domain,
  DomainGroup,
  EmailDetail,
  EmailSummary,
  Mailbox,
  MXRegisterResponse,
  PaginatedList,
  PublicSettings,
  RetainedMailDetail,
  RetainedMailSummary,
  StarredEmailDetail,
  StarredEmailSummary,
  Stats,
  UpdateAccountInput,
} from '@/types/api'

const now = Date.now()
const min = 60 * 1000
const hr = 60 * min
const day = 24 * hr

let nextDomainId = 6
let nextGroupId = 4

const demoSettings: AdminSettings = {
  registration_open: 'true',
  site_title: 'Simple Mail',
  announcement: '已启用高可用多域名 MX 自动验证，支持一键提取验证码与 Cloudflare 子域名自动部署。',
  smtp_server_ip: '203.0.113.42',
  cf_api_token: 'cf_demo_token_xxxxxxxxxxxxxxxxxxxx',
  default_domain: 'mail.nightfly.dev',
  mailbox_ttl_minutes: '30',
  max_mailboxes_per_user: '10',
  retained_domain_patterns: '["*.nightfly.dev"]',
  privacy_block_remote_images: 'true',
  privacy_strip_tracking_params: 'true',
  privacy_strict_sandbox: 'true',
}

let demoDomainGroups: DomainGroup[] = [
  {
    id: 1,
    name: '公共池',
    description: '默认公共域名池，普通账号默认可访问',
    is_default: true,
    domain_ids: [1, 2],
    domain_count: 2,
    created_at: new Date(now - 30 * day).toISOString(),
  },
  {
    id: 2,
    name: '压测专用组',
    description: 'CI 与自动化测试脚本专用域名',
    is_default: false,
    domain_ids: [3],
    domain_count: 1,
    created_at: new Date(now - 10 * day).toISOString(),
  },
  {
    id: 3,
    name: 'VIP 洁净组',
    description: '高信誉洁净收件域名',
    is_default: false,
    domain_ids: [1],
    domain_count: 1,
    created_at: new Date(now - 7 * day).toISOString(),
  },
]

let demoAccounts: Account[] = [
  {
    id: 'acc-admin-001',
    username: 'admin',
    api_key: 'tm_demo_admin_9f8e7d6c5b4a3210',
    remark: '初始站长账号',
    is_admin: true,
    is_active: true,
    expires_at: null,
    max_active_mailboxes: null,
    max_pinned_mailboxes: null,
    rate_limit: null,
    can_submit_domain: true,
    group_ids: [1],
    domain_ids: [],
    created_at: new Date(now - 14 * day).toISOString(),
  },
  {
    id: 'acc-user-002',
    username: 'alex_chen',
    api_key: 'tm_demo_user_1a2b3c4d5e6f7890',
    remark: '研发测试同事',
    is_admin: false,
    is_active: true,
    expires_at: null,
    max_active_mailboxes: 5,
    max_pinned_mailboxes: 2,
    rate_limit: null,
    can_submit_domain: true,
    group_ids: [1],
    domain_ids: [],
    created_at: new Date(now - 5 * day).toISOString(),
  },
  {
    id: 'acc-user-003',
    username: 'ci_runner',
    api_key: 'tm_demo_ci_5544332211aabbcc',
    remark: 'GitHub Actions 自动化',
    is_admin: false,
    is_active: true,
    expires_at: null,
    max_active_mailboxes: 50,
    max_pinned_mailboxes: 0,
    rate_limit: 2000,
    can_submit_domain: false,
    group_ids: [2],
    domain_ids: [],
    created_at: new Date(now - 2 * day).toISOString(),
  },
  {
    id: 'acc-user-004',
    username: 'guest_verify',
    api_key: 'tm_demo_guest_9988776655443322',
    remark: '外部协作者（仅看指定邮箱）',
    is_admin: false,
    is_active: true,
    expires_at: new Date(now + 7 * day).toISOString(),
    max_active_mailboxes: 0,
    max_pinned_mailboxes: 0,
    rate_limit: 60,
    can_submit_domain: false,
    group_ids: [],
    domain_ids: [1],
    created_at: new Date(now - 1 * day).toISOString(),
  },
]

let demoApiKeys: APIKeyItem[] = [
  {
    id: 'key-admin-1',
    account_id: 'acc-admin-001',
    name: '主密钥',
    key_value: 'tm_demo_admin_9f8e7d6c5b4a3210',
    scope: 'read_write',
    allowed_domain_ids: [],
    expires_at: null,
    created_at: new Date(now - 14 * day).toISOString(),
  },
  {
    id: 'key-admin-2',
    account_id: 'acc-admin-001',
    name: '只读巡检密钥',
    key_value: 'tm_key_readonly_nightfly_demo01',
    scope: 'read_only',
    allowed_domain_ids: [1],
    expires_at: new Date(now + 30 * day).toISOString(),
    created_at: new Date(now - 3 * day).toISOString(),
  },
  {
    id: 'key-user-1',
    account_id: 'acc-user-002',
    name: '主密钥',
    key_value: 'tm_demo_user_1a2b3c4d5e6f7890',
    scope: 'read_write',
    allowed_domain_ids: [],
    expires_at: null,
    created_at: new Date(now - 5 * day).toISOString(),
  },
  {
    id: 'key-user-2',
    account_id: 'acc-user-002',
    name: '本地脚本（仅限 nightfly）',
    key_value: 'tm_key_alex_nightfly_only_002',
    scope: 'read_write',
    allowed_domain_ids: [1],
    expires_at: new Date(now + 60 * day).toISOString(),
    created_at: new Date(now - 2 * day).toISOString(),
  },
  {
    id: 'key-ci-1',
    account_id: 'acc-user-003',
    name: '主密钥',
    key_value: 'tm_demo_ci_5544332211aabbcc',
    scope: 'read_write',
    allowed_domain_ids: [],
    expires_at: null,
    created_at: new Date(now - 2 * day).toISOString(),
  },
  {
    id: 'key-guest-1',
    account_id: 'acc-user-004',
    name: '主密钥',
    key_value: 'tm_demo_guest_9988776655443322',
    scope: 'read_only',
    allowed_domain_ids: [1],
    expires_at: new Date(now + 7 * day).toISOString(),
    created_at: new Date(now - 1 * day).toISOString(),
  },
]

let demoDomains: Domain[] = [
  {
    id: 1,
    domain: 'mail.nightfly.dev',
    hostname: 'mx1.nightfly.dev',
    is_active: true,
    status: 'active',
    owner_account_id: '',
    group_ids: [1, 3],
    created_at: new Date(now - 20 * day).toISOString(),
    mx_checked_at: new Date(now - 12 * min).toISOString(),
  },
  {
    id: 2,
    domain: 'inbox.quickdrop.io',
    hostname: 'mx1.nightfly.dev',
    is_active: true,
    status: 'active',
    owner_account_id: '',
    group_ids: [1],
    created_at: new Date(now - 12 * day).toISOString(),
    mx_checked_at: new Date(now - 18 * min).toISOString(),
  },
  {
    id: 3,
    domain: 'temp.cloudbox.app',
    hostname: 'mx2.cloudbox.app',
    is_active: true,
    status: 'active',
    owner_account_id: '',
    group_ids: [2],
    created_at: new Date(now - 7 * day).toISOString(),
    mx_checked_at: new Date(now - 25 * min).toISOString(),
  },
  {
    id: 4,
    domain: 'verify.edgepost.cc',
    hostname: 'mx1.nightfly.dev',
    is_active: false,
    status: 'pending',
    owner_account_id: '',
    group_ids: [1],
    created_at: new Date(now - 6 * min).toISOString(),
    mx_checked_at: new Date(now - 22 * 1000).toISOString(),
  },
  {
    id: 5,
    domain: 'legacy.oldmail.org',
    hostname: 'mail.oldmail.org',
    is_active: false,
    status: 'disabled',
    owner_account_id: '',
    group_ids: [],
    created_at: new Date(now - 45 * day).toISOString(),
    mx_checked_at: new Date(now - 3 * hr).toISOString(),
  },
]

let demoMailboxes: Mailbox[] = [
  {
    id: 'mb-001',
    account_id: 'acc-admin-001',
    address: 'stripe-test',
    domain_id: 1,
    full_address: 'stripe-test@mail.nightfly.dev',
    remark: 'Stripe 支付联调',
    is_pinned: true,
    created_at: new Date(now - 8 * min).toISOString(),
    expires_at: new Date(now + 22 * min).toISOString(),
  },
  {
    id: 'mb-002',
    account_id: 'acc-admin-001',
    address: 'k8s-signup',
    domain_id: 2,
    full_address: 'k8s-signup@inbox.quickdrop.io',
    remark: '',
    is_pinned: false,
    created_at: new Date(now - 24 * min).toISOString(),
    expires_at: new Date(now + 4 * min).toISOString(),
  },
  {
    id: 'mb-003',
    account_id: 'acc-admin-001',
    address: 'archive-dev',
    domain_id: 3,
    full_address: 'archive-dev@temp.cloudbox.app',
    remark: '历史归档验证',
    is_pinned: false,
    created_at: new Date(now - 55 * min).toISOString(),
    expires_at: new Date(now - 10 * min).toISOString(),
  },
  {
    id: 'mb-user-001',
    account_id: 'acc-user-002',
    address: 'alex-dev',
    domain_id: 1,
    full_address: 'alex-dev@mail.nightfly.dev',
    remark: '联调收件箱',
    is_pinned: true,
    created_at: new Date(now - 15 * min).toISOString(),
    expires_at: new Date(now + 15 * min).toISOString(),
  },
  {
    id: 'mb-guest-001',
    account_id: 'acc-user-004',
    address: 'team-otp',
    domain_id: 1,
    full_address: 'team-otp@mail.nightfly.dev',
    remark: '管理员分配的固定接码邮箱',
    is_pinned: true,
    created_at: new Date(now - 2 * hr).toISOString(),
    expires_at: new Date(now + 10 * min).toISOString(),
  },
]

let demoEmails: Record<string, EmailDetail[]> = {
  'mb-001': [
    {
      id: 'em-101',
      mailbox_id: 'mb-001',
      sender: 'Linear <no-reply@linear.app>',
      subject: 'Your Linear login verification code: 482916',
      body_text:
        'Hi there,\n\nUse the verification code below to sign in to Linear:\n\n482916\n\nThis code is valid for 10 minutes. If you did not request this email, you can safely ignore it.\n\n— Linear Security Team',
      body_html: `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;padding:32px;color:#0f172a;margin:0"><img src="https://track.linear-analytics.invalid/open.gif?uid=demo-101" width="1" height="1" style="display:none" /><div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:32px"><div style="font-weight:700;font-size:18px;margin-bottom:16px">Linear</div><h2 style="margin:0 0 12px;font-size:20px;font-weight:600">Sign in to your workspace</h2><p style="color:#475569;line-height:1.6;font-size:14px">Enter the following 6-digit verification code to complete sign-in:</p><div style="margin:24px 0;padding:18px;background:#f1f5f9;border-radius:10px;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a">482916</div><p style="color:#64748b;font-size:13px;line-height:1.5">This verification code expires in 10 minutes. <a href="https://linear.app/security?utm_source=email&utm_campaign=otp_login&mc_eid=abc123" style="color:#4f46e5">Manage security settings</a></p></div></body></html>`,
      raw_message: `Return-Path: <no-reply@linear.app>\nDelivered-To: stripe-test@mail.nightfly.dev\nFrom: Linear <no-reply@linear.app>\nTo: stripe-test@mail.nightfly.dev\nSubject: Your Linear login verification code: 482916\nDate: ${new Date(now - 2 * min).toUTCString()}\nContent-Type: multipart/alternative; boundary="b1"\n\n--b1\nContent-Type: text/plain; charset="utf-8"\n\nUse code 482916 to sign in to Linear.`,
      size_bytes: 2840,
      is_starred: true,
      received_at: new Date(now - 2 * min).toISOString(),
    },
    {
      id: 'em-102',
      mailbox_id: 'mb-001',
      sender: 'GitHub <noreply@github.com>',
      subject: '[GitHub] Please verify your device',
      body_text:
        'Hey there!\n\nA sign in attempt requires further verification because we did not recognize your device.\n\nVerification code: 930471\n\nDevice: Chrome on Linux\nLocation: San Francisco, US\n\nThanks,\nThe GitHub Team',
      body_html: `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;color:#1f2328;background:#ffffff;margin:0"><div style="max-width:540px;margin:0 auto;border:1px solid #d0d7de;border-radius:10px;padding:24px"><h3 style="margin-top:0">Please verify your device</h3><p style="font-size:14px;color:#57606a;line-height:1.6">A sign in attempt requires further verification because we did not recognize your device.</p><p style="font-size:14px">Verification code: <strong style="font-family:monospace;font-size:18px;background:#f6f8fa;padding:4px 10px;border-radius:6px">930471</strong></p><hr style="border:none;border-top:1px solid #d8dee4;margin:20px 0"/><p style="font-size:12px;color:#6e7781">Device: Chrome on Linux · San Francisco, US</p></div></body></html>`,
      raw_message: `From: GitHub <noreply@github.com>\nTo: stripe-test@mail.nightfly.dev\nSubject: [GitHub] Please verify your device\n\nVerification code: 930471`,
      size_bytes: 1920,
      received_at: new Date(now - 6 * min).toISOString(),
    },
    {
      id: 'em-103',
      mailbox_id: 'mb-001',
      sender: 'Cloudflare <no-reply@notify.cloudflare.com>',
      subject: 'Welcome to Cloudflare Developers',
      body_text:
        'Welcome aboard!\n\nYour developer account has been provisioned. You can now manage DNS zones, Workers, and R2 buckets via dashboard or API.',
      body_html: `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;color:#18181b;margin:0"><div style="max-width:540px;margin:0 auto"><h2>Welcome to Cloudflare Developers</h2><p style="line-height:1.65;color:#3f3f46;font-size:14px">Your developer account is ready. Create API tokens with <code>Zone:DNS:Edit</code> scope to automate subdomain MX provisioning directly from Simple Mail.</p><a href="https://dash.cloudflare.com" target="_blank" style="display:inline-block;margin-top:12px;background:#18181b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:500">Open Cloudflare Dashboard</a></div></body></html>`,
      raw_message: `From: Cloudflare <no-reply@notify.cloudflare.com>\nTo: stripe-test@mail.nightfly.dev\nSubject: Welcome to Cloudflare Developers`,
      size_bytes: 1540,
      received_at: new Date(now - 7 * min).toISOString(),
    },
  ],
  'mb-002': [
    {
      id: 'em-201',
      mailbox_id: 'mb-002',
      sender: 'Vercel <notifications@vercel.com>',
      subject: 'Confirm your email address — 验证码 715204',
      body_text: '请使用验证码 715204 完成 Vercel 账号邮箱验证，15 分钟内有效。',
      body_html: `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;color:#09090b;margin:0"><div style="max-width:500px;margin:0 auto;border:1px solid #e4e4e7;border-radius:12px;padding:28px"><div style="font-size:16px;font-weight:700;margin-bottom:14px">▲ Vercel</div><p style="font-size:14px;color:#52525b">请使用以下一次性验证码确认您的邮箱地址：</p><div style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 18px;background:#f4f4f5;border-radius:8px;display:inline-block;margin:10px 0">715204</div><p style="font-size:12px;color:#71717a;margin-top:14px">验证码 15 分钟内有效。</p></div></body></html>`,
      raw_message: `From: Vercel <notifications@vercel.com>\nTo: k8s-signup@inbox.quickdrop.io\nSubject: Confirm your email address — 验证码 715204`,
      size_bytes: 1620,
      received_at: new Date(now - 14 * min).toISOString(),
    },
  ],
  'mb-003': [],
  'mb-user-001': [
    {
      id: 'em-u1',
      mailbox_id: 'mb-user-001',
      sender: 'Stripe <security@stripe.com>',
      subject: 'Stripe Verification Code: 512089',
      body_text: 'Your Stripe verification code is 512089.',
      body_html: '',
      raw_message: 'From: security@stripe.com\nSubject: Stripe Verification Code: 512089\n\n512089',
      size_bytes: 720,
      received_at: new Date(now - 9 * min).toISOString(),
    },
  ],
  'mb-guest-001': [
    {
      id: 'em-g1',
      mailbox_id: 'mb-guest-001',
      sender: 'Apple <no_reply@email.apple.com>',
      subject: 'Apple ID 验证码：384920',
      body_text: '您的 Apple ID 验证码为 384920。',
      body_html: '',
      raw_message: 'From: no_reply@email.apple.com\nSubject: Apple ID 验证码：384920',
      size_bytes: 640,
      received_at: new Date(now - 5 * min).toISOString(),
    },
  ],
}

let demoRetainedMails: RetainedMailDetail[] = [
  {
    id: 'ret-001',
    recipient_address: 'unknown-bot@mail.nightfly.dev',
    sender: 'billing@saas-vendor.com',
    subject: 'Invoice #INV-2026-0891 Payment Receipt',
    body_text: 'Thank you for your payment of $19.00. Invoice #INV-2026-0891 is attached.',
    body_html: `<!doctype html><html><body style="font-family:-apple-system,sans-serif;padding:24px;color:#18181b"><h3>Payment Receipt</h3><p>Invoice <strong>#INV-2026-0891</strong> for <strong>$19.00</strong> has been paid.</p><p style="color:#71717a;font-size:13px">Sent to a non-existent mailbox and automatically retained for administrator inspection.</p></body></html>`,
    raw_message: `From: billing@saas-vendor.com\nTo: unknown-bot@mail.nightfly.dev\nSubject: Invoice #INV-2026-0891 Payment Receipt`,
    size_bytes: 2140,
    is_starred: false,
    received_at: new Date(now - 35 * min).toISOString(),
  },
  {
    id: 'ret-002',
    recipient_address: 'expired-992@inbox.quickdrop.io',
    sender: 'security@openai.com',
    subject: 'Your verification code is 628190',
    body_text: 'Your one-time verification code is 628190. Do not share this code.',
    body_html: '',
    raw_message: `From: security@openai.com\nTo: expired-992@inbox.quickdrop.io\nSubject: Your verification code is 628190`,
    size_bytes: 980,
    is_starred: true,
    received_at: new Date(now - 2 * hr).toISOString(),
  },
]

interface DemoStarredEntry extends StarredEmailDetail {
  account_id: string
}

let demoStarredEmails: DemoStarredEntry[] = [
  {
    id: 'em-101',
    account_id: 'acc-admin-001',
    source_type: 'mailbox',
    mailbox_id: 'mb-001',
    mailbox_address: 'stripe-test@mail.nightfly.dev',
    mailbox_remark: 'Stripe 支付联调',
    mailbox_deleted: false,
    sender: 'Linear <no-reply@linear.app>',
    subject: 'Your Linear login verification code: 482916',
    body_text: demoEmails['mb-001'][0].body_text,
    body_html: demoEmails['mb-001'][0].body_html,
    raw_message: demoEmails['mb-001'][0].raw_message,
    size_bytes: demoEmails['mb-001'][0].size_bytes,
    received_at: demoEmails['mb-001'][0].received_at,
    starred_at: new Date(now - 2 * min).toISOString(),
  },
  {
    id: 'ret-002',
    account_id: 'acc-admin-001',
    source_type: 'retained',
    mailbox_id: '',
    mailbox_address: 'expired-992@inbox.quickdrop.io',
    mailbox_remark: '',
    mailbox_deleted: false,
    sender: 'security@openai.com',
    subject: 'Your verification code is 628190',
    body_text: 'Your one-time verification code is 628190. Do not share this code.',
    body_html: '',
    raw_message: `From: security@openai.com\nTo: expired-992@inbox.quickdrop.io\nSubject: Your verification code is 628190`,
    size_bytes: 980,
    received_at: new Date(now - 2 * hr).toISOString(),
    starred_at: new Date(now - 20 * min).toISOString(),
  },
  {
    id: 'em-archived-01',
    account_id: 'acc-admin-001',
    source_type: 'mailbox',
    mailbox_id: 'mb-deleted-legacy',
    mailbox_address: 'legacy-invoice@mail.nightfly.dev',
    mailbox_remark: '旧版账单（原邮箱已删）',
    mailbox_deleted: true,
    sender: 'Stripe <receipts@stripe.com>',
    subject: 'Your receipt from Acme Cloud #2041-8812',
    body_text: 'Payment of $24.00 received for Acme Cloud Pro. Receipt #2041-8812.',
    body_html: `<!doctype html><html><body style="font-family:-apple-system,sans-serif;padding:24px;color:#18181b"><h3>Stripe Receipt</h3><p>Payment of <strong>$24.00</strong> received for Acme Cloud Pro.</p><p style="color:#71717a;font-size:13px">即使原临时邮箱已被删除或过期清理，这封已收藏的邮件依然完整保留在收藏夹中。</p></body></html>`,
    raw_message: `From: Stripe <receipts@stripe.com>\nTo: legacy-invoice@mail.nightfly.dev\nSubject: Your receipt from Acme Cloud #2041-8812`,
    size_bytes: 1620,
    received_at: new Date(now - 18 * hr).toISOString(),
    starred_at: new Date(now - 17 * hr).toISOString(),
  },
]

function getActiveDemoKey(): string {
  try {
    return localStorage.getItem('tm_apikey') || ''
  } catch {
    return ''
  }
}

function resolveSession(overrideKey?: string): { account: Account; key: APIKeyItem } {
  const raw = (overrideKey ?? getActiveDemoKey()).trim()
  const key = demoApiKeys.find((k) => k.key_value === raw)
  if (!key) throw new Error('无效的演示 API Key')
  if (key.expires_at && new Date(key.expires_at).getTime() < Date.now()) {
    throw new Error('该 API Key 已过期')
  }
  const account = demoAccounts.find((a) => a.id === key.account_id)
  if (!account) throw new Error('账号不存在')
  if (account.is_active === false) throw new Error('该账号已被冻结，请联系管理员')
  if (account.expires_at && new Date(account.expires_at).getTime() < Date.now()) {
    throw new Error('该账号已过有效期')
  }
  return { account, key }
}

function assertWritable(key: APIKeyItem) {
  if (key.scope === 'read_only') {
    throw new Error('当前 API Key 仅限只读访问，无法执行写入或删除操作')
  }
}

function getEffectiveDomainIds(account: Account, key?: APIKeyItem): Set<number> | null {
  let base: Set<number> | null = null
  if (!account.is_admin) {
    base = new Set<number>()
    const gids = new Set(account.group_ids || [])
    for (const g of demoDomainGroups) {
      if (gids.has(g.id)) {
        for (const did of g.domain_ids) base.add(did)
      }
    }
    for (const did of account.domain_ids || []) base.add(did)
    for (const d of demoDomains) {
      if (d.owner_account_id === account.id) base.add(d.id)
    }
  }
  if (key && key.allowed_domain_ids.length > 0) {
    const narrowed = new Set<number>()
    for (const did of key.allowed_domain_ids) {
      if (base === null || base.has(did)) narrowed.add(did)
    }
    return narrowed
  }
  return base
}

function enrichAccount(a: Account): Account {
  const mbs = demoMailboxes.filter((m) => m.account_id === a.id)
  const activeCount = mbs.filter(
    (m) => m.is_pinned || new Date(m.expires_at).getTime() > Date.now()
  ).length
  const pinnedCount = mbs.filter((m) => m.is_pinned).length
  const keysCount = demoApiKeys.filter((k) => k.account_id === a.id).length
  return {
    ...a,
    group_ids: [...(a.group_ids || [])],
    domain_ids: [...(a.domain_ids || [])],
    active_mailboxes_count: activeCount,
    pinned_mailboxes_count: pinnedCount,
    keys_count: keysCount,
  }
}

function syncDomainGroupIds() {
  for (const d of demoDomains) {
    d.group_ids = demoDomainGroups.filter((g) => g.domain_ids.includes(d.id)).map((g) => g.id)
  }
  for (const g of demoDomainGroups) {
    g.domain_count = g.domain_ids.length
  }
}

function randomPrefix() {
  const adjectives = ['swift', 'nova', 'mint', 'cobalt', 'amber', 'quiet', 'lunar', 'pixel']
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)]
  const num = Math.floor(1000 + Math.random() * 9000)
  return `${adj}-${num}`
}

function buildDns(domain: string, hostname: string, serverIP: string): DNSRecord[] {
  if (hostname) {
    return [
      { type: 'MX', host: '@', value: hostname, priority: 10 },
      { type: 'TXT', host: '@', value: `v=spf1 ip4:${serverIP} ~all` },
    ]
  }
  const mailSub = `mail.${domain}`
  return [
    { type: 'MX', host: '@', value: mailSub, priority: 10 },
    { type: 'A', host: mailSub, value: serverIP },
    { type: 'TXT', host: '@', value: `v=spf1 ip4:${serverIP} ~all` },
  ]
}

const delay = (ms = 90) => new Promise((r) => setTimeout(r, ms))

export const demoBackend = {
  async getPublicSettings(): Promise<PublicSettings> {
    await delay(50)
    return {
      registration_open: demoSettings.registration_open === 'true',
      site_title: demoSettings.site_title || 'Simple Mail',
      smtp_server_ip: demoSettings.smtp_server_ip || '203.0.113.42',
      announcement: demoSettings.announcement || '',
      privacy_block_remote_images: demoSettings.privacy_block_remote_images !== 'false',
      privacy_strip_tracking_params: demoSettings.privacy_strip_tracking_params !== 'false',
      privacy_strict_sandbox: demoSettings.privacy_strict_sandbox !== 'false',
    }
  },

  async register(username: string): Promise<{ id: string; username: string; api_key: string; message: string }> {
    await delay()
    if (demoSettings.registration_open !== 'true') {
      throw new Error('管理员当前已关闭公开注册')
    }
    if (demoAccounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      throw new Error('用户名已存在')
    }
    const keyVal = `tm_demo_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 8)}`
    const created: Account = {
      id: `acc-${Date.now()}`,
      username,
      api_key: keyVal,
      remark: '',
      is_admin: false,
      is_active: true,
      can_submit_domain: true,
      group_ids: [1],
      domain_ids: [],
      created_at: new Date().toISOString(),
    }
    demoAccounts = [created, ...demoAccounts]
    demoApiKeys = [
      ...demoApiKeys,
      {
        id: `key-${Date.now()}`,
        account_id: created.id,
        name: '主密钥',
        key_value: keyVal,
        scope: 'read_write',
        allowed_domain_ids: [],
        expires_at: null,
        created_at: created.created_at,
      },
    ]
    return {
      id: created.id,
      username: created.username,
      api_key: keyVal,
      message: '注册成功，请妥善保存您的 API Key',
    }
  },

  async me(apiKey: string): Promise<Account> {
    await delay(60)
    const { account, key } = resolveSession(apiKey)
    return {
      ...enrichAccount(account),
      current_key: {
        id: key.id,
        name: key.name,
        scope: key.scope,
        allowed_domain_ids: [...key.allowed_domain_ids],
        expires_at: key.expires_at ?? null,
      },
    }
  },

  async listKeys(): Promise<APIKeyItem[]> {
    await delay(70)
    const { account } = resolveSession()
    return demoApiKeys.filter((k) => k.account_id === account.id).map((k) => ({ ...k }))
  },

  async createKey(body: CreateAPIKeyInput): Promise<APIKeyItem> {
    await delay(100)
    const { account, key } = resolveSession()
    assertWritable(key)
    const allowed = body.allowed_domain_ids || []
    if (!account.is_admin && allowed.length > 0) {
      const acctSet = getEffectiveDomainIds(account)
      if (acctSet && allowed.some((id) => !acctSet.has(id))) {
        throw new Error('Key 限定的域名超出该账号的可用域名范围')
      }
    }
    const created: APIKeyItem = {
      id: `key-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      account_id: account.id,
      name: (body.name || '').trim() || 'API 密钥',
      key_value: `tm_key_${Math.random().toString(36).slice(2, 16)}${Math.random().toString(36).slice(2, 8)}`,
      scope: body.scope === 'read_only' ? 'read_only' : 'read_write',
      allowed_domain_ids: [...allowed],
      expires_at: body.expires_at ?? null,
      created_at: new Date().toISOString(),
    }
    demoApiKeys = [...demoApiKeys, created]
    return { ...created }
  },

  async deleteKey(keyId: string): Promise<void> {
    await delay(80)
    const { account, key } = resolveSession()
    assertWritable(key)
    demoApiKeys = demoApiKeys.filter((k) => !(k.id === keyId && k.account_id === account.id))
  },

  async stats(): Promise<Stats> {
    await delay(60)
    const activeMailboxes = demoMailboxes.filter(
      (m) => m.is_pinned || new Date(m.expires_at).getTime() > Date.now()
    ).length
    const totalEmails = Object.values(demoEmails).reduce((sum, arr) => sum + arr.length, 0) + 1248
    return {
      total_mailboxes: demoMailboxes.length + 186,
      active_mailboxes: activeMailboxes,
      total_emails: totalEmails,
      active_domains: demoDomains.filter((d) => d.is_active).length,
      pending_domains: demoDomains.filter((d) => d.status === 'pending').length,
      total_accounts: demoAccounts.filter((a) => a.is_active !== false).length,
    }
  },

  async listDomains(): Promise<Domain[]> {
    await delay(70)
    syncDomainGroupIds()
    const { account, key } = resolveSession()
    const allowed = getEffectiveDomainIds(account, key)
    if (allowed === null) return demoDomains.map((d) => ({ ...d, group_ids: [...(d.group_ids || [])] }))
    return demoDomains
      .filter((d) => allowed.has(d.id))
      .map((d) => ({ ...d, group_ids: [...(d.group_ids || [])] }))
  },

  async getDomainStatus(id: number): Promise<Domain> {
    await delay(60)
    const { account, key } = resolveSession()
    const allowed = getEffectiveDomainIds(account, key)
    if (allowed !== null && !allowed.has(id)) throw new Error('domain not found')
    const found = demoDomains.find((d) => d.id === id)
    if (!found) throw new Error('domain not found')
    found.mx_checked_at = new Date().toISOString()
    return { ...found }
  },

  async submitDomain(body: { domain: string; hostname?: string }): Promise<MXRegisterResponse> {
    await delay(160)
    const { account, key } = resolveSession()
    assertWritable(key)
    if (!account.is_admin && account.can_submit_domain === false) {
      throw new Error('该账号无权自行提交域名，请联系管理员')
    }
    const clean = body.domain.trim().toLowerCase()
    const existing = demoDomains.find((d) => d.domain === clean)
    if (existing) {
      return { domain: existing, status: existing.status, message: '域名已存在于域名池' }
    }
    const ownerID = account.is_admin ? '' : account.id
    const created: Domain = {
      id: nextDomainId++,
      domain: clean,
      hostname: body.hostname?.trim() || `mail.${clean}`,
      is_active: false,
      status: 'pending',
      owner_account_id: ownerID,
      group_ids: ownerID ? [] : [1],
      created_at: new Date().toISOString(),
      mx_checked_at: new Date().toISOString(),
    }
    demoDomains = [created, ...demoDomains]
    if (!ownerID) {
      const def = demoDomainGroups.find((g) => g.is_default)
      if (def) def.domain_ids = [...def.domain_ids, created.id]
      syncDomainGroupIds()
    }
    return {
      domain: created,
      status: 'pending',
      server_ip: demoSettings.smtp_server_ip,
      mx_status: 'waiting for DNS propagation',
      message: ownerID
        ? `域名 ${clean} 已提交并归属为您的私有域名，正在等待 MX 验证`
        : `域名 ${clean} 已进入待验证队列，后台每 30 秒自动检测 MX 记录`,
      dns_required: buildDns(clean, body.hostname?.trim() || '', demoSettings.smtp_server_ip || '203.0.113.42'),
    }
  },

  async listMailboxes(): Promise<Mailbox[]> {
    await delay(70)
    const { account, key } = resolveSession()
    const allowed = key.allowed_domain_ids.length > 0 ? getEffectiveDomainIds(account, key) : null
    return demoMailboxes
      .filter((m) => m.account_id === account.id && (allowed === null || (m.domain_id !== undefined && allowed.has(m.domain_id))))
      .sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)))
      .map((m) => ({ ...m }))
  },

  async createMailbox(body?: { address?: string; domain?: string; remark?: string }): Promise<Mailbox> {
    await delay(100)
    const { account, key } = resolveSession()
    assertWritable(key)
    if (!account.is_admin && account.max_active_mailboxes !== null && account.max_active_mailboxes !== undefined) {
      const limit = account.max_active_mailboxes
      if (limit === 0) throw new Error('该账号不允许自行新建邮箱，请使用管理员分配的邮箱')
      const curActive = demoMailboxes.filter(
        (m) => m.account_id === account.id && (m.is_pinned || new Date(m.expires_at).getTime() > Date.now())
      ).length
      if (curActive >= limit) throw new Error(`已达到活跃邮箱数量上限（${curActive}/${limit}）`)
    }
    const allowed = getEffectiveDomainIds(account, key)
    const activeDomains = demoDomains.filter((d) => d.is_active && (allowed === null || allowed.has(d.id)))
    if (!activeDomains.length) throw new Error('当前账号/密钥暂无可用的激活域名')
    const domainObj = body?.domain
      ? activeDomains.find((d) => d.domain === body.domain)
      : activeDomains[Math.floor(Math.random() * activeDomains.length)]
    if (!domainObj) throw new Error('无权使用该域名创建邮箱')
    const customPrefix = (body?.address || '').trim().toLowerCase()
    const isRandom = !customPrefix
    let prefix = customPrefix || randomPrefix()
    let fullAddress = `${prefix}@${domainObj.domain}`
    if (isRandom) {
      for (let i = 0; i < 5 && demoMailboxes.some((m) => m.full_address === fullAddress); i++) {
        prefix = randomPrefix()
        fullAddress = `${prefix}@${domainObj.domain}`
      }
    }
    if (demoMailboxes.some((m) => m.full_address === fullAddress)) {
      throw new Error(`邮箱地址 ${fullAddress} 已被占用，请更换其他前缀或切换域名`)
    }
    const ttl = Number(demoSettings.mailbox_ttl_minutes || 30) || 30
    const created: Mailbox = {
      id: `mb-${Date.now()}`,
      account_id: account.id,
      address: prefix,
      domain_id: domainObj.id,
      full_address: fullAddress,
      remark: (body?.remark || '').trim(),
      is_pinned: false,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + ttl * min).toISOString(),
    }
    demoMailboxes = [created, ...demoMailboxes]
    demoEmails[created.id] = []
    return { ...created }
  },

  async deleteMailbox(id: string): Promise<void> {
    await delay(80)
    const { key } = resolveSession()
    assertWritable(key)
    demoMailboxes = demoMailboxes.filter((m) => m.id !== id)
    delete demoEmails[id]
  },

  async renewMailbox(id: string, minutes: number): Promise<Mailbox> {
    await delay(90)
    const { key } = resolveSession()
    assertWritable(key)
    const mb = demoMailboxes.find((m) => m.id === id)
    if (!mb) throw new Error('mailbox not found')
    if (mb.is_pinned) throw new Error('永久固定邮箱无需续期')
    const nowMs = Date.now()
    const curMs = new Date(mb.expires_at).getTime()
    const baseMs = Number.isFinite(curMs) && curMs > nowMs ? curMs : nowMs
    mb.expires_at = new Date(baseMs + minutes * min).toISOString()
    return { ...mb }
  },

  async updateMailboxRemark(id: string, remark: string): Promise<Mailbox> {
    await delay(80)
    const { key } = resolveSession()
    assertWritable(key)
    const mb = demoMailboxes.find((m) => m.id === id)
    if (!mb) throw new Error('mailbox not found')
    mb.remark = remark.trim()
    return { ...mb }
  },

  async pinMailbox(id: string, pinned: boolean): Promise<Mailbox> {
    await delay(80)
    const { account, key } = resolveSession()
    assertWritable(key)
    const mb = demoMailboxes.find((m) => m.id === id)
    if (!mb) throw new Error('mailbox not found')
    if (pinned && !mb.is_pinned && !account.is_admin && account.max_pinned_mailboxes !== null && account.max_pinned_mailboxes !== undefined) {
      const limit = account.max_pinned_mailboxes
      if (limit === 0) throw new Error('该账号不允许永久固定邮箱')
      const curPinned = demoMailboxes.filter((m) => m.account_id === account.id && m.is_pinned).length
      if (curPinned >= limit) throw new Error(`已达到永久固定邮箱上限（${curPinned}/${limit}）`)
    }
    mb.is_pinned = pinned
    if (!pinned) {
      const ttl = Number(demoSettings.mailbox_ttl_minutes || 30) || 30
      mb.expires_at = new Date(Date.now() + ttl * min).toISOString()
    }
    return { ...mb }
  },

  async listEmails(mailboxId: string): Promise<EmailSummary[]> {
    await delay(60)
    return [...(demoEmails[mailboxId] || [])]
  },

  async getEmail(mailboxId: string, emailId: string): Promise<EmailDetail> {
    await delay(50)
    const found = (demoEmails[mailboxId] || []).find((e) => e.id === emailId)
    if (!found) throw new Error('email not found')
    return { ...found }
  },

  async deleteEmail(mailboxId: string, emailId: string): Promise<void> {
    await delay(70)
    const { key } = resolveSession()
    assertWritable(key)
    demoEmails[mailboxId] = (demoEmails[mailboxId] || []).filter((e) => e.id !== emailId)
  },

  async toggleEmailStar(mailboxId: string, emailId: string, starred: boolean): Promise<EmailDetail> {
    await delay(70)
    const { account, key } = resolveSession()
    assertWritable(key)
    const found = (demoEmails[mailboxId] || []).find((e) => e.id === emailId)
    if (!found) throw new Error('email not found')
    found.is_starred = starred
    if (starred) {
      const mb = demoMailboxes.find((m) => m.id === mailboxId)
      const entry: DemoStarredEntry = {
        id: found.id,
        account_id: account.id,
        source_type: 'mailbox',
        mailbox_id: mailboxId,
        mailbox_address: mb?.full_address || '',
        mailbox_remark: mb?.remark || '',
        mailbox_deleted: !mb,
        sender: found.sender,
        subject: found.subject,
        body_text: found.body_text,
        body_html: found.body_html,
        raw_message: found.raw_message,
        size_bytes: found.size_bytes,
        received_at: found.received_at,
        starred_at: new Date().toISOString(),
      }
      demoStarredEmails = [entry, ...demoStarredEmails.filter((s) => s.id !== found.id)]
    } else {
      demoStarredEmails = demoStarredEmails.filter((s) => !(s.id === emailId && s.account_id === account.id))
    }
    return { ...found }
  },

  async listStarredEmails(page = 1, size = 50): Promise<PaginatedList<StarredEmailSummary>> {
    await delay(70)
    const { account, key } = resolveSession()
    const allowedIds = key.allowed_domain_ids.length > 0 ? getEffectiveDomainIds(account, key) : null
    const allowedDomains = allowedIds
      ? new Set(demoDomains.filter((d) => allowedIds.has(d.id)).map((d) => d.domain.toLowerCase()))
      : null

    const visible = demoStarredEmails
      .filter((s) => {
        if (s.account_id !== account.id) return false
        if (s.source_type === 'retained' && !account.is_admin) return false
        if (allowedDomains) {
          const dom = (s.mailbox_address.split('@')[1] || '').toLowerCase()
          if (!allowedDomains.has(dom)) return false
        }
        return true
      })
      .map((s) => {
        const liveMb = s.source_type === 'mailbox' ? demoMailboxes.find((m) => m.id === s.mailbox_id) : null
        const { account_id: _, body_text: _bt, body_html: _bh, raw_message: _rm, ...summary } = s
        return {
          ...summary,
          mailbox_remark: liveMb?.remark || summary.mailbox_remark || '',
          mailbox_deleted: s.source_type === 'mailbox' ? !liveMb : false,
        }
      })

    const start = (page - 1) * size
    return {
      data: visible.slice(start, start + size),
      total: visible.length,
      page,
      size,
    }
  },

  async getStarredEmail(id: string): Promise<StarredEmailDetail> {
    await delay(60)
    const { account } = resolveSession()
    const found = demoStarredEmails.find((s) => s.id === id && s.account_id === account.id)
    if (!found) throw new Error('starred email not found')
    const liveMb = found.source_type === 'mailbox' ? demoMailboxes.find((m) => m.id === found.mailbox_id) : null
    const { account_id: _, ...rest } = found
    return {
      ...rest,
      mailbox_remark: liveMb?.remark || rest.mailbox_remark || '',
      mailbox_deleted: found.source_type === 'mailbox' ? !liveMb : false,
    }
  },

  async removeStarredEmail(id: string): Promise<void> {
    await delay(70)
    const { account, key } = resolveSession()
    assertWritable(key)
    const found = demoStarredEmails.find((s) => s.id === id && s.account_id === account.id)
    demoStarredEmails = demoStarredEmails.filter((s) => !(s.id === id && s.account_id === account.id))
    if (found?.source_type === 'retained') {
      const rm = demoRetainedMails.find((m) => m.id === id)
      if (rm) rm.is_starred = false
    } else if (found?.mailbox_id) {
      const em = (demoEmails[found.mailbox_id] || []).find((e) => e.id === id)
      if (em) em.is_starred = false
    }
  },

  simulateIncomingEmail(mailboxId: string): EmailDetail {
    const mb = demoMailboxes.find((m) => m.id === mailboxId)
    const code = String(Math.floor(100000 + Math.random() * 900000))
    const providers = [
      { sender: 'Stripe <security@stripe.com>', app: 'Stripe' },
      { sender: 'Notion <notify@mail.notion.so>', app: 'Notion' },
      { sender: 'Figma <no-reply@figma.com>', app: 'Figma' },
      { sender: 'Supabase <auth@supabase.io>', app: 'Supabase' },
    ]
    const pick = providers[Math.floor(Math.random() * providers.length)]
    const email: EmailDetail = {
      id: `em-${Date.now()}`,
      mailbox_id: mailboxId,
      sender: pick.sender,
      subject: `[${pick.app}] Login verification code: ${code}`,
      body_text: `Your ${pick.app} one-time verification code is ${code}.\n\nRecipient: ${mb?.full_address || ''}\nExpires in 10 minutes.`,
      body_html: `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:28px;background:#f8fafc;color:#0f172a;margin:0"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px"><div style="font-weight:700;font-size:16px;margin-bottom:12px">${pick.app}</div><p style="font-size:14px;color:#475569">Use this one-time code to verify your sign-in:</p><div style="margin:20px 0;padding:16px;background:#f1f5f9;border-radius:10px;text-align:center;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:8px">${code}</div><p style="font-size:12px;color:#64748b">Sent to ${mb?.full_address || ''} · Valid for 10 minutes.</p></div></body></html>`,
      raw_message: `From: ${pick.sender}\nTo: ${mb?.full_address || ''}\nSubject: [${pick.app}] Login verification code: ${code}\n\nCode: ${code}`,
      size_bytes: 1480,
      received_at: new Date().toISOString(),
    }
    demoEmails[mailboxId] = [email, ...(demoEmails[mailboxId] || [])]
    return email
  },

  admin: {
    async listAccounts(): Promise<Account[]> {
      await delay(70)
      return demoAccounts.map(enrichAccount)
    },

    async createAccount(input: CreateAccountInput): Promise<{ id: string; username: string; api_key: string; account: Account }> {
      await delay(110)
      if (demoAccounts.some((a) => a.username.toLowerCase() === input.username.trim().toLowerCase())) {
        throw new Error('用户名已存在')
      }
      const keyVal = `${input.is_admin ? 'tm_admin_' : 'tm_demo_'}${Math.random().toString(36).slice(2, 16)}`
      const defaultGroups =
        input.group_ids === undefined && (!input.domain_ids || input.domain_ids.length === 0) ? [1] : input.group_ids || []
      const created: Account = {
        id: `acc-${Date.now()}`,
        username: input.username.trim(),
        api_key: keyVal,
        remark: (input.remark || '').trim(),
        is_admin: Boolean(input.is_admin),
        is_active: true,
        expires_at: input.expires_at ?? null,
        max_active_mailboxes: input.max_active_mailboxes ?? null,
        max_pinned_mailboxes: input.max_pinned_mailboxes ?? null,
        rate_limit: input.rate_limit ?? null,
        can_submit_domain: input.can_submit_domain ?? true,
        group_ids: [...defaultGroups],
        domain_ids: [...(input.domain_ids || [])],
        created_at: new Date().toISOString(),
      }
      demoAccounts = [created, ...demoAccounts]
      demoApiKeys = [
        ...demoApiKeys,
        {
          id: `key-${Date.now()}`,
          account_id: created.id,
          name: '主密钥',
          key_value: keyVal,
          scope: 'read_write',
          allowed_domain_ids: [],
          expires_at: null,
          created_at: created.created_at,
        },
      ]
      return { id: created.id, username: created.username, api_key: keyVal, account: enrichAccount(created) }
    },

    async updateAccount(id: string, patch: UpdateAccountInput): Promise<Account> {
      await delay(90)
      const { account: actor } = resolveSession()
      const target = demoAccounts.find((a) => a.id === id)
      if (!target) throw new Error('account not found')

      if (actor.id === id) {
        if (patch.is_active === false) throw new Error('不能冻结当前登录的账号')
        if (patch.is_admin === false) throw new Error('不能降级当前登录的管理员账号')
      }
      const nextIsAdmin = patch.is_admin !== undefined ? patch.is_admin : target.is_admin
      const nextIsActive = patch.is_active !== undefined ? patch.is_active : target.is_active !== false
      if (target.is_admin && target.is_active !== false && (!nextIsAdmin || !nextIsActive)) {
        const activeAdmins = demoAccounts.filter((a) => a.is_admin && a.is_active !== false).length
        if (activeAdmins <= 1) throw new Error('系统至少需保留 1 个启用状态的管理员')
      }

      if (patch.remark !== undefined) target.remark = patch.remark.trim()
      if (patch.is_admin !== undefined) target.is_admin = patch.is_admin
      if (patch.is_active !== undefined) target.is_active = patch.is_active
      if (patch.clear_expires_at) target.expires_at = null
      else if (patch.expires_at !== undefined) target.expires_at = patch.expires_at
      if (patch.clear_max_active_mailboxes) target.max_active_mailboxes = null
      else if (patch.max_active_mailboxes !== undefined) target.max_active_mailboxes = patch.max_active_mailboxes
      if (patch.clear_max_pinned_mailboxes) target.max_pinned_mailboxes = null
      else if (patch.max_pinned_mailboxes !== undefined) target.max_pinned_mailboxes = patch.max_pinned_mailboxes
      if (patch.clear_rate_limit) target.rate_limit = null
      else if (patch.rate_limit !== undefined) target.rate_limit = patch.rate_limit
      if (patch.can_submit_domain !== undefined) target.can_submit_domain = patch.can_submit_domain
      if (patch.group_ids !== undefined) target.group_ids = [...patch.group_ids]
      if (patch.domain_ids !== undefined) target.domain_ids = [...patch.domain_ids]
      return enrichAccount(target)
    },

    async deleteAccount(id: string): Promise<void> {
      await delay(90)
      const { account: actor } = resolveSession()
      if (actor.id === id) throw new Error('不能删除当前登录的账号')
      const target = demoAccounts.find((a) => a.id === id)
      if (target?.is_admin && target.is_active !== false) {
        const activeAdmins = demoAccounts.filter((a) => a.is_admin && a.is_active !== false).length
        if (activeAdmins <= 1) throw new Error('系统至少需保留 1 个启用状态的管理员')
      }
      demoAccounts = demoAccounts.filter((a) => a.id !== id)
      demoApiKeys = demoApiKeys.filter((k) => k.account_id !== id)
      demoMailboxes = demoMailboxes.filter((m) => m.account_id !== id)
    },

    async listAccountMailboxes(accountId: string): Promise<Mailbox[]> {
      await delay(60)
      return demoMailboxes
        .filter((m) => m.account_id === accountId)
        .sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)))
        .map((m) => ({ ...m }))
    },

    async createMailboxForAccount(
      accountId: string,
      body: { address?: string; domain?: string; remark?: string; is_pinned?: boolean }
    ): Promise<Mailbox> {
      await delay(100)
      const activeDomains = demoDomains.filter((d) => d.is_active)
      if (!activeDomains.length) throw new Error('暂无可用激活域名')
      const dom = body.domain
        ? activeDomains.find((d) => d.domain === body.domain) || activeDomains[0]
        : activeDomains[0]
      const prefix = (body.address?.trim() || randomPrefix()).toLowerCase()
      const fullAddress = `${prefix}@${dom.domain}`
      if (demoMailboxes.some((m) => m.full_address === fullAddress)) {
        throw new Error('邮箱地址已存在')
      }
      const created: Mailbox = {
        id: `mb-${Date.now()}`,
        account_id: accountId,
        address: prefix,
        domain_id: dom.id,
        full_address: fullAddress,
        remark: (body.remark || '').trim(),
        is_pinned: Boolean(body.is_pinned),
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 30 * min).toISOString(),
      }
      demoMailboxes = [created, ...demoMailboxes]
      demoEmails[created.id] = []
      return { ...created }
    },

    async deleteMailboxForAccount(accountId: string, mailboxId: string): Promise<void> {
      await delay(70)
      demoMailboxes = demoMailboxes.filter((m) => !(m.id === mailboxId && m.account_id === accountId))
      delete demoEmails[mailboxId]
    },

    async listAccountKeys(accountId: string): Promise<APIKeyItem[]> {
      await delay(60)
      return demoApiKeys.filter((k) => k.account_id === accountId).map((k) => ({ ...k }))
    },

    async createAccountKey(accountId: string, body: CreateAPIKeyInput): Promise<APIKeyItem> {
      await delay(90)
      const target = demoAccounts.find((a) => a.id === accountId)
      if (!target) throw new Error('account not found')
      const allowed = body.allowed_domain_ids || []
      if (!target.is_admin && allowed.length > 0) {
        const acctSet = getEffectiveDomainIds(target)
        if (acctSet && allowed.some((id) => !acctSet.has(id))) {
          throw new Error('Key 限定的域名超出该账号的可用域名范围')
        }
      }
      const created: APIKeyItem = {
        id: `key-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        account_id: accountId,
        name: (body.name || '').trim() || 'API 密钥',
        key_value: `tm_key_${Math.random().toString(36).slice(2, 16)}${Math.random().toString(36).slice(2, 8)}`,
        scope: body.scope === 'read_only' ? 'read_only' : 'read_write',
        allowed_domain_ids: [...allowed],
        expires_at: body.expires_at ?? null,
        created_at: new Date().toISOString(),
      }
      demoApiKeys = [...demoApiKeys, created]
      return { ...created }
    },

    async deleteAccountKey(accountId: string, keyId: string): Promise<void> {
      await delay(70)
      demoApiKeys = demoApiKeys.filter((k) => !(k.id === keyId && k.account_id === accountId))
    },

    async listDomainGroups(): Promise<DomainGroup[]> {
      await delay(60)
      syncDomainGroupIds()
      return demoDomainGroups.map((g) => ({ ...g, domain_ids: [...g.domain_ids] }))
    },

    async createDomainGroup(body: { name: string; description?: string; domain_ids?: number[] }): Promise<DomainGroup> {
      await delay(90)
      const name = body.name.trim()
      if (demoDomainGroups.some((g) => g.name === name)) throw new Error('分组名称已存在')
      const created: DomainGroup = {
        id: nextGroupId++,
        name,
        description: (body.description || '').trim(),
        is_default: false,
        domain_ids: [...(body.domain_ids || [])],
        domain_count: (body.domain_ids || []).length,
        created_at: new Date().toISOString(),
      }
      demoDomainGroups = [...demoDomainGroups, created]
      syncDomainGroupIds()
      return { ...created }
    },

    async updateDomainGroup(id: number, body: { name?: string; description?: string; domain_ids?: number[] }): Promise<void> {
      await delay(80)
      const g = demoDomainGroups.find((item) => item.id === id)
      if (!g) throw new Error('分组不存在')
      if (body.name !== undefined && body.name.trim()) {
        if (demoDomainGroups.some((x) => x.id !== id && x.name === body.name!.trim())) {
          throw new Error('分组名称已存在')
        }
        g.name = body.name.trim()
      }
      if (body.description !== undefined) g.description = body.description.trim()
      if (body.domain_ids !== undefined) g.domain_ids = [...body.domain_ids]
      syncDomainGroupIds()
    },

    async deleteDomainGroup(id: number): Promise<void> {
      await delay(80)
      const g = demoDomainGroups.find((item) => item.id === id)
      if (!g) throw new Error('分组不存在')
      if (g.is_default) throw new Error('不能删除内置的默认「公共池」分组')
      demoDomainGroups = demoDomainGroups.filter((item) => item.id !== id)
      for (const a of demoAccounts) {
        a.group_ids = (a.group_ids || []).filter((gid) => gid !== id)
      }
      syncDomainGroupIds()
    },

    async setDomainGroups(domainId: number, groupIds: number[]): Promise<void> {
      await delay(70)
      for (const g of demoDomainGroups) {
        const has = g.domain_ids.includes(domainId)
        const want = groupIds.includes(g.id)
        if (want && !has) g.domain_ids = [...g.domain_ids, domainId]
        if (!want && has) g.domain_ids = g.domain_ids.filter((id) => id !== domainId)
      }
      syncDomainGroupIds()
    },

    async addDomain(body: { domain: string; hostname?: string }): Promise<AddDomainResponse> {
      await delay(120)
      const clean = body.domain.trim().toLowerCase()
      if (demoDomains.some((d) => d.domain === clean)) throw new Error('域名已存在')
      const created: Domain = {
        id: nextDomainId++,
        domain: clean,
        hostname: body.hostname?.trim() || `mail.${clean}`,
        is_active: true,
        status: 'active',
        owner_account_id: '',
        group_ids: [1],
        created_at: new Date().toISOString(),
        mx_checked_at: new Date().toISOString(),
      }
      demoDomains = [created, ...demoDomains]
      const def = demoDomainGroups.find((g) => g.is_default)
      if (def) def.domain_ids = [...def.domain_ids, created.id]
      syncDomainGroupIds()
      return {
        domain: created,
        dns_records: buildDns(clean, body.hostname?.trim() || '', demoSettings.smtp_server_ip || '203.0.113.42'),
        instructions: `请在域名 ${clean} 的 DNS 管理面板中添加以上记录。添加后约 5-30 分钟生效。`,
      }
    },

    async mxImport(body: { domain: string; hostname?: string; force?: boolean }) {
      await delay(140)
      if (!body.force) throw new Error('MX 检测未通过（演示环境模拟），可勾选强制导入直接添加')
      return this.addDomain(body)
    },

    async cfCreate(body: { domain: string; hostname: string; zone?: string }): Promise<CFCreateResponse> {
      await delay(180)
      const clean = body.domain.trim().toLowerCase()
      if (demoDomains.some((d) => d.domain === clean)) throw new Error('域名已存在')
      const parts = clean.split('.')
      const zone = body.zone?.trim() || parts.slice(-2).join('.')
      const created: Domain = {
        id: nextDomainId++,
        domain: clean,
        hostname: body.hostname.trim(),
        is_active: false,
        status: 'pending',
        owner_account_id: '',
        group_ids: [1],
        created_at: new Date().toISOString(),
        mx_checked_at: new Date().toISOString(),
      }
      demoDomains = [created, ...demoDomains]
      const def = demoDomainGroups.find((g) => g.is_default)
      if (def) def.domain_ids = [...def.domain_ids, created.id]
      syncDomainGroupIds()
      return {
        domain: created,
        zone,
        mx_target: body.hostname.trim(),
        message: `已在 Cloudflare Zone ${zone} 中为 ${clean} 创建 MX 记录（→ ${body.hostname.trim()}），域名已加入验证队列`,
      }
    },

    async toggleDomain(id: number, active: boolean): Promise<void> {
      await delay(80)
      const d = demoDomains.find((item) => item.id === id)
      if (d) {
        d.is_active = active
        d.status = active ? 'active' : 'disabled'
      }
    },

    async updateDomainHostname(id: number, hostname: string): Promise<void> {
      await delay(80)
      const d = demoDomains.find((item) => item.id === id)
      if (d) d.hostname = hostname
    },

    async deleteDomain(id: number): Promise<void> {
      await delay(80)
      demoDomains = demoDomains.filter((d) => d.id !== id)
      for (const g of demoDomainGroups) g.domain_ids = g.domain_ids.filter((did) => did !== id)
      syncDomainGroupIds()
    },

    async cfDelete(id: number): Promise<void> {
      await delay(120)
      await this.deleteDomain(id)
    },

    async batchToggle(ids: number[], active: boolean): Promise<{ updated: number; total: number }> {
      await delay(100)
      let updated = 0
      for (const id of ids) {
        const d = demoDomains.find((item) => item.id === id)
        if (d) {
          d.is_active = active
          d.status = active ? 'active' : 'disabled'
          updated++
        }
      }
      return { updated, total: ids.length }
    },

    async batchDelete(ids: number[]): Promise<{ deleted: number; total: number }> {
      await delay(100)
      const before = demoDomains.length
      demoDomains = demoDomains.filter((d) => !ids.includes(d.id))
      for (const g of demoDomainGroups) g.domain_ids = g.domain_ids.filter((did) => !ids.includes(did))
      syncDomainGroupIds()
      return { deleted: before - demoDomains.length, total: ids.length }
    },

    async batchCFDelete(ids: number[]) {
      await delay(120)
      const results = ids.map((id) => {
        const d = demoDomains.find((item) => item.id === id)
        return { id, domain: d?.domain || '', status: 'success' }
      })
      await this.batchDelete(ids)
      return { results, total: ids.length }
    },

    async getSettings(): Promise<AdminSettings> {
      await delay(60)
      return { ...demoSettings }
    },

    async saveSettings(patch: Record<string, string>): Promise<void> {
      await delay(90)
      Object.assign(demoSettings, patch)
    },

    async listRetainedMails(page = 1, size = 20): Promise<PaginatedList<RetainedMailSummary>> {
      await delay(70)
      const start = (page - 1) * size
      const slice = demoRetainedMails.slice(start, start + size)
      return { data: slice, total: demoRetainedMails.length, page, size }
    },

    async getRetainedMail(id: string): Promise<RetainedMailDetail> {
      await delay(60)
      const found = demoRetainedMails.find((m) => m.id === id)
      if (!found) throw new Error('retained mail not found')
      return { ...found }
    },

    async toggleRetainedMailStar(id: string, starred: boolean): Promise<RetainedMailDetail> {
      await delay(70)
      const { account, key } = resolveSession()
      assertWritable(key)
      const found = demoRetainedMails.find((m) => m.id === id)
      if (!found) throw new Error('retained mail not found')
      found.is_starred = starred
      if (starred) {
        const entry: DemoStarredEntry = {
          id: found.id,
          account_id: account.id,
          source_type: 'retained',
          mailbox_id: '',
          mailbox_address: found.recipient_address,
          mailbox_remark: '',
          mailbox_deleted: false,
          sender: found.sender,
          subject: found.subject,
          body_text: found.body_text,
          body_html: found.body_html,
          raw_message: found.raw_message,
          size_bytes: found.size_bytes,
          received_at: found.received_at,
          starred_at: new Date().toISOString(),
        }
        demoStarredEmails = [entry, ...demoStarredEmails.filter((s) => s.id !== found.id)]
      } else {
        demoStarredEmails = demoStarredEmails.filter((s) => !(s.id === id && s.source_type === 'retained'))
      }
      return { ...found }
    },

    async deleteRetainedMail(id: string): Promise<void> {
      await delay(80)
      demoRetainedMails = demoRetainedMails.filter((m) => m.id !== id)
    },
  },
}
