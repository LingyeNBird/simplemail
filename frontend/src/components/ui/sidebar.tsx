import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { PanelLeftIcon } from 'lucide-react'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

const SIDEBAR_STORAGE_KEY = 'tm_sidebar_open'
const SIDEBAR_WIDTH_STORAGE_KEY = 'tm_sidebar_width'
const SIDEBAR_DEFAULT_WIDTH = 248
const SIDEBAR_MIN_WIDTH = 196
const SIDEBAR_MAX_WIDTH = 360
const SIDEBAR_COLLAPSE_THRESHOLD = 128
const SIDEBAR_WIDTH_ICON = '3.5rem'
const SIDEBAR_KEYBOARD_SHORTCUT = 'b'

type SidebarContextProps = {
  state: 'expanded' | 'collapsed'
  open: boolean
  setOpen: (open: boolean | ((v: boolean) => boolean)) => void
  width: number
  setWidth: (width: number) => void
  resetWidth: () => void
  isResizing: boolean
  setIsResizing: (resizing: boolean) => void
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  isMobile: boolean
  toggleSidebar: () => void
}

const SidebarContext = React.createContext<SidebarContextProps | null>(null)

function useSidebar() {
  const context = React.useContext(SidebarContext)
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider.')
  }
  return context
}

function SidebarProvider({
  defaultOpen = true,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<'div'> & { defaultOpen?: boolean }) {
  const isMobile = useIsMobile()
  const [openMobile, setOpenMobile] = React.useState(false)
  const [isResizing, setIsResizing] = React.useState(false)
  const [width, _setWidth] = React.useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY))
      if (Number.isFinite(saved) && saved >= SIDEBAR_MIN_WIDTH && saved <= SIDEBAR_MAX_WIDTH) {
        return saved
      }
    } catch {}
    return SIDEBAR_DEFAULT_WIDTH
  })
  const [open, _setOpen] = React.useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY)
      if (saved === 'true') return true
      if (saved === 'false') return false
    } catch {}
    return defaultOpen
  })

  const setWidth = React.useCallback((nextWidth: number) => {
    const clamped = Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, nextWidth)))
    _setWidth(clamped)
    try {
      localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(clamped))
    } catch {}
  }, [])

  const resetWidth = React.useCallback(() => {
    _setWidth(SIDEBAR_DEFAULT_WIDTH)
    try {
      localStorage.removeItem(SIDEBAR_WIDTH_STORAGE_KEY)
    } catch {}
  }, [])

  const setOpen = React.useCallback((value: boolean | ((v: boolean) => boolean)) => {
    _setOpen((prev) => {
      const next = typeof value === 'function' ? value(prev) : value
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
      } catch {}
      return next
    })
  }, [])

  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile((v) => !v)
    } else {
      setOpen((v) => !v)
    }
  }, [isMobile, setOpen])

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === SIDEBAR_KEYBOARD_SHORTCUT && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleSidebar])

  const state = open ? 'expanded' : 'collapsed'

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      state,
      open,
      setOpen,
      width,
      setWidth,
      resetWidth,
      isResizing,
      setIsResizing,
      isMobile,
      openMobile,
      setOpenMobile,
      toggleSidebar,
    }),
    [state, open, setOpen, width, setWidth, resetWidth, isResizing, isMobile, openMobile, toggleSidebar]
  )

  return (
    <SidebarContext.Provider value={contextValue}>
      <TooltipProvider delayDuration={0}>
        <div
          data-slot='sidebar-wrapper'
          style={
            {
              '--sidebar-width': `${width}px`,
              '--sidebar-width-icon': SIDEBAR_WIDTH_ICON,
              ...style,
            } as React.CSSProperties
          }
          className={cn(
            'group/sidebar-wrapper has-data-[variant=inset]:bg-sidebar flex min-h-svh w-full',
            className
          )}
          {...props}
        >
          {children}
        </div>
      </TooltipProvider>
    </SidebarContext.Provider>
  )
}

