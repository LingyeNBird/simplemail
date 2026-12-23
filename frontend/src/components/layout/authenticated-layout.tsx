import * as React from 'react'
import { useAuth } from '@/context/auth-context'
import { api } from '@/lib/api'
import { dataCache } from '@/lib/cache'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { CommandMenu } from '@/components/layout/command-menu'
import { Header } from '@/components/layout/header'
import { KeepAlivePages } from '@/components/layout/keep-alive-pages'

export function AuthenticatedLayout() {
  const { account, demo } = useAuth()
  const [commandOpen, setCommandOpen] = React.useState(false)
  const [pendingDomainsCount, setPendingDomainsCount] = React.useState(0)

  const sessionKey = `${account?.id || 'anon'}:${demo ? 'demo' : 'live'}`

  const syncPendingCount = React.useCallback(() => {
    api
      .listDomains()
      .then((domains) => {
        setPendingDomainsCount(domains.filter((d) => d.status === 'pending').length)
      })
      .catch(() => {})
  }, [])

  React.useEffect(() => {
    syncPendingCount()
    return dataCache.subscribe((tags) => {
      if (tags.includes('domains')) {
        syncPendingCount()
      }
    })
  }, [sessionKey, syncPendingCount])

  return (
    <SidebarProvider>
      <AppSidebar pendingDomainsCount={pendingDomainsCount} />
      <SidebarInset className='h-svh md:h-[calc(100svh-1rem)]'>
        <Header onOpenSearch={() => setCommandOpen(true)} />
        <div className='min-h-0 flex-1 overflow-hidden'>
          <KeepAlivePages key={sessionKey} />
        </div>
      </SidebarInset>
      <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} />
    </SidebarProvider>
  )
}
