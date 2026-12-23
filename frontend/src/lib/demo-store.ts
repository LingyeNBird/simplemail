import type {
  Account,
  AddDomainResponse,
  AdminSettings,
  CFCreateResponse,
  DNSRecord,
  Domain,
  EmailDetail,
  EmailSummary,
  Mailbox,
  MXRegisterResponse,
  PaginatedList,
  PublicSettings,
  RetainedMailDetail,
  RetainedMailSummary,
  Stats,
} from '@/types/api'

const now = Date.now()
const min = 60 * 1000
const hr = 60 * min

let nextDomainId = 6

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

let demoAccounts: Account[] = [
  {
    id: 'acc-admin-001',
    username: 'admin',
    api_key: 'tm_demo_admin_9f8e7d6c5b4a3210',
    is_admin: true,
    is_active: true,
    created_at: new Date(now - 14 * 24 * hr).toISOString(),
  },
  {
    id: 'acc-user-002',
    username: 'alex_chen',
    api_key: 'tm_demo_user_1a2b3c4d5e6f7890',
    is_admin: false,
    is_active: true,
    created_at: new Date(now - 5 * 24 * hr).toISOString(),
  },
  {
    id: 'acc-user-003',
    username: 'ci_runner',
    api_key: 'tm_demo_ci_5544332211aabbcc',
    is_admin: false,
    is_active: true,
    created_at: new Date(now - 2 * 24 * hr).toISOString(),
  },
]

let demoDomains: Domain[] = [
  {
    id: 1,
    domain: 'mail.nightfly.dev',
    hostname: 'mx1.nightfly.dev',
    is_active: true,
    status: 'active',
    created_at: new Date(now - 20 * 24 * hr).toISOString(),
    mx_checked_at: new Date(now - 12 * min).toISOString(),
  },
  {
    id: 2,
    domain: 'inbox.quickdrop.io',
    hostname: 'mx1.nightfly.dev',
    is_active: true,
    status: 'active',
    created_at: new Date(now - 12 * 24 * hr).toISOString(),
    mx_checked_at: new Date(now - 18 * min).toISOString(),
  },
  {
    id: 3,
    domain: 'temp.cloudbox.app',
    hostname: 'mx2.cloudbox.app',
    is_active: true,
    status: 'active',
    created_at: new Date(now - 7 * 24 * hr).toISOString(),
    mx_checked_at: new Date(now - 25 * min).toISOString(),
  },
  {
    id: 4,
    domain: 'verify.edgepost.cc',
    hostname: 'mx1.nightfly.dev',
    is_active: false,
    status: 'pending',
    created_at: new Date(now - 6 * min).toISOString(),
    mx_checked_at: new Date(now - 22 * 1000).toISOString(),
  },
  {
    id: 5,
    domain: 'legacy.oldmail.org',
    hostname: 'mail.oldmail.org',
    is_active: false,
    status: 'disabled',
    created_at: new Date(now - 45 * 24 * hr).toISOString(),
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
      body_html: `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;color:#18181b;margin:0"><div style="max-width:540px;margin:0 auto"><h2>Welcome to Cloudflare Developers</h2><p style="line-height:1.65;color:#3f3f46;font-size:14px">Your developer account is ready. Create API tokens with <code>Zone:DNS:Edit</code> scope to automate subdomain MX provisioning directly from TempMail.</p><a href="https://dash.cloudflare.com" target="_blank" style="display:inline-block;margin-top:12px;background:#18181b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:500">Open Cloudflare Dashboard</a></div></body></html>`,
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
    received_at: new Date(now - 2 * hr).toISOString(),
  },
]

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

const delay = (ms = 140) => new Promise((r) => setTimeout(r, ms))

