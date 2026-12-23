import { dataCache } from '@/lib/cache'
import { demoBackend } from '@/lib/demo-store'
import type {
  Account,
  AddDomainResponse,
  AdminSettings,
  APIKeyItem,
  CFCreateResponse,
  CreateAccountInput,
  CreateAPIKeyInput,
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

const API_KEY_STORAGE = 'tm_apikey'
const DEMO_MODE_STORAGE = 'tm_demo_mode'

export interface QueryOptions {
  force?: boolean
}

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
  async publicSettings(opts?: QueryOptions): Promise<PublicSettings> {
    return dataCache.getOrFetch(
      'publicSettings',
      async () => {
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
      { ttlMs: 120_000, tags: ['settings'], force: opts?.force }
    )
  },

  async register(body: { username: string }): Promise<{ id: string; username: string; api_key: string; message?: string }> {
    if (isDemoMode()) return demoBackend.register(body.username)
    return apiFetch('/public/register', { method: 'POST', body: JSON.stringify(body) }, '')
  },

  async me(overrideKey?: string): Promise<Account> {
    if (isDemoMode()) return demoBackend.me(overrideKey ?? getStoredApiKey())
    return apiFetch<Account>('/api/me', {}, overrideKey)
  },

  async listKeys(opts?: QueryOptions): Promise<APIKeyItem[]> {
    return dataCache.getOrFetch(
      'myKeys',
      async () => {
        if (isDemoMode()) return demoBackend.listKeys()
        const d = await apiFetch<{ data: APIKeyItem[] } | APIKeyItem[]>('/api/keys')
        return Array.isArray(d) ? d : d.data || []
      },
      { ttlMs: 45_000, tags: ['keys'], force: opts?.force }
    )
  },

  async createKey(body: CreateAPIKeyInput): Promise<APIKeyItem> {
    const res = isDemoMode()
      ? await demoBackend.createKey(body)
      : await apiFetch<{ key: APIKeyItem }>('/api/keys', {
          method: 'POST',
          body: JSON.stringify(body),
        }).then((d) => d.key)
    dataCache.invalidate(['keys', 'accounts'])
    return res
  },

  async deleteKey(keyId: string): Promise<void> {
    if (isDemoMode()) await demoBackend.deleteKey(keyId)
    else await apiFetch(`/api/keys/${keyId}`, { method: 'DELETE' })
    dataCache.invalidate(['keys', 'accounts'])
  },

  async stats(opts?: QueryOptions): Promise<Stats> {
    return dataCache.getOrFetch(
      'stats',
      async () => {
        if (isDemoMode()) return demoBackend.stats()
        return apiFetch<Stats>('/api/stats')
      },
      { ttlMs: 30_000, tags: ['stats'], force: opts?.force }
    )
  },

  async listDomains(opts?: QueryOptions): Promise<Domain[]> {
    return dataCache.getOrFetch(
      'domains',
      async () => {
        if (isDemoMode()) return demoBackend.listDomains()
        const d = await apiFetch<Domain[] | { domains: Domain[] }>('/api/domains')
        return Array.isArray(d) ? d : d.domains || []
      },
      { ttlMs: 60_000, tags: ['domains'], force: opts?.force }
    )
  },

  async getDomainStatus(id: number): Promise<Domain> {
    if (isDemoMode()) return demoBackend.getDomainStatus(id)
    return apiFetch<Domain>(`/api/domains/${id}/status`)
  },

  async submitDomain(body: { domain: string; hostname?: string }): Promise<MXRegisterResponse> {
    const res = isDemoMode()
      ? await demoBackend.submitDomain(body)
      : await apiFetch<MXRegisterResponse>('/api/domains/submit', {
          method: 'POST',
          body: JSON.stringify(body),
        })
    dataCache.invalidate(['domains', 'stats'])
    return res
  },

  async listMailboxes(page = 1, size = 100, opts?: QueryOptions): Promise<Mailbox[]> {
    return dataCache.getOrFetch(
      `mailboxes:${page}:${size}`,
      async () => {
        if (isDemoMode()) return demoBackend.listMailboxes()
        const d = await apiFetch<Mailbox[] | PaginatedList<Mailbox>>(`/api/mailboxes?page=${page}&size=${size}`)
        return Array.isArray(d) ? d : d.data || []
      },
      { ttlMs: 45_000, tags: ['mailboxes'], force: opts?.force }
    )
  },

  async createMailbox(body?: { address?: string; domain?: string; remark?: string }): Promise<Mailbox> {
    const res = isDemoMode()
      ? await demoBackend.createMailbox(body)
      : await apiFetch<{ mailbox?: Mailbox } & Mailbox>('/api/mailboxes', {
          method: 'POST',
          body: JSON.stringify(body || {}),
        }).then((d) => d.mailbox || d)
    dataCache.invalidate(['mailboxes', 'stats'])
    return res
  },

  async deleteMailbox(id: string): Promise<void> {
    if (isDemoMode()) await demoBackend.deleteMailbox(id)
    else await apiFetch(`/api/mailboxes/${id}`, { method: 'DELETE' })
    dataCache.invalidateKeyPrefix(`emails:${id}`)
    dataCache.invalidateKeyPrefix(`email:${id}:`)
    dataCache.invalidate(['mailboxes', 'stats', 'starred'])
  },

  async renewMailbox(id: string, minutes: number): Promise<Mailbox> {
    const res = isDemoMode()
      ? await demoBackend.renewMailbox(id, minutes)
      : await apiFetch<{ mailbox?: Mailbox } & Mailbox>(`/api/mailboxes/${id}/renew`, {
          method: 'PUT',
          body: JSON.stringify({ minutes }),
        }).then((d) => d.mailbox || d)
    dataCache.invalidate(['mailboxes', 'stats'])
    return res
  },

  async updateMailboxRemark(id: string, remark: string): Promise<Mailbox> {
    const res = isDemoMode()
      ? await demoBackend.updateMailboxRemark(id, remark)
      : await apiFetch<{ mailbox?: Mailbox } & Mailbox>(`/api/mailboxes/${id}/remark`, {
          method: 'PUT',
          body: JSON.stringify({ remark }),
        }).then((d) => d.mailbox || d)
    dataCache.invalidate('mailboxes')
    return res
  },

  async pinMailbox(id: string, pinned: boolean): Promise<Mailbox> {
    const res = isDemoMode()
      ? await demoBackend.pinMailbox(id, pinned)
      : await apiFetch<{ mailbox?: Mailbox } & Mailbox>(`/api/mailboxes/${id}/pin`, {
          method: 'PUT',
          body: JSON.stringify({ pinned }),
        }).then((d) => d.mailbox || d)
    dataCache.invalidate(['mailboxes', 'stats'])
    return res
  },

  async listEmails(mailboxId: string, page = 1, size = 50, opts?: QueryOptions): Promise<EmailSummary[]> {
    return dataCache.getOrFetch(
      `emails:${mailboxId}:${page}:${size}`,
      async () => {
        if (isDemoMode()) return demoBackend.listEmails(mailboxId)
        const d = await apiFetch<EmailSummary[] | PaginatedList<EmailSummary>>(
          `/api/mailboxes/${mailboxId}/emails?page=${page}&size=${size}`
        )
        return Array.isArray(d) ? d : d.data || []
      },
      { ttlMs: 15_000, tags: ['emails'], force: opts?.force }
    )
  },

  async getEmail(mailboxId: string, emailId: string, opts?: QueryOptions): Promise<EmailDetail> {
    return dataCache.getOrFetch(
      `email:${mailboxId}:${emailId}`,
      async () => {
        if (isDemoMode()) return demoBackend.getEmail(mailboxId, emailId)
        const d = await apiFetch<{ email?: EmailDetail } & EmailDetail>(
          `/api/mailboxes/${mailboxId}/emails/${emailId}`
        )
        return d.email || d
      },
      { ttlMs: 300_000, tags: ['emails'], force: opts?.force }
    )
  },

  async deleteEmail(mailboxId: string, emailId: string): Promise<void> {
    if (isDemoMode()) await demoBackend.deleteEmail(mailboxId, emailId)
    else await apiFetch(`/api/mailboxes/${mailboxId}/emails/${emailId}`, { method: 'DELETE' })
    dataCache.invalidateKeyPrefix(`emails:${mailboxId}`)
    dataCache.invalidateKeyPrefix(`email:${mailboxId}:${emailId}`)
    dataCache.invalidate('stats')
  },

  async toggleEmailStar(mailboxId: string, emailId: string, starred: boolean): Promise<EmailDetail> {
    const res = isDemoMode()
      ? await demoBackend.toggleEmailStar(mailboxId, emailId, starred)
      : await apiFetch<{ email?: EmailDetail } & EmailDetail>(
          `/api/mailboxes/${mailboxId}/emails/${emailId}/star`,
          {
            method: 'PUT',
            body: JSON.stringify({ starred }),
          }
        ).then((d) => d.email || d)
    dataCache.invalidateKeyPrefix(`emails:${mailboxId}`)
    dataCache.invalidateKeyPrefix(`email:${mailboxId}:${emailId}`)
    dataCache.invalidate('starred')
    return res
  },

  async listStarredEmails(page = 1, size = 50, opts?: QueryOptions): Promise<PaginatedList<StarredEmailSummary>> {
    return dataCache.getOrFetch(
      `starred:${page}:${size}`,
      async () => {
        if (isDemoMode()) return demoBackend.listStarredEmails(page, size)
        const d = await apiFetch<PaginatedList<StarredEmailSummary> | StarredEmailSummary[]>(
          `/api/starred-emails?page=${page}&size=${size}`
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
      { ttlMs: 30_000, tags: ['starred'], force: opts?.force }
    )
  },

  async getStarredEmail(id: string, opts?: QueryOptions): Promise<StarredEmailDetail> {
    return dataCache.getOrFetch(
      `starredDetail:${id}`,
      async () => {
        if (isDemoMode()) return demoBackend.getStarredEmail(id)
        const d = await apiFetch<{ email?: StarredEmailDetail } & StarredEmailDetail>(
          `/api/starred-emails/${id}`
        )
        return d.email || d
      },
      { ttlMs: 300_000, tags: ['starred'], force: opts?.force }
    )
  },

  async removeStarredEmail(id: string): Promise<void> {
    if (isDemoMode()) await demoBackend.removeStarredEmail(id)
    else await apiFetch(`/api/starred-emails/${id}`, { method: 'DELETE' })
    dataCache.invalidate(['starred', 'emails', 'retained'])
  },

  admin: {
    async listAccounts(page = 1, size = 100, opts?: QueryOptions): Promise<Account[]> {
      return dataCache.getOrFetch(
        `accounts:${page}:${size}`,
        async () => {
          if (isDemoMode()) return demoBackend.admin.listAccounts()
          const d = await apiFetch<Account[] | PaginatedList<Account>>(
            `/api/admin/accounts?page=${page}&size=${size}`
          )
          return Array.isArray(d) ? d : d.data || []
        },
        { ttlMs: 60_000, tags: ['accounts'], force: opts?.force }
      )
    },

    async createAccount(body: CreateAccountInput): Promise<{ id: string; username: string; api_key: string; account?: Account }> {
      const res = isDemoMode()
        ? await demoBackend.admin.createAccount(body)
        : await apiFetch<{ id: string; username: string; api_key: string; account?: Account }>('/api/admin/accounts', {
            method: 'POST',
            body: JSON.stringify(body),
          })
      dataCache.invalidate(['accounts', 'stats'])
      return res
    },

    async updateAccount(id: string, body: UpdateAccountInput): Promise<Account> {
      const res = isDemoMode()
        ? await demoBackend.admin.updateAccount(id, body)
        : await apiFetch<{ account: Account }>(`/api/admin/accounts/${id}`, {
            method: 'PUT',
            body: JSON.stringify(body),
          }).then((d) => d.account)
      dataCache.invalidate(['accounts', 'stats'])
      return res
    },

    async deleteAccount(id: string): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.deleteAccount(id)
      else await apiFetch(`/api/admin/accounts/${id}`, { method: 'DELETE' })
      dataCache.invalidate(['accounts', 'stats'])
    },

    async listAccountMailboxes(accountId: string): Promise<Mailbox[]> {
      if (isDemoMode()) return demoBackend.admin.listAccountMailboxes(accountId)
      const d = await apiFetch<{ data: Mailbox[] }>(`/api/admin/accounts/${accountId}/mailboxes`)
      return d.data || []
    },

    async createMailboxForAccount(
      accountId: string,
      body: { address?: string; domain?: string; remark?: string; is_pinned?: boolean }
    ): Promise<Mailbox> {
      const res = isDemoMode()
        ? await demoBackend.admin.createMailboxForAccount(accountId, body)
        : await apiFetch<{ mailbox: Mailbox }>(`/api/admin/accounts/${accountId}/mailboxes`, {
            method: 'POST',
            body: JSON.stringify(body),
          }).then((d) => d.mailbox)
      dataCache.invalidate(['accounts', 'mailboxes', 'stats'])
      return res
    },

    async deleteMailboxForAccount(accountId: string, mailboxId: string): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.deleteMailboxForAccount(accountId, mailboxId)
      else await apiFetch(`/api/admin/accounts/${accountId}/mailboxes/${mailboxId}`, { method: 'DELETE' })
      dataCache.invalidate(['accounts', 'mailboxes', 'stats'])
    },

    async listAccountKeys(accountId: string): Promise<APIKeyItem[]> {
      if (isDemoMode()) return demoBackend.admin.listAccountKeys(accountId)
      const d = await apiFetch<{ data: APIKeyItem[] }>(`/api/admin/accounts/${accountId}/keys`)
      return d.data || []
    },

    async createAccountKey(accountId: string, body: CreateAPIKeyInput): Promise<APIKeyItem> {
      const res = isDemoMode()
        ? await demoBackend.admin.createAccountKey(accountId, body)
        : await apiFetch<{ key: APIKeyItem }>(`/api/admin/accounts/${accountId}/keys`, {
            method: 'POST',
            body: JSON.stringify(body),
          }).then((d) => d.key)
      dataCache.invalidate(['accounts', 'keys'])
      return res
    },

    async deleteAccountKey(accountId: string, keyId: string): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.deleteAccountKey(accountId, keyId)
      else await apiFetch(`/api/admin/accounts/${accountId}/keys/${keyId}`, { method: 'DELETE' })
      dataCache.invalidate(['accounts', 'keys'])
    },

    async listDomainGroups(opts?: QueryOptions): Promise<DomainGroup[]> {
      return dataCache.getOrFetch(
        'domainGroups',
        async () => {
          if (isDemoMode()) return demoBackend.admin.listDomainGroups()
          const d = await apiFetch<{ data: DomainGroup[] }>('/api/admin/domain-groups')
          return d.data || []
        },
        { ttlMs: 60_000, tags: ['domainGroups', 'domains'], force: opts?.force }
      )
    },

    async createDomainGroup(body: { name: string; description?: string; domain_ids?: number[] }): Promise<DomainGroup> {
      const res = isDemoMode()
        ? await demoBackend.admin.createDomainGroup(body)
        : await apiFetch<{ group: DomainGroup }>('/api/admin/domain-groups', {
            method: 'POST',
            body: JSON.stringify(body),
          }).then((d) => d.group)
      dataCache.invalidate(['domainGroups', 'domains'])
      return res
    },

    async updateDomainGroup(id: number, body: { name?: string; description?: string; domain_ids?: number[] }): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.updateDomainGroup(id, body)
      else {
        await apiFetch(`/api/admin/domain-groups/${id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        })
      }
      dataCache.invalidate(['domainGroups', 'domains'])
    },

    async deleteDomainGroup(id: number): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.deleteDomainGroup(id)
      else await apiFetch(`/api/admin/domain-groups/${id}`, { method: 'DELETE' })
      dataCache.invalidate(['domainGroups', 'domains', 'accounts'])
    },

    async setDomainGroups(domainId: number, groupIds: number[]): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.setDomainGroups(domainId, groupIds)
      else {
        await apiFetch(`/api/admin/domains/${domainId}/groups`, {
          method: 'PUT',
          body: JSON.stringify({ group_ids: groupIds }),
        })
      }
      dataCache.invalidate(['domainGroups', 'domains'])
    },

    async addDomain(body: { domain: string; hostname?: string }): Promise<AddDomainResponse> {
      const res = isDemoMode()
        ? await demoBackend.admin.addDomain(body)
        : await apiFetch<AddDomainResponse>('/api/admin/domains', {
            method: 'POST',
            body: JSON.stringify(body),
          })
      dataCache.invalidate(['domains', 'stats'])
      return res
    },

    async mxImport(body: { domain: string; hostname?: string; force?: boolean }) {
      const res = isDemoMode()
        ? await demoBackend.admin.mxImport(body)
        : await apiFetch('/api/admin/domains/mx-import', {
            method: 'POST',
            body: JSON.stringify(body),
          })
      dataCache.invalidate(['domains', 'stats'])
      return res
    },

    async cfCreate(body: { domain: string; hostname: string; zone?: string }): Promise<CFCreateResponse> {
      const res = isDemoMode()
        ? await demoBackend.admin.cfCreate(body)
        : await apiFetch<CFCreateResponse>('/api/admin/domains/cf-create', {
            method: 'POST',
            body: JSON.stringify(body),
          })
      dataCache.invalidate(['domains', 'stats'])
      return res
    },

    async toggleDomain(id: number, active: boolean): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.toggleDomain(id, active)
      else {
        await apiFetch(`/api/admin/domains/${id}/toggle`, {
          method: 'PUT',
          body: JSON.stringify({ active }),
        })
      }
      dataCache.invalidate(['domains', 'stats'])
    },

    async updateDomainHostname(id: number, hostname: string): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.updateDomainHostname(id, hostname)
      else {
        await apiFetch(`/api/admin/domains/${id}/hostname`, {
          method: 'PUT',
          body: JSON.stringify({ hostname }),
        })
      }
      dataCache.invalidate('domains')
    },

    async deleteDomain(id: number): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.deleteDomain(id)
      else await apiFetch(`/api/admin/domains/${id}`, { method: 'DELETE' })
      dataCache.invalidate(['domains', 'mailboxes', 'stats'])
    },

    async cfDelete(id: number): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.cfDelete(id)
      else await apiFetch(`/api/admin/domains/${id}/cf`, { method: 'DELETE' })
      dataCache.invalidate(['domains', 'mailboxes', 'stats'])
    },

    async batchToggle(ids: number[], active: boolean): Promise<{ updated: number; total: number }> {
      const res = isDemoMode()
        ? await demoBackend.admin.batchToggle(ids, active)
        : await apiFetch<{ updated: number; total: number }>('/api/admin/domains/batch/toggle', {
            method: 'PUT',
            body: JSON.stringify({ ids, active }),
          })
      dataCache.invalidate(['domains', 'stats'])
      return res
    },

    async batchDelete(ids: number[]): Promise<{ deleted: number; total: number }> {
      const res = isDemoMode()
        ? await demoBackend.admin.batchDelete(ids)
        : await apiFetch<{ deleted: number; total: number }>('/api/admin/domains/batch/delete', {
            method: 'PUT',
            body: JSON.stringify({ ids }),
          })
      dataCache.invalidate(['domains', 'mailboxes', 'stats'])
      return res
    },

    async batchCFDelete(ids: number[]): Promise<{ results: Array<{ id: number; domain: string; status: string; error?: string }>; total: number }> {
      const res = isDemoMode()
        ? await demoBackend.admin.batchCFDelete(ids)
        : await apiFetch<{ results: Array<{ id: number; domain: string; status: string; error?: string }>; total: number }>(
            '/api/admin/domains/batch/cf-delete',
            {
              method: 'PUT',
              body: JSON.stringify({ ids }),
            }
          )
      dataCache.invalidate(['domains', 'mailboxes', 'stats'])
      return res
    },

    async getSettings(opts?: QueryOptions): Promise<AdminSettings> {
      return dataCache.getOrFetch(
        'adminSettings',
        async () => {
          if (isDemoMode()) return demoBackend.admin.getSettings()
          return apiFetch<AdminSettings>('/api/admin/settings')
        },
        { ttlMs: 60_000, tags: ['settings'], force: opts?.force }
      )
    },

    async saveSettings(patch: Record<string, string>): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.saveSettings(patch)
      else await apiFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(patch) })
      dataCache.invalidate('settings')
    },

    async listRetainedMails(page = 1, size = 20, opts?: QueryOptions): Promise<PaginatedList<RetainedMailSummary>> {
      return dataCache.getOrFetch(
        `retained:${page}:${size}`,
        async () => {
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
        { ttlMs: 30_000, tags: ['retained'], force: opts?.force }
      )
    },

    async getRetainedMail(id: string, opts?: QueryOptions): Promise<RetainedMailDetail> {
      return dataCache.getOrFetch(
        `retainedDetail:${id}`,
        async () => {
          if (isDemoMode()) return demoBackend.admin.getRetainedMail(id)
          const d = await apiFetch<{ retained_mail?: RetainedMailDetail } & RetainedMailDetail>(
            `/api/admin/retained-mails/${id}`
          )
          return d.retained_mail || d
        },
        { ttlMs: 300_000, tags: ['retained'], force: opts?.force }
      )
    },

    async toggleRetainedMailStar(id: string, starred: boolean): Promise<RetainedMailDetail> {
      const res = isDemoMode()
        ? await demoBackend.admin.toggleRetainedMailStar(id, starred)
        : await apiFetch<{ retained_mail?: RetainedMailDetail } & RetainedMailDetail>(
            `/api/admin/retained-mails/${id}/star`,
            {
              method: 'PUT',
              body: JSON.stringify({ starred }),
            }
          ).then((d) => d.retained_mail || d)
      dataCache.invalidate(['retained', 'starred'])
      return res
    },

    async deleteRetainedMail(id: string): Promise<void> {
      if (isDemoMode()) await demoBackend.admin.deleteRetainedMail(id)
      else await apiFetch(`/api/admin/retained-mails/${id}`, { method: 'DELETE' })
      dataCache.invalidate('retained')
    },
  },
}
