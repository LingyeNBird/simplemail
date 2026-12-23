export interface Account {
  id: string
  username: string
  api_key?: string
  is_admin: boolean
  is_active?: boolean
  created_at: string
  updated_at?: string
}

export interface Domain {
  id: number
  domain: string
  hostname: string
  is_active: boolean
  status: 'active' | 'pending' | 'disabled' | string
  created_at: string
  mx_checked_at?: string | null
}

export interface Stats {
  total_mailboxes: number
  active_mailboxes: number
  total_emails: number
  active_domains: number
  pending_domains: number
  total_accounts: number
}

export interface Mailbox {
  id: string
  account_id?: string
  address: string
  domain_id?: number
  full_address: string
  remark?: string
  is_pinned?: boolean
  created_at: string
  expires_at: string
}

export interface EmailSummary {
  id: string
  mailbox_id?: string
  sender: string
  subject: string
  body_text?: string
  size_bytes: number
  is_starred?: boolean
  received_at: string
}

export interface EmailDetail extends EmailSummary {
  body_text: string
  body_html: string
  raw_message?: string
}

export interface RetainedMailSummary {
  id: string
  recipient_address: string
  sender: string
  subject: string
  size_bytes: number
  received_at: string
}

export interface RetainedMailDetail extends RetainedMailSummary {
  body_text: string
  body_html: string
  raw_message?: string
}

export interface PaginatedList<T> {
  data: T[]
  total: number
  page: number
  size: number
}

export interface PublicSettings {
  registration_open: boolean
  site_title: string
  smtp_server_ip: string
  announcement: string
  privacy_block_remote_images: boolean
  privacy_strip_tracking_params: boolean
  privacy_strict_sandbox: boolean
}

export interface AdminSettings {
  registration_open?: string
  rate_limit_enabled?: string
  max_mailboxes_per_user?: string
  smtp_server_ip?: string
  site_title?: string
  announcement?: string
  default_domain?: string
  mailbox_ttl_minutes?: string
  cf_api_token?: string
  retained_domain_patterns?: string
  privacy_block_remote_images?: string
  privacy_strip_tracking_params?: string
  privacy_strict_sandbox?: string
  [key: string]: string | undefined
}

export interface DNSRecord {
  type: string
  host: string
  value: string
  priority?: number
}

export interface MXRegisterResponse {
  domain: Domain
  status: string
  server_ip?: string
  mx_status?: string
  message: string
  dns_required?: DNSRecord[]
}

export interface CFCreateResponse {
  domain: Domain
  cf_record?: {
    id: string
    type: string
    name: string
    content: string
  }
  zone: string
  mx_target: string
  message: string
}

export interface AddDomainResponse {
  domain: Domain
  dns_records: DNSRecord[]
  instructions: string
}
