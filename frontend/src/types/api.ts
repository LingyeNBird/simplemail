export interface CurrentKeyMeta {
  id: string
  name: string
  scope: 'read_write' | 'read_only'
  allowed_domain_ids: number[]
  expires_at?: string | null
}

export interface Account {
  id: string
  username: string
  api_key?: string
  remark?: string
  is_admin: boolean
  is_active?: boolean
  expires_at?: string | null
  max_active_mailboxes?: number | null
  max_pinned_mailboxes?: number | null
  rate_limit?: number | null
  can_submit_domain?: boolean
  group_ids?: number[]
  domain_ids?: number[]
  active_mailboxes_count?: number
  pinned_mailboxes_count?: number
  keys_count?: number
  current_key?: CurrentKeyMeta
  created_at: string
  updated_at?: string
}

export interface APIKeyItem {
  id: string
  account_id: string
  name: string
  key_value: string
  scope: 'read_write' | 'read_only'
  allowed_domain_ids: number[]
  expires_at?: string | null
  created_at: string
}

export interface DomainGroup {
  id: number
  name: string
  description: string
  is_default: boolean
  domain_ids: number[]
  domain_count: number
  created_at: string
}

export interface Domain {
  id: number
  domain: string
  hostname: string
  is_active: boolean
  status: 'active' | 'pending' | 'disabled' | string
  owner_account_id?: string
  group_ids?: number[]
  created_at: string
  mx_checked_at?: string | null
}

export interface CreateAccountInput {
  username: string
  remark?: string
  is_admin?: boolean
  expires_at?: string | null
  max_active_mailboxes?: number | null
  max_pinned_mailboxes?: number | null
  rate_limit?: number | null
  can_submit_domain?: boolean
  group_ids?: number[]
  domain_ids?: number[]
}

export interface UpdateAccountInput {
  remark?: string
  is_admin?: boolean
  is_active?: boolean
  clear_expires_at?: boolean
  expires_at?: string | null
  clear_max_active_mailboxes?: boolean
  max_active_mailboxes?: number | null
  clear_max_pinned_mailboxes?: boolean
  max_pinned_mailboxes?: number | null
  clear_rate_limit?: boolean
  rate_limit?: number | null
  can_submit_domain?: boolean
  group_ids?: number[]
  domain_ids?: number[]
}

export interface CreateAPIKeyInput {
  name?: string
  scope?: 'read_write' | 'read_only'
  allowed_domain_ids?: number[]
  expires_at?: string | null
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
  is_starred?: boolean
  received_at: string
}

export interface RetainedMailDetail extends RetainedMailSummary {
  body_text: string
  body_html: string
  raw_message?: string
}

export interface StarredEmailSummary {
  id: string
  source_type: 'mailbox' | 'retained'
  mailbox_id?: string
  mailbox_address: string
  mailbox_remark?: string
  mailbox_deleted: boolean
  sender: string
  subject: string
  size_bytes: number
  received_at: string
  starred_at: string
}

export interface StarredEmailDetail extends StarredEmailSummary {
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
