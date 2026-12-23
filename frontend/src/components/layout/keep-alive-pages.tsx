import * as React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/auth-context'
import { dataCache, type CacheTag } from '@/lib/cache'
import { cn } from '@/lib/utils'
import { AdminAccountsPage } from '@/features/admin/accounts'
import { AdminRetainedMailsPage } from '@/features/admin/retained-mails'
import { AdminSettingsPage } from '@/features/admin/settings'
import { ApiDocsPage } from '@/features/api-docs'
import { ApiKeysPage } from '@/features/api-keys'
import { DomainsPage } from '@/features/domains'
import { OverviewPage } from '@/features/overview'
import { StarredEmailsPage } from '@/features/starred'
import { WorkspacePage } from '@/features/workspace'

const PageActiveContext = React.createContext<boolean>(true)

/** Returns true while the enclosing kept-alive route is the currently visible page. */
export function usePageActive(): boolean {
  return React.useContext(PageActiveContext)
}

/**
 * Triggers `onSync` whenever any of the watched cache tags were invalidated while this
 * page was inactive (or immediately if currently active). Prevents unnecessary refetches
 * on route switches while keeping cross-page mutations seamlessly synchronized.
 */
export function usePageSync(tags: CacheTag[], onSync: () => void) {
  const isActive = usePageActive()
  const tagsKey = tags.join(',')
  const watchedTags = React.useMemo<CacheTag[]>(() => tags, [tagsKey])
  const onSyncRef = React.useRef(onSync)
  onSyncRef.current = onSync

  const seenVersionsRef = React.useRef<Record<string, number>>({})
  const dirtyRef = React.useRef(false)

  // Snapshot initial versions on mount
  React.useEffect(() => {
    const snap: Record<string, number> = {}
    for (const tag of watchedTags) {
      snap[tag] = dataCache.getVersion(tag)
    }
    seenVersionsRef.current = snap
  }, [watchedTags])

  // Subscribe to cache invalidation events
  React.useEffect(() => {
    return dataCache.subscribe((invalidated) => {
      if (invalidated.some((t) => watchedTags.includes(t))) {
        dirtyRef.current = true
      }
    })
  }, [watchedTags])

  // When becoming active, sync ONLY if a watched tag actually changed since last seen
  React.useEffect(() => {
    if (!isActive) return
    let changed = dirtyRef.current
    for (const tag of watchedTags) {
      const cur = dataCache.getVersion(tag)
      if ((seenVersionsRef.current[tag] ?? 0) !== cur) {
        changed = true
      }
      seenVersionsRef.current[tag] = cur
    }
    if (changed) {
      dirtyRef.current = false
      onSyncRef.current()
    }
  }, [isActive, watchedTags])
}

interface KeepAliveRouteConfig {
  path: string
  component: React.ComponentType
  adminOnly?: boolean
  scrollable: boolean
}

const ROUTES: KeepAliveRouteConfig[] = [
  { path: '/', component: WorkspacePage, scrollable: false },
  { path: '/starred', component: StarredEmailsPage, scrollable: true },
  { path: '/overview', component: OverviewPage, scrollable: true },
  { path: '/domains', component: DomainsPage, scrollable: true },
  { path: '/api-keys', component: ApiKeysPage, scrollable: true },
  { path: '/api-docs', component: ApiDocsPage, scrollable: true },
  { path: '/admin/accounts', component: AdminAccountsPage, adminOnly: true, scrollable: true },
  { path: '/admin/retained-mails', component: AdminRetainedMailsPage, adminOnly: true, scrollable: true },
  { path: '/admin/settings', component: AdminSettingsPage, adminOnly: true, scrollable: true },
]

function resolveRoute(pathname: string): KeepAliveRouteConfig | null {
  if (pathname === '/') return ROUTES[0]
  return ROUTES.find((r) => r.path !== '/' && pathname.startsWith(r.path)) || null
}

function KeepAlivePane({
  route,
  active,
}: {
  route: KeepAliveRouteConfig
  active: boolean
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const savedScrollTopRef = React.useRef(0)

  React.useLayoutEffect(() => {
    const el = containerRef.current
    if (!el || !route.scrollable) return
    if (active) {
      el.scrollTop = savedScrollTopRef.current
    }
  }, [active, route.scrollable])

  const Component = route.component

  return (
    <PageActiveContext.Provider value={active}>
      <div
        ref={containerRef}
        onScroll={
          route.scrollable
            ? (e) => {
                if (active) savedScrollTopRef.current = e.currentTarget.scrollTop
              }
            : undefined
        }
        aria-hidden={!active}
        className={cn(
          'h-full min-h-0',
          route.scrollable ? 'overflow-y-auto' : 'overflow-hidden',
          !active && 'hidden'
        )}
      >
        <Component />
      </div>
    </PageActiveContext.Provider>
  )
}

export function KeepAlivePages() {
  const { pathname } = useLocation()
  const { account } = useAuth()
  const isAdmin = Boolean(account?.is_admin)

  const matched = resolveRoute(pathname)
  const activePath = matched && (!matched.adminOnly || isAdmin) ? matched.path : null

  const [mountedPaths, setMountedPaths] = React.useState<string[]>(() =>
    activePath ? [activePath] : []
  )

  React.useEffect(() => {
    if (!activePath) return
    setMountedPaths((prev) => (prev.includes(activePath) ? prev : [...prev, activePath]))
  }, [activePath])

  if (!matched || (matched.adminOnly && !isAdmin)) {
    return <Navigate to='/' replace />
  }

  return (
    <>
      {ROUTES.filter((r) => mountedPaths.includes(r.path) && (!r.adminOnly || isAdmin)).map(
        (route) => (
          <KeepAlivePane
            key={route.path}
            route={route}
            active={route.path === activePath}
          />
        )
      )}
    </>
  )
}