export const demoBackend = {
  async getPublicSettings(): Promise<PublicSettings> {
    await delay(60)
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
    const created: Account = {
      id: `acc-${Date.now()}`,
      username,
      api_key: `tm_demo_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 8)}`,
      is_admin: false,
      is_active: true,
      created_at: new Date().toISOString(),
    }
    demoAccounts = [created, ...demoAccounts]
    return {
      id: created.id,
      username: created.username,
      api_key: created.api_key!,
      message: '注册成功，请妥善保存您的 API Key',
    }
  },

  async me(apiKey: string): Promise<Account> {
    await delay(80)
    const found = demoAccounts.find((a) => a.api_key === apiKey)
    if (!found) throw new Error('无效的演示 API Key')
    return { ...found }
  },

  async stats(): Promise<Stats> {
    await delay(80)
    const activeMailboxes = demoMailboxes.filter((m) => new Date(m.expires_at).getTime() > Date.now()).length
    const totalEmails = Object.values(demoEmails).reduce((sum, arr) => sum + arr.length, 0) + 1248
    return {
      total_mailboxes: demoMailboxes.length + 186,
      active_mailboxes: activeMailboxes,
      total_emails: totalEmails,
      active_domains: demoDomains.filter((d) => d.is_active).length,
      pending_domains: demoDomains.filter((d) => d.status === 'pending').length,
      total_accounts: demoAccounts.length,
    }
  },

  async listDomains(): Promise<Domain[]> {
    await delay(90)
    return [...demoDomains]
  },

  async getDomainStatus(id: number): Promise<Domain> {
    await delay(70)
    const found = demoDomains.find((d) => d.id === id)
    if (!found) throw new Error('domain not found')
    found.mx_checked_at = new Date().toISOString()
    return { ...found }
  },

  async submitDomain(body: { domain: string; hostname?: string }): Promise<MXRegisterResponse> {
    await delay(220)
    const clean = body.domain.trim().toLowerCase()
    const existing = demoDomains.find((d) => d.domain === clean)
    if (existing) {
      return {
        domain: existing,
        status: existing.status,
        message: '域名已存在于域名池',
      }
    }
    const created: Domain = {
      id: nextDomainId++,
      domain: clean,
      hostname: body.hostname?.trim() || `mail.${clean}`,
      is_active: false,
      status: 'pending',
      created_at: new Date().toISOString(),
      mx_checked_at: new Date().toISOString(),
    }
    demoDomains = [created, ...demoDomains]
    return {
      domain: created,
      status: 'pending',
      server_ip: demoSettings.smtp_server_ip,
      mx_status: 'waiting for DNS propagation',
      message: `域名 ${clean} 已进入待验证队列，后台每 30 秒自动检测 MX 记录`,
      dns_required: buildDns(clean, body.hostname?.trim() || '', demoSettings.smtp_server_ip || '203.0.113.42'),
    }
  },

  async listMailboxes(): Promise<Mailbox[]> {
    await delay(90)
    return [...demoMailboxes].sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)))
  },

  async createMailbox(body?: { address?: string; domain?: string; remark?: string }): Promise<Mailbox> {
    await delay(140)
    const activeDomains = demoDomains.filter((d) => d.is_active)
    if (!activeDomains.length) throw new Error('暂无可用激活域名')
    const domainObj = body?.domain
      ? activeDomains.find((d) => d.domain === body.domain) || activeDomains[0]
      : activeDomains[Math.floor(Math.random() * activeDomains.length)]
    const prefix = (body?.address?.trim() || randomPrefix()).toLowerCase()
    const fullAddress = `${prefix}@${domainObj.domain}`
    if (demoMailboxes.some((m) => m.full_address === fullAddress)) {
      throw new Error('该邮箱地址已被占用，请更换前缀')
    }
    const ttl = Number(demoSettings.mailbox_ttl_minutes || 30) || 30
    const created: Mailbox = {
      id: `mb-${Date.now()}`,
      address: prefix,
      domain_id: domainObj.id,
      full_address: fullAddress,
      remark: (body?.remark || '').trim(),
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + ttl * min).toISOString(),
    }
    demoMailboxes = [created, ...demoMailboxes]
    demoEmails[created.id] = []
    return created
  },

  async deleteMailbox(id: string): Promise<void> {
    await delay(100)
    demoMailboxes = demoMailboxes.filter((m) => m.id !== id)
    delete demoEmails[id]
  },

  async renewMailbox(id: string, minutes: number): Promise<Mailbox> {
    await delay(120)
    const mb = demoMailboxes.find((m) => m.id === id)
    if (!mb) throw new Error('mailbox not found')
    mb.expires_at = new Date(Date.now() + minutes * min).toISOString()
    return { ...mb }
  },

  async updateMailboxRemark(id: string, remark: string): Promise<Mailbox> {
    await delay(90)
    const mb = demoMailboxes.find((m) => m.id === id)
    if (!mb) throw new Error('mailbox not found')
    mb.remark = remark.trim()
    return { ...mb }
  },

  async pinMailbox(id: string, pinned: boolean): Promise<Mailbox> {
    await delay(90)
    const mb = demoMailboxes.find((m) => m.id === id)
    if (!mb) throw new Error('mailbox not found')
    mb.is_pinned = pinned
    if (!pinned) {
      const ttl = Number(demoSettings.mailbox_ttl_minutes || 30) || 30
      mb.expires_at = new Date(Date.now() + ttl * min).toISOString()
    }
    return { ...mb }
  },

  async listEmails(mailboxId: string): Promise<EmailSummary[]> {
    await delay(80)
    return [...(demoEmails[mailboxId] || [])]
  },

  async getEmail(mailboxId: string, emailId: string): Promise<EmailDetail> {
    await delay(70)
    const found = (demoEmails[mailboxId] || []).find((e) => e.id === emailId)
    if (!found) throw new Error('email not found')
    return { ...found }
  },

  async deleteEmail(mailboxId: string, emailId: string): Promise<void> {
    await delay(80)
    demoEmails[mailboxId] = (demoEmails[mailboxId] || []).filter((e) => e.id !== emailId)
  },

  async toggleEmailStar(mailboxId: string, emailId: string, starred: boolean): Promise<EmailDetail> {
    await delay(80)
    const found = (demoEmails[mailboxId] || []).find((e) => e.id === emailId)
    if (!found) throw new Error('email not found')
    found.is_starred = starred
    return { ...found }
  },

  /** Demo-only helper to simulate receiving a fresh verification email */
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
      await delay(90)
      return [...demoAccounts]
    },
    async createAccount(username: string): Promise<{ id: string; username: string; api_key: string }> {
      await delay(140)
      if (demoAccounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
        throw new Error('用户名已存在')
      }
      const created: Account = {
        id: `acc-${Date.now()}`,
        username,
        api_key: `tm_demo_${Math.random().toString(36).slice(2, 16)}`,
        is_admin: false,
        is_active: true,
        created_at: new Date().toISOString(),
      }
      demoAccounts = [created, ...demoAccounts]
      return { id: created.id, username: created.username, api_key: created.api_key! }
    },
    async deleteAccount(id: string): Promise<void> {
      await delay(100)
      demoAccounts = demoAccounts.filter((a) => a.id !== id)
    },
    async addDomain(body: { domain: string; hostname?: string }): Promise<AddDomainResponse> {
      await delay(150)
      const clean = body.domain.trim().toLowerCase()
      if (demoDomains.some((d) => d.domain === clean)) throw new Error('域名已存在')
      const created: Domain = {
        id: nextDomainId++,
        domain: clean,
        hostname: body.hostname?.trim() || `mail.${clean}`,
        is_active: true,
        status: 'active',
        created_at: new Date().toISOString(),
        mx_checked_at: new Date().toISOString(),
      }
      demoDomains = [created, ...demoDomains]
      return {
        domain: created,
        dns_records: buildDns(clean, body.hostname?.trim() || '', demoSettings.smtp_server_ip || '203.0.113.42'),
        instructions: `请在域名 ${clean} 的 DNS 管理面板中添加以上记录。添加后约 5-30 分钟生效。`,
      }
    },
    async mxImport(body: { domain: string; hostname?: string; force?: boolean }) {
      await delay(200)
      if (!body.force) {
        throw new Error('MX 检测未通过（演示环境模拟），可勾选强制导入直接添加')
      }
      return this.addDomain(body)
    },
    async cfCreate(body: { domain: string; hostname: string; zone?: string }): Promise<CFCreateResponse> {
      await delay(240)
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
        created_at: new Date().toISOString(),
        mx_checked_at: new Date().toISOString(),
      }
      demoDomains = [created, ...demoDomains]
      return {
        domain: created,
        zone,
        mx_target: body.hostname.trim(),
        message: `已在 Cloudflare Zone ${zone} 中为 ${clean} 创建 MX 记录（→ ${body.hostname.trim()}），域名已加入验证队列`,
      }
    },
    async toggleDomain(id: number, active: boolean): Promise<void> {
      await delay(100)
      const d = demoDomains.find((item) => item.id === id)
      if (d) {
        d.is_active = active
        d.status = active ? 'active' : 'disabled'
      }
    },
    async updateDomainHostname(id: number, hostname: string): Promise<void> {
      await delay(100)
      const d = demoDomains.find((item) => item.id === id)
      if (d) d.hostname = hostname
    },
    async deleteDomain(id: number): Promise<void> {
      await delay(100)
      demoDomains = demoDomains.filter((d) => d.id !== id)
    },
    async cfDelete(id: number): Promise<void> {
      await delay(160)
      demoDomains = demoDomains.filter((d) => d.id !== id)
    },
    async batchToggle(ids: number[], active: boolean): Promise<{ updated: number; total: number }> {
      await delay(140)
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
      await delay(140)
      const before = demoDomains.length
      demoDomains = demoDomains.filter((d) => !ids.includes(d.id))
      return { deleted: before - demoDomains.length, total: ids.length }
    },
    async batchCFDelete(ids: number[]) {
      await delay(180)
      const results = ids.map((id) => {
        const d = demoDomains.find((item) => item.id === id)
        return { id, domain: d?.domain || '', status: 'success' }
      })
      demoDomains = demoDomains.filter((d) => !ids.includes(d.id))
      return { results, total: ids.length }
    },
    async getSettings(): Promise<AdminSettings> {
      await delay(80)
      return { ...demoSettings }
    },
    async saveSettings(patch: Record<string, string>): Promise<void> {
      await delay(120)
      Object.assign(demoSettings, patch)
    },
    async listRetainedMails(page = 1, size = 20): Promise<PaginatedList<RetainedMailSummary>> {
      await delay(90)
      const start = (page - 1) * size
      const slice = demoRetainedMails.slice(start, start + size)
      return { data: slice, total: demoRetainedMails.length, page, size }
    },
    async getRetainedMail(id: string): Promise<RetainedMailDetail> {
      await delay(70)
      const found = demoRetainedMails.find((m) => m.id === id)
      if (!found) throw new Error('retained mail not found')
      return { ...found }
    },
    async deleteRetainedMail(id: string): Promise<void> {
      await delay(100)
      demoRetainedMails = demoRetainedMails.filter((m) => m.id !== id)
    },
  },
}
