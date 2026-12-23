export type CacheTag =
  | 'domains'
  | 'domainGroups'
  | 'mailboxes'
  | 'stats'
  | 'accounts'
  | 'keys'
  | 'settings'
  | 'retained'
  | 'emails'
  | 'starred'

interface CacheEntry<T> {
  value: T
  expiresAt: number
  tags: CacheTag[]
}

type InvalidationListener = (tags: CacheTag[]) => void

class FrontendDataCache {
  private store = new Map<string, CacheEntry<unknown>>()
  private inflight = new Map<string, Promise<unknown>>()
  private tagVersions = new Map<CacheTag, number>()
  private listeners = new Set<InvalidationListener>()

  getVersion(tag: CacheTag): number {
    return this.tagVersions.get(tag) ?? 0
  }

  subscribe(listener: InvalidationListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: { ttlMs?: number; tags?: CacheTag[]; force?: boolean } = {}
  ): Promise<T> {
    const { ttlMs = 60_000, tags = [], force = false } = options
    const now = Date.now()

    if (!force) {
      const hit = this.store.get(key)
      if (hit && hit.expiresAt > now) {
        return hit.value as T
      }
      const pending = this.inflight.get(key)
      if (pending) {
        return pending as Promise<T>
      }
    }

    const promise = fetcher()
      .then((value) => {
        this.store.set(key, {
          value,
          expiresAt: Date.now() + ttlMs,
          tags,
        })
        return value
      })
      .finally(() => {
        if (this.inflight.get(key) === promise) {
          this.inflight.delete(key)
        }
      })

    this.inflight.set(key, promise)
    return promise
  }

  invalidate(tags: CacheTag | CacheTag[]) {
    const list = Array.isArray(tags) ? tags : [tags]
    if (list.length === 0) return

    const tagSet = new Set(list)
    for (const tag of list) {
      this.tagVersions.set(tag, (this.tagVersions.get(tag) ?? 0) + 1)
    }
    for (const [key, entry] of this.store.entries()) {
      if (entry.tags.some((t) => tagSet.has(t))) {
        this.store.delete(key)
      }
    }
    for (const listener of this.listeners) {
      try {
        listener(list)
      } catch {}
    }
  }

  invalidateKeyPrefix(prefix: string) {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key)
      }
    }
  }

  clear() {
    this.store.clear()
    this.inflight.clear()
    for (const tag of this.tagVersions.keys()) {
      this.tagVersions.set(tag, (this.tagVersions.get(tag) ?? 0) + 1)
    }
  }
}

export const dataCache = new FrontendDataCache()
