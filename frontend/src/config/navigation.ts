import type * as React from 'react'
import {
  Archive,
  BookOpen,
  Globe,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Settings,
  Star,
  Users,
} from 'lucide-react'

export const APP_NAME = 'Simple Mail'
export const GITHUB_REPO_URL = 'https://github.com/LingyeNBird/simplemail'
export const GITHUB_REPO_SLUG = 'LingyeNBird/simplemail'
export const UPSTREAM_REPO_URL = 'https://github.com/123nhh/tempmail'
export const UPSTREAM_REPO_SLUG = '123nhh/tempmail'

export const SIDEBAR_REPO_LINKS = [
  {
    id: 'current',
    label: '此项目',
    slug: GITHUB_REPO_SLUG,
    url: GITHUB_REPO_URL,
  },
  {
    id: 'upstream',
    label: '原项目',
    slug: UPSTREAM_REPO_SLUG,
    url: UPSTREAM_REPO_URL,
  },
] as const

export function resolveSiteTitle(raw?: string | null): string {
  const trimmed = raw?.trim()
  if (!trimmed || trimmed === 'TempMail' || trimmed === 'simple Mail') {
    return APP_NAME
  }
  return trimmed
}

export type NavGroupId = 'workspace' | 'admin'

export interface AppNavItem {
  title: string
  url: string
  group: NavGroupId
  groupLabel: string
  icon: React.ComponentType<{ className?: string }>
  adminOnly?: boolean
  shortcut?: string
}

export const APP_NAV_ITEMS: AppNavItem[] = [
  {
    title: '收件箱工作台',
    url: '/',
    group: 'workspace',
    groupLabel: '工作台',
    icon: Inbox,
    shortcut: 'G I',
  },
  {
    title: '收藏邮件',
    url: '/starred',
    group: 'workspace',
    groupLabel: '工作台',
    icon: Star,
  },
  {
    title: '概览',
    url: '/overview',
    group: 'workspace',
    groupLabel: '工作台',
    icon: LayoutDashboard,
  },
  {
    title: '域名池与接入',
    url: '/domains',
    group: 'workspace',
    groupLabel: '工作台',
    icon: Globe,
  },
  {
    title: 'API 密钥',
    url: '/api-keys',
    group: 'workspace',
    groupLabel: '工作台',
    icon: KeyRound,
  },
  {
    title: 'API 文档',
    url: '/api-docs',
    group: 'workspace',
    groupLabel: '工作台',
    icon: BookOpen,
  },
  {
    title: '账户管理',
    url: '/admin/accounts',
    group: 'admin',
    groupLabel: '管理后台',
    icon: Users,
    adminOnly: true,
  },
  {
    title: '留存邮件',
    url: '/admin/retained-mails',
    group: 'admin',
    groupLabel: '管理后台',
    icon: Archive,
    adminOnly: true,
  },
  {
    title: '系统设置',
    url: '/admin/settings',
    group: 'admin',
    groupLabel: '管理后台',
    icon: Settings,
    adminOnly: true,
  },
]

export function matchNavRoute(pathname: string): { title: string; groupLabel: string } {
  const matched = APP_NAV_ITEMS.find((item) =>
    item.url === '/' ? pathname === '/' : pathname.startsWith(item.url)
  )
  return matched
    ? { title: matched.title, groupLabel: matched.groupLabel }
    : { title: APP_NAME, groupLabel: '工作台' }
}
