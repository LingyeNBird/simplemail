import { demoBackend } from '@/lib/demo-store'
import type {
  Account,
  AddDomainResponse,
  AdminSettings,
  CFCreateResponse,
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

const API_KEY_STORAGE = 'tm_apikey'
const DEMO_MODE_STORAGE = 'tm_demo_mode'

export function isDemoMode(): boolean {
  try {
    return localStorage.getItem(DEMO_MODE_STORAGE) === 'true'
  } catch {
    return false
  }
}

export function setDemoMode(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(DEMO_MODE_STORAGE, 'true')
    else localStorage.removeItem(DEMO_MODE_STORAGE)
  } catch {}
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || ''
  } catch {
    return ''
  }
}

async function apiFetch<T>(path: string, opts: RequestInit = {}, overrideKey?: string): Promise<T> {
  const apiKey = overrideKey ?? getStoredApiKey()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((opts.headers as Record<string, string>) || {}),
  }
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`
  }

  const res = await fetch(path, { ...opts, headers })
  const text = await res.text()
  let data: Record<string, unknown> = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = {}
  }

  if (!res.ok) {
    const msg =
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `HTTP ${res.status}`
    throw new Error(msg)
  }
  return data as T
}

export async function checkBackendAvailable(): Promise<boolean> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 1800)
    const res = await fetch('/health', { signal: controller.signal })
    clearTimeout(timer)
    return res.ok
  } catch {
    return false
  }
}

export const api = {
  async publicSettings(): Promise<PublicSettings> {
    if (isDemoMode()) return demoBackend.getPublicSettings()
    const res = await fetch('/public/settings')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const d = await res.json()
    return {
      registration_open: d.registration_open === true || d.registration_open === 'true',
      site_title: d.site_title || 'Simple Mail',
      smtp_server_ip: d.smtp_server_ip || '',
      announcement: d.announcement || '',
      privacy_block_remote_images:
        d.privacy_block_remote_images === undefined
          ? true
          : d.privacy_block_remote_images === true || d.privacy_block_remote_images === 'true',
      privacy_strip_tracking_params:
        d.privacy_strip_tracking_params === undefined
          ? true
          : d.privacy_strip_tracking_params === true || d.privacy_strip_tracking_params === 'true',
      privacy_strict_sandbox:
        d.privacy_strict_sandbox === undefined
          ? true
          : d.privacy_strict_sandbox === true || d.privacy_strict_sandbox === 'true',
    }
  },

  async register(body: { username: string }): Promise<{ id: string; username: string; api_key: string; message?: string }> {
    if (isDemoMode()) return demoBackend.register(body.username)
    return apiFetch('/public/register', { method: 'POST', body: JSON.stringify(body) }, '')
  },

  async me(overrideKey?: string): Promise<Account> {
    if (isDemoMode()) return demoBackend.me(overrideKey ?? getStoredApiKey())
    return apiFetch<Account>('/api/me', {}, overrideKey)
  },

  async stats(): Promise<Stats> {
    if (isDemoMode()) return demoBackend.stats()
    return apiFetch<Stats>('/api/stats')
  },

  async listDomains(): Promise<Domain[]> {
    if (isDemoMode()) return demoBackend.listDomains()
    const d = await apiFetch<Domain[] | { domains: Domain[] }>('/api/domains')
    return Array.isArray(d) ? d : d.domains || []
  },

  async getDomainStatus(id: number): Promise<Domain> {
    if (isDemoMode()) return demoBackend.getDomainStatus(id)
    return apiFetch<Domain>(`/api/domains/${id}/status`)
  },

  async submitDomain(body: { domain: string; hostname?: string }): Promise<MXRegisterResponse> {
    if (isDemoMode()) return demoBackend.submitDomain(body)
    return apiFetch<MXRegisterResponse>('/api/domains/submit', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },

  async listMailboxes(page = 1, size = 100): Promise<Mailbox[]> {
    if (isDemoMode()) return demoBackend.listMailboxes()
    const d = await apiFetch<Mailbox[] | PaginatedList<Mailbox>>(`/api/mailboxes?page=${page}&size=${size}`)
    return Array.isArray(d) ? d : d.data || []
  },

  async createMailbox(body?: { address?: string; domain?: string; remark?: string }): Promise<Mailbox> {
    if (isDemoMode()) return demoBackend.createMailbox(body)
    const d = await apiFetch<{ mailbox?: Mailbox } & Mailbox>('/api/mailboxes', {
      method: 'POST',
      body: JSON.stringify(body || {}),
    })
    return d.mailbox || d
  },

  async deleteMailbox(id: string): Promise<void> {
    if (isDemoMode()) return demoBackend.deleteMailbox(id)
    await apiFetch(`/api/mailboxes/${id}`, { method: 'DELETE' })
  },

  async renewMailbox(id: string, minutes: number): Promise<Mailbox> {
    if (isDemoMode()) return demoBackend.renewMailbox(id, minutes)
    const d = await apiFetch<{ mailbox?: Mailbox } & Mailbox>(`/api/mailboxes/${id}/renew`, {
      method: 'PUT',
      body: JSON.stringify({ minutes }),
    })
    return d.mailbox || d
  },

  async updateMailboxRemark(id: string, remark: string): Promise<Mailbox> {
    if (isDemoMode()) return demoBackend.updateMailboxRemark(id, remark)
    const d = await apiFetch<{ mailbox?: Mailbox } & Mailbox>(`/api/mailboxes/${id}/remark`, {
      method: 'PUT',
      body: JSON.stringify({ remark }),
    })
    return d.mailbox || d
  },

  async pinMailbox(id: string, pinned: boolean): Promise<Mailbox> {
    if (isDemoMode()) return demoBackend.pinMailbox(id, pinned)
    const d = await apiFetch<{ mailbox?: Mailbox } & Mailbox>(`/api/mailboxes/${id}/pin`, {
      method: 'PUT',
      body: JSON.stringify({ pinned }),
    })
    return d.mailbox || d
  },

  async listEmails(mailboxId: string, page = 1, size = 50): Promise<EmailSummary[]> {
    if (isDemoMode()) return demoBackend.listEmails(mailboxId)
    const d = await apiFetch<EmailSummary[] | PaginatedList<EmailSummary>>(
      `/api/mailboxes/${mailboxId}/emails?page=${page}&size=${size}`
    )
    return Array.isArray(d) ? d : d.data || []
  },

  async getEmail(mailboxId: string, emailId: string): Promise<EmailDetail> {
    if (isDemoMode()) return demoBackend.getEmail(mailboxId, emailId)
    const d = await apiFetch<{ email?: EmailDetail } & EmailDetail>(
      `/api/mailboxes/${mailboxId}/emails/${emailId}`
    )
    return d.email || d
  },

  async deleteEmail(mailboxId: string, emailId: string): Promise<void> {
    if (isDemoMode()) return demoBackend.deleteEmail(mailboxId, emailId)
    await apiFetch(`/api/mailboxes/${mailboxId}/emails/${emailId}`, { method: 'DELETE' })
  },

  async toggleEmailStar(mailboxId: string, emailId: string, starred: boolean): Promise<EmailDetail> {
    if (isDemoMode()) return demoBackend.toggleEmailStar(mailboxId, emailId, starred)
    const d = await apiFetch<{ email?: EmailDetail } & EmailDetail>(
      `/api/mailboxes/${mailboxId}/emails/${emailId}/star`,
      {
        method: 'PUT',
        body: JSON.stringify({ starred }),
      }
    )
    return d.email || d
  },

  admin: {
    async listAccounts(page = 1, size = 100): Promise<Account[]> {
      if (isDemoMode()) return demoBackend.admin.listAccounts()
      const d = await apiFetch<Account[] | PaginatedList<Account>>(
        `/api/admin/accounts?page=${page}&size=${size}`
      )
      return Array.isArray(d) ? d : d.data || []
    },

    async createAccount(body: { username: string }): Promise<{ id: string; username: string; api_key: string }> {
      if (isDemoMode()) return demoBackend.admin.createAccount(body.username)
      return apiFetch('/api/admin/accounts', { method: 'POST', body: JSON.stringify(body) })
    },

    async deleteAccount(id: string): Promise<void> {
      if (isDemoMode()) return demoBackend.admin.deleteAccount(id)
      await apiFetch(`/api/admin/accounts/${id}`, { method: 'DELETE' })
    },

    async addDomain(body: { domain: string; hostname?: string }): Promise<AddDomainResponse> {
      if (isDemoMode()) return demoBackend.admin.addDomain(body)
      return apiFetch('/api/admin/domains', { method: 'POST', body: JSON.stringify(body) })
    },

    async mxImport(body: { domain: string; hostname?: string; force?: boolean }) {
      if (isDemoMode()) return demoBackend.admin.mxImport(body)
      return apiFetch('/api/admin/domains/mx-import', { method: 'POST', body: JSON.stringify(body) })
    },

    async cfCreate(body: { domain: string; hostname: string; zone?: string }): Promise<CFCreateResponse> {
      if (isDemoMode()) return demoBackend.admin.cfCreate(body)
      return apiFetch('/api/admin/domains/cf-create', { method: 'POST', body: JSON.stringify(body) })
    },

    async toggleDomain(id: number, active: boolean): Promise<void> {
      if (isDemoMode()) return demoBackend.admin.toggleDomain(id, active)
      await apiFetch(`/api/admin/domains/${id}/toggle`, {
        method: 'PUT',
        body: JSON.stringify({ active }),
      })
    },

    async updateDomainHostname(id: number, hostname: string): Promise<void> {
      if (isDemoMode()) return demoBackend.admin.updateDomainHostname(id, hostname)
      await apiFetch(`/api/admin/domains/${id}/hostname`, {
        method: 'PUT',
        body: JSON.stringify({ hostname }),
      })
    },

    async deleteDomain(id: number): Promise<void> {
      if (isDemoMode()) return demoBackend.admin.deleteDomain(id)
      await apiFetch(`/api/admin/domains/${id}`, { method: 'DELETE' })
    },

    async cfDelete(id: number): Promise<void> {
      if (isDemoMode()) return demoBackend.admin.cfDelete(id)
      await apiFetch(`/api/admin/domains/${id}/cf`, { method: 'DELETE' })
    },

    async batchToggle(ids: number[], active: boolean): Promise<{ updated: number; total: number }> {
      if (isDemoMode()) return demoBackend.admin.batchToggle(ids, active)
      return apiFetch('/api/admin/domains/batch/toggle', {
        method: 'PUT',
        body: JSON.stringify({ ids, active }),
      })
    },

    async batchDelete(ids: number[]): Promise<{ deleted: number; total: number }> {
      if (isDemoMode()) return demoBackend.admin.batchDelete(ids)
      return apiFetch('/api/admin/domains/batch/delete', {
        method: 'PUT',
        body: JSON.stringify({ ids }),
      })
    },

    async batchCFDelete(ids: number[]): Promise<{ results: Array<{ id: number; domain: string; status: string; error?: string }>; total: number }> {
      if (isDemoMode()) return demoBackend.admin.batchCFDelete(ids)
      return apiFetch('/api/admin/domains/batch/cf-delete', {
        method: 'PUT',
        body: JSON.stringify({ ids }),
      })
    },

    async getSettings(): Promise<AdminSettings> {
      if (isDemoMode()) return demoBackend.admin.getSettings()
      return apiFetch<AdminSettings>('/api/admin/settings')
    },

    async saveSettings(patch: Record<string, string>): Promise<void> {
      if (isDemoMode()) return demoBackend.admin.saveSettings(patch)
      await apiFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(patch) })
    },

    async listRetainedMails(page = 1, size = 20): Promise<PaginatedList<RetainedMailSummary>> {
      if (isDemoMode()) return demoBackend.admin.listRetainedMails(page, size)
      const d = await apiFetch<PaginatedList<RetainedMailSummary> | RetainedMailSummary[]>(
        `/api/admin/retained-mails?page=${page}&size=${size}`
      )
      if (Array.isArray(d)) {
        return { data: d, total: d.length, page, size }
      }
      return {
        data: d.data || [],
        total: d.total || 0,
        page: d.page || page,
        size: d.size || size,
      }
    },

    async getRetainedMail(id: string): Promise<RetainedMailDetail> {
      if (isDemoMode()) return demoBackend.admin.getRetainedMail(id)
      const d = await apiFetch<{ retained_mail?: RetainedMailDetail } & RetainedMailDetail>(
        `/api/admin/retained-mails/${id}`
      )
      return d.retained_mail || d
    },

    async deleteRetainedMail(id: string): Promise<void> {
      if (isDemoMode()) return demoBackend.admin.deleteRetainedMail(id)
      await apiFetch(`/api/admin/retained-mails/${id}`, { method: 'DELETE' })
    },
  },
}