function Sidebar({
  variant = 'inset',
  collapsible = 'icon',
  className,
  children,
  ...props
}: React.ComponentProps<'div'> & {
  variant?: 'sidebar' | 'floating' | 'inset'
  collapsible?: 'offcanvas' | 'icon' | 'none'
}) {
  const {
    isMobile,
    state,
    open,
    setOpen,
    setWidth,
    resetWidth,
    isResizing,
    setIsResizing,
    openMobile,
    setOpenMobile,
  } = useSidebar()

  const handleResizePointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return
      e.preventDefault()
      setIsResizing(true)
      const prevCursor = document.body.style.cursor
      const prevUserSelect = document.body.style.userSelect
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      const onPointerMove = (moveEvent: PointerEvent) => {
        const nextX = moveEvent.clientX
        if (collapsible === 'icon' && nextX < SIDEBAR_COLLAPSE_THRESHOLD) {
          setOpen(false)
          return
        }
        setOpen(true)
        setWidth(nextX)
      }

      const onPointerUp = () => {
        setIsResizing(false)
        document.body.style.cursor = prevCursor
        document.body.style.userSelect = prevUserSelect
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
      }

      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
    },
    [collapsible, setIsResizing, setOpen, setWidth]
  )

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          side='left'
          className='bg-sidebar text-sidebar-foreground w-[16.5rem] p-0 [&>button]:hidden'
        >
          <SheetHeader className='sr-only'>
            <SheetTitle>导航菜单</SheetTitle>
            <SheetDescription>应用主侧边栏导航</SheetDescription>
          </SheetHeader>
          <div className='flex h-full w-full flex-col'>{children}</div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <div
      className='group peer text-sidebar-foreground hidden md:block'
      data-state={state}
      data-collapsible={state === 'collapsed' ? collapsible : ''}
      data-variant={variant}
      data-slot='sidebar'
    >
      {/* Spacer */}
      <div
        className={cn(
          'relative bg-transparent',
          !isResizing && 'transition-[width] duration-200 ease-linear',
          state === 'collapsed' ? 'w-[var(--sidebar-width-icon)]' : 'w-[var(--sidebar-width)]'
        )}
      />
      {/* Fixed rail */}
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-20 hidden h-svh md:flex',
          !isResizing && 'transition-[width] duration-200 ease-linear',
          state === 'collapsed' ? 'w-[var(--sidebar-width-icon)]' : 'w-[var(--sidebar-width)]',
          variant === 'inset' ? 'p-2' : 'border-r border-sidebar-border',
          className
        )}
        {...props}
      >
        <div
          data-sidebar='sidebar'
          className='bg-sidebar flex h-full w-full flex-col rounded-lg'
        >
          {children}
        </div>
        {/* Drag-to-resize edge handle */}
        <div
          role='separator'
          aria-orientation='vertical'
          aria-label='拖拽调整侧边栏宽度（双击重置）'
          title='拖拽调整宽度，双击重置默认宽度'
          onPointerDown={handleResizePointerDown}
          onDoubleClick={() => {
            resetWidth()
            if (!open) setOpen(true)
          }}
          className={cn(
            'group/resize absolute -right-1.5 z-30 w-3 cursor-col-resize',
            variant === 'inset' ? 'inset-y-2' : 'inset-y-0 flex items-center justify-center'
          )}
        >
          {variant === 'inset' ? (
            <div
              className={cn(
                'pointer-events-none absolute inset-y-0 left-1.5 w-4 rounded-l-xl border-y-2 border-l-2 transition-colors duration-150 [mask-image:linear-gradient(to_right,black_70%,transparent_100%)]',
                isResizing
                  ? 'border-primary/85'
                  : 'border-transparent group-hover/resize:border-primary/60'
              )}
            />
          ) : (
            <div
              className={cn(
                'h-full w-0.5 rounded-full transition-colors duration-150',
                isResizing ? 'bg-primary/80' : 'bg-transparent group-hover/resize:bg-primary/50'
              )}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function SidebarTrigger({ className, onClick, ...props }: React.ComponentProps<typeof Button>) {
  const { toggleSidebar } = useSidebar()
  return (
    <Button
      data-sidebar='trigger'
      variant='ghost'
      size='icon-sm'
      className={cn('size-8', className)}
      onClick={(e) => {
        onClick?.(e)
        toggleSidebar()
      }}
      {...props}
    >
      <PanelLeftIcon className='size-4' />
      <span className='sr-only'>切换侧边栏</span>
    </Button>
  )
}

function SidebarInset({ className, ...props }: React.ComponentProps<'main'>) {
  return (
    <main
      data-slot='sidebar-inset'
      className={cn(
        'bg-background relative flex min-w-0 flex-1 flex-col md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:shadow-xs overflow-hidden',
        className
      )}
      {...props}
    />
  )
}

function SidebarHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-sidebar='header'
      className={cn('flex flex-col gap-2 p-2 group-data-[collapsible=icon]:px-0', className)}
      {...props}
    />
  )
}

function SidebarFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-sidebar='footer'
      className={cn('flex flex-col gap-1.5 p-2 group-data-[collapsible=icon]:px-0', className)}
      {...props}
    />
  )
}

function SidebarContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-sidebar='content'
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden group-data-[collapsible=icon]:overflow-hidden',
        className
      )}
      {...props}
    />
  )
}

function SidebarGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-sidebar='group'
      className={cn(
        'relative flex w-full min-w-0 flex-col px-2 py-1.5 group-data-[collapsible=icon]:px-0',
        className
      )}
      {...props}
    />
  )
}

function SidebarGroupLabel({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-sidebar='group-label'
      className={cn(
        'text-sidebar-foreground/60 flex h-7 shrink-0 items-center rounded-md px-2 text-[11px] font-medium tracking-wider uppercase transition-[margin,opacity] duration-200 group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:-mt-7 group-data-[collapsible=icon]:opacity-0',
        className
      )}
      {...props}
    />
  )
}

function SidebarMenu({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-sidebar='menu'
      className={cn(
        'flex w-full min-w-0 flex-col gap-0.5 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-1',
        className
      )}
      {...props}
    />
  )
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<'li'>) {
  return <li data-sidebar='menu-item' className={cn('group/menu-item relative', className)} {...props} />
}

const sidebarMenuButtonVariants = cva(
  'peer/menu-button flex w-full items-center gap-2.5 overflow-hidden rounded-md px-2 py-1.5 text-left text-sm outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:pointer-events-none disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground group-data-[collapsible=icon]:!size-8 group-data-[collapsible=icon]:!p-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0',
  {
    variants: {
      size: {
        default: 'h-8 text-[13px]',
        lg: 'h-11 text-sm',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  }
)

function SidebarMenuButton({
  asChild = false,
  isActive = false,
  size = 'default',
  tooltip,
  className,
  ...props
}: React.ComponentProps<'button'> & {
  asChild?: boolean
  isActive?: boolean
  tooltip?: string
} & VariantProps<typeof sidebarMenuButtonVariants>) {
  const Comp = asChild ? Slot : 'button'
  const { isMobile, state } = useSidebar()

  const button = (
    <Comp
      data-sidebar='menu-button'
      data-active={isActive}
      className={cn(sidebarMenuButtonVariants({ size }), className)}
      {...props}
    />
  )

  if (!tooltip || isMobile || state !== 'collapsed') {
    return button
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side='right' align='center'>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  )
}

function SidebarMenuBadge({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-sidebar='menu-badge'
      className={cn(
        'text-muted-foreground ml-auto flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[11px] font-medium tabular-nums group-data-[collapsible=icon]:hidden',
        className
      )}
      {...props}
    />
  )
}

export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
}
