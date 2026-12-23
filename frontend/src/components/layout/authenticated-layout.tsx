import * as React from 'react'
import { Outlet } from 'react-router-dom'
import { api } from '@/lib/api'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { CommandMenu } from '@/components/layout/command-menu'
import { Header } from '@/components/layout/header'

export function AuthenticatedLayout() {
  const [commandOpen, setCommandOpen] = React.useState(false)
  const [pendingDomainsCount, setPendingDomainsCount] = React.useState(0)

  React.useEffect(() => {
    let active = true
    api
      .listDomains()
      .then((domains) => {
        if (!active) return
        setPendingDomainsCount(domains.filter((d) => d.status === 'pending').length)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <SidebarProvider>
      <AppSidebar pendingDomainsCount={pendingDomainsCount} />
      <SidebarInset className='h-svh md:h-[calc(100svh-1rem)]'>
        <Header onOpenSearch={() => setCommandOpen(true)} />
        <div className='min-h-0 flex-1 overflow-y-auto'>
          <Outlet />
        </div>
      </SidebarInset>
      <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} />
    </SidebarProvider>
  )
}
