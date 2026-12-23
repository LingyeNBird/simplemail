import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Copy, KeyRound, Sparkles, Terminal } from 'lucide-react'
import { useAuth } from '@/context/auth-context'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { buildSimpleMailSkill } from '@/features/api-docs/build-skill'
import { PageHeader } from '@/components/layout/page-header'
import { PageShell } from '@/components/layout/page-shell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type CodeLang = 'curl' | 'python' | 'javascript'
type EndpointGroup = '认证与密钥' | '临时邮箱' | '收件箱邮件' | '域名池' | '管理后台' | '自动化脚本'

const ENDPOINT_GROUPS: EndpointGroup[] = [
  '认证与密钥',
  '临时邮箱',
  '收件箱邮件',
  '域名池',
  '管理后台',
  '自动化脚本',
]

interface EndpointDoc {
  id: string
  group: EndpointGroup
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'SCRIPT'
  path: string
  title: string
  description: string
  adminOnly?: boolean
  buildCode: (base: string, key: string) => Record<CodeLang, string>
}

const METHOD_STYLE: Record<EndpointDoc['method'], string> = {
  GET: 'bg-info/10 text-info border-info/25 dark:bg-info/12 dark:border-info/30',
  POST: 'bg-success/10 text-success border-success/25 dark:bg-success/12 dark:border-success/30',
  PUT: 'bg-warning/10 text-warning border-warning/25 dark:bg-warning/12 dark:border-warning/30',
  DELETE: 'bg-destructive/10 text-destructive border-destructive/25 dark:bg-destructive/14 dark:border-destructive/30',
  SCRIPT: 'bg-primary/10 text-primary border-primary/25 dark:bg-primary/14 dark:border-primary/30',
}

const ENDPOINTS: EndpointDoc[] = [
  {
    id: 'auth',
    group: '认证与密钥',
    method: 'GET',
    path: '/api/me',
    title: '验证身份与当前账号',
    description: '支持 Authorization: Bearer <API_KEY> 请求头或 ?api_key=<API_KEY> 查询参数认证，同时返回当前密钥权限与账户配额。',
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/me" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/me",\n    headers={"Authorization": "Bearer ${key}"},\n    timeout=10,\n)\nprint(r.status_code, r.json())`,
      javascript: `const res = await fetch("${base}/api/me", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconsole.log(await res.json());`,
    }),
  },
  {
    id: 'my-keys',
    group: '认证与密钥',
    method: 'POST',
    path: '/api/keys',
    title: '创建多密钥（支持只读与域名子集）',
    description: '为当前账号签发独立 API Key，支持 scope（read_write / read_only）、allowed_domain_ids 与 expires_at；配套 GET /api/keys 与 DELETE /api/keys/:key_id。',
    buildCode: (base, key) => ({
      curl: `curl -s -X POST "${base}/api/keys" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"CI 只读","scope":"read_only","allowed_domain_ids":[1]}'`,
      python: `import requests\n\nr = requests.post(\n    "${base}/api/keys",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"name": "CI 只读", "scope": "read_only", "allowed_domain_ids": [1]},\n)\nprint(r.json()["key"])`,
      javascript: `const res = await fetch("${base}/api/keys", {\n  method: "POST",\n  headers: { Authorization: "Bearer ${key}", "Content-Type": "application/json" },\n  body: JSON.stringify({ name: "CI 只读", scope: "read_only", allowed_domain_ids: [1] }),\n});\nconsole.log(await res.json());`,
    }),
  },
  {
    id: 'create-mailbox',
    group: '临时邮箱',
    method: 'POST',
    path: '/api/mailboxes',
    title: '创建临时邮箱',
    description: 'address（前缀）与 domain（域名）均为可选字段，留空则由系统随机生成。',
    buildCode: (base, key) => ({
      curl: `curl -s -X POST "${base}/api/mailboxes" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"address": "demo-box", "domain": "mail.example.com"}'`,
      python: `import requests\n\nr = requests.post(\n    "${base}/api/mailboxes",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"address": "demo-box"},\n    timeout=10,\n)\nmailbox = r.json()["mailbox"]\nprint(mailbox["id"], mailbox["full_address"])`,
      javascript: `const res = await fetch("${base}/api/mailboxes", {\n  method: "POST",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({}),\n});\nconst { mailbox } = await res.json();`,
    }),
  },
  {
    id: 'list-mailboxes',
    group: '临时邮箱',
    method: 'GET',
    path: '/api/mailboxes',
    title: '获取邮箱列表',
    description: '列出当前账户下的所有临时邮箱，支持 page 与 size 分页参数。',
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/mailboxes?page=1&size=20" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/mailboxes",\n    params={"page": 1, "size": 20},\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json()["data"])`,
      javascript: `const res = await fetch("${base}/api/mailboxes?page=1&size=20", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconst { data } = await res.json();`,
    }),
  },
  {
    id: 'renew-mailbox',
    group: '临时邮箱',
    method: 'PUT',
    path: '/api/mailboxes/:id/renew',
    title: '续期 / 延长邮箱',
    description: '延长未过期邮箱的有效期，或恢复已过期邮箱（在剩余时间或当前时刻基础上顺延，minutes 范围 1–1440 分钟）。',
    buildCode: (base, key) => ({
      curl: `curl -s -X PUT "${base}/api/mailboxes/<MAILBOX_ID>/renew" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"minutes": 30}'`,
      python: `import requests\n\nr = requests.put(\n    "${base}/api/mailboxes/<MAILBOX_ID>/renew",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"minutes": 30},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/mailboxes/<MAILBOX_ID>/renew", {\n  method: "PUT",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({ minutes: 30 }),\n});`,
    }),
  },
  {
    id: 'pin-mailbox',
    group: '临时邮箱',
    method: 'PUT',
    path: '/api/mailboxes/:id/pin',
    title: '固定 / 取消永久邮箱',
    description: 'pinned=true 设为永久邮箱（跳过自动过期清理）；pinned=false 取消永久并按默认 TTL 重新计时。',
    buildCode: (base, key) => ({
      curl: `curl -s -X PUT "${base}/api/mailboxes/<MAILBOX_ID>/pin" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"pinned": true}'`,
      python: `import requests\n\nr = requests.put(\n    "${base}/api/mailboxes/<MAILBOX_ID>/pin",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"pinned": True},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/mailboxes/<MAILBOX_ID>/pin", {\n  method: "PUT",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({ pinned: true }),\n});`,
    }),
  },
  {
    id: 'remark-mailbox',
    group: '临时邮箱',
    method: 'PUT',
    path: '/api/mailboxes/:id/remark',
    title: '更新邮箱备注',
    description: '为邮箱设置或清空用途备注（最多 64 字），前端将优先以备注作为标题展示。',
    buildCode: (base, key) => ({
      curl: `curl -s -X PUT "${base}/api/mailboxes/<MAILBOX_ID>/remark" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"remark": "Stripe 支付联调"}'`,
      python: `import requests\n\nr = requests.put(\n    "${base}/api/mailboxes/<MAILBOX_ID>/remark",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"remark": "Stripe 支付联调"},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/mailboxes/<MAILBOX_ID>/remark", {\n  method: "PUT",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({ remark: "Stripe 支付联调" }),\n});`,
    }),
  },
  {
    id: 'delete-mailbox',
    group: '临时邮箱',
    method: 'DELETE',
    path: '/api/mailboxes/:id',
    title: '删除邮箱',
    description: '立即删除指定临时邮箱及其名下的全部邮件，此操作不可撤销。',
    buildCode: (base, key) => ({
      curl: `curl -s -X DELETE "${base}/api/mailboxes/<MAILBOX_ID>" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.delete(\n    "${base}/api/mailboxes/<MAILBOX_ID>",\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.status_code, r.text)`,
      javascript: `await fetch("${base}/api/mailboxes/<MAILBOX_ID>", {\n  method: "DELETE",\n  headers: { Authorization: "Bearer ${key}" },\n});`,
    }),
  },
  {
    id: 'list-emails',
    group: '收件箱邮件',
    method: 'GET',
    path: '/api/mailboxes/:id/emails',
    title: '获取邮箱收件列表',
    description: '按收件时间倒序返回邮件摘要列表，适合在自动化脚本中轮询验证码。',
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/mailboxes/<MAILBOX_ID>/emails" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/mailboxes/<MAILBOX_ID>/emails",\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json()["data"])`,
      javascript: `const res = await fetch("${base}/api/mailboxes/<MAILBOX_ID>/emails", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconst { data } = await res.json();`,
    }),
  },
  {
    id: 'get-email',
    group: '收件箱邮件',
    method: 'GET',
    path: '/api/mailboxes/:id/emails/:email_id',
    title: '读取邮件完整内容',
    description: '返回发件人、主题、纯文本正文、HTML 正文以及原始 MIME 报文。',
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>",\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json()["email"])`,
      javascript: `const res = await fetch("${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconst { email } = await res.json();`,
    }),
  },
  {
    id: 'star-email',
    group: '收件箱邮件',
    method: 'PUT',
    path: '/api/mailboxes/:id/emails/:email_id/star',
    title: '收藏 / 取消收藏邮件',
    description: '切换单封邮件的星标收藏状态。',
    buildCode: (base, key) => ({
      curl: `curl -s -X PUT "${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>/star" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"starred": true}'`,
      python: `import requests\n\nr = requests.put(\n    "${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>/star",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"starred": True},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>/star", {\n  method: "PUT",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({ starred: true }),\n});`,
    }),
  },
  {
    id: 'starred-emails',
    group: '收件箱邮件',
    method: 'GET',
    path: '/api/starred-emails',
    title: '获取收藏邮件汇总列表',
    description: '汇总返回当前账户所有已收藏邮件及其所属邮箱（即使原邮箱已删除仍保留）；配套 GET/DELETE /api/starred-emails/:id。',
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/starred-emails?page=1&size=50" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/starred-emails",\n    params={"page": 1, "size": 50},\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json()["data"])`,
      javascript: `const res = await fetch("${base}/api/starred-emails?page=1&size=50", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconsole.log(await res.json());`,
    }),
  },
  {
    id: 'delete-email',
    group: '收件箱邮件',
    method: 'DELETE',
    path: '/api/mailboxes/:id/emails/:email_id',
    title: '删除单封邮件',
    description: '从指定邮箱中删除单封邮件。',
    buildCode: (base, key) => ({
      curl: `curl -s -X DELETE "${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.delete(\n    "${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>",\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.status_code, r.text)`,
      javascript: `await fetch("${base}/api/mailboxes/<MAILBOX_ID>/emails/<EMAIL_ID>", {\n  method: "DELETE",\n  headers: { Authorization: "Bearer ${key}" },\n});`,
    }),
  },
  {
    id: 'list-domains',
    group: '域名池',
    method: 'GET',
    path: '/api/domains',
    title: '获取域名池列表',
    description: '返回所有已激活、待验证和已停用的域名及其 MX 主机名配置。',
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/domains" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/domains",\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json()["domains"])`,
      javascript: `const res = await fetch("${base}/api/domains", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconst { domains } = await res.json();`,
    }),
  },
  {
    id: 'domain-status',
    group: '域名池',
    method: 'GET',
    path: '/api/domains/:id/status',
    title: '查询域名 MX 验证状态',
    description: '返回域名当前状态（active / pending / disabled）与上次检测时间，所有登录用户可调用。',
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/domains/2/status" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/domains/2/status",\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json())`,
      javascript: `const res = await fetch("${base}/api/domains/2/status", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconsole.log(await res.json());`,
    }),
  },
  {
    id: 'admin-account-update',
    group: '管理后台',
    method: 'PUT',
    path: '/api/admin/accounts/:id',
    title: '配置账户域名授权、配额与角色',
    description: '管理员可修改账户角色、冻结状态、有效期、域名分组/单域名白名单与邮箱配额；并可通过 POST /api/admin/accounts/:id/mailboxes 代建指定邮箱。',
    adminOnly: true,
    buildCode: (base, key) => ({
      curl: `curl -s -X PUT "${base}/api/admin/accounts/<ACCOUNT_ID>" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"group_ids":[1],"max_active_mailboxes":10,"max_pinned_mailboxes":2}'`,
      python: `import requests\n\nr = requests.put(\n    "${base}/api/admin/accounts/<ACCOUNT_ID>",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"group_ids": [1], "max_active_mailboxes": 10, "max_pinned_mailboxes": 2},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/admin/accounts/<ACCOUNT_ID>", {\n  method: "PUT",\n  headers: { Authorization: "Bearer ${key}", "Content-Type": "application/json" },\n  body: JSON.stringify({ group_ids: [1], max_active_mailboxes: 10, max_pinned_mailboxes: 2 }),\n});`,
    }),
  },
  {
    id: 'admin-domain-groups',
    group: '管理后台',
    method: 'POST',
    path: '/api/admin/domain-groups',
    title: '管理域名分组',
    description: '创建自定义域名分组并绑定域名集合；配套 GET/PUT/DELETE /api/admin/domain-groups/:id（需管理员权限）。',
    adminOnly: true,
    buildCode: (base, key) => ({
      curl: `curl -s -X POST "${base}/api/admin/domain-groups" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"VIP 洁净组","domain_ids":[1,2]}'`,
      python: `import requests\n\nr = requests.post(\n    "${base}/api/admin/domain-groups",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"name": "VIP 洁净组", "domain_ids": [1, 2]},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/admin/domain-groups", {\n  method: "POST",\n  headers: { Authorization: "Bearer ${key}", "Content-Type": "application/json" },\n  body: JSON.stringify({ name: "VIP 洁净组", domain_ids: [1, 2] }),\n});`,
    }),
  },
  {
    id: 'cf-create',
    group: '管理后台',
    method: 'POST',
    path: '/api/admin/domains/cf-create',
    title: 'Cloudflare 自动创建子域名',
    description: '通过 Cloudflare API 创建子域名 MX 记录并写入待验证域名池（需管理员权限）。',
    adminOnly: true,
    buildCode: (base, key) => ({
      curl: `curl -s -X POST "${base}/api/admin/domains/cf-create" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"domain":"sub.example.com","hostname":"mail.example.com"}'`,
      python: `import requests\n\nr = requests.post(\n    "${base}/api/admin/domains/cf-create",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"domain": "sub.example.com", "hostname": "mail.example.com"},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/admin/domains/cf-create", {\n  method: "POST",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({ domain: "sub.example.com", hostname: "mail.example.com" }),\n});`,
    }),
  },
  {
    id: 'toggle-domain',
    group: '管理后台',
    method: 'PUT',
    path: '/api/admin/domains/:id/toggle',
    title: '启用 / 停用域名',
    description: '切换域名激活状态（active: true 启用，false 停用），需要管理员权限。',
    adminOnly: true,
    buildCode: (base, key) => ({
      curl: `curl -s -X PUT "${base}/api/admin/domains/2/toggle" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"active": true}'`,
      python: `import requests\n\nr = requests.put(\n    "${base}/api/admin/domains/2/toggle",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"active": True},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/admin/domains/2/toggle", {\n  method: "PUT",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({ active: true }),\n});`,
    }),
  },
  {
    id: 'retained-mails',
    group: '管理后台',
    method: 'GET',
    path: '/api/admin/retained-mails',
    title: '查看留存邮件列表',
    description: '分页获取所有投递到不存在或已过期地址的留存邮件（需管理员权限）。',
    adminOnly: true,
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/admin/retained-mails?page=1&size=20" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/admin/retained-mails",\n    params={"page": 1, "size": 20},\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json())`,
      javascript: `const res = await fetch("${base}/api/admin/retained-mails?page=1&size=20", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconsole.log(await res.json());`,
    }),
  },
  {
    id: 'retained-mail-detail',
    group: '管理后台',
    method: 'GET',
    path: '/api/admin/retained-mails/:id',
    title: '获取留存邮件详情',
    description: '查看单封留存邮件的完整 HTML/文本内容与原始报文（需管理员权限）。',
    adminOnly: true,
    buildCode: (base, key) => ({
      curl: `curl -s "${base}/api/admin/retained-mails/<RETAINED_MAIL_ID>" \\\n  -H "Authorization: Bearer ${key}"`,
      python: `import requests\n\nr = requests.get(\n    "${base}/api/admin/retained-mails/<RETAINED_MAIL_ID>",\n    headers={"Authorization": "Bearer ${key}"},\n)\nprint(r.json())`,
      javascript: `const res = await fetch("${base}/api/admin/retained-mails/<RETAINED_MAIL_ID>", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconsole.log(await res.json());`,
    }),
  },
  {
    id: 'retained-mail-star',
    group: '管理后台',
    method: 'PUT',
    path: '/api/admin/retained-mails/:id/star',
    title: '收藏 / 取消收藏留存邮件',
    description: '将单封留存邮件加入或移出收藏汇总（需管理员权限）。',
    adminOnly: true,
    buildCode: (base, key) => ({
      curl: `curl -s -X PUT "${base}/api/admin/retained-mails/<RETAINED_MAIL_ID>/star" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"starred": true}'`,
      python: `import requests\n\nr = requests.put(\n    "${base}/api/admin/retained-mails/<RETAINED_MAIL_ID>/star",\n    headers={"Authorization": "Bearer ${key}"},\n    json={"starred": True},\n)\nprint(r.json())`,
      javascript: `await fetch("${base}/api/admin/retained-mails/<RETAINED_MAIL_ID>/star", {\n  method: "PUT",\n  headers: { Authorization: "Bearer ${key}", "Content-Type": "application/json" },\n  body: JSON.stringify({ starred: true }),\n});`,
    }),
  },
  {
    id: 'e2e-automation',
    group: '自动化脚本',
    method: 'SCRIPT',
    path: '创建 → 轮询收件 → 读取 → 清理',
    title: '完整自动化流程示例',
    description: '端到端自动化脚本：创建临时邮箱、等待外部邮件到达、拉取首封邮件并清理邮箱。',
    buildCode: (base, key) => ({
      curl: `#!/bin/bash\nBASE="${base}"\nKEY="${key}"\n\nMB=$(curl -s -X POST "$BASE/api/mailboxes" \\\n  -H "Authorization: Bearer $KEY" \\\n  -H "Content-Type: application/json" -d '{}')\nMB_ID=$(echo "$MB" | python3 -c "import sys,json; print(json.load(sys.stdin)['mailbox']['id'])")\nMB_ADDR=$(echo "$MB" | python3 -c "import sys,json; print(json.load(sys.stdin)['mailbox']['full_address'])")\necho "邮箱: $MB_ADDR ($MB_ID)"\n\nsleep 5\nEMAILS=$(curl -s "$BASE/api/mailboxes/$MB_ID/emails" -H "Authorization: Bearer $KEY")\necho "$EMAILS" | python3 -m json.tool\n\ncurl -s -X DELETE "$BASE/api/mailboxes/$MB_ID" -H "Authorization: Bearer $KEY"`,
      python: `import time, requests\n\nBASE = "${base}"\nHEADERS = {"Authorization": "Bearer ${key}"}\n\nmb = requests.post(f"{BASE}/api/mailboxes", json={}, headers=HEADERS, timeout=10).json()["mailbox"]\nprint("Created:", mb["full_address"])\n\ntime.sleep(5)\nemails = requests.get(f"{BASE}/api/mailboxes/{mb['id']}/emails", headers=HEADERS, timeout=10).json()["data"]\nif emails:\n    detail = requests.get(f"{BASE}/api/mailboxes/{mb['id']}/emails/{emails[0]['id']}", headers=HEADERS, timeout=10).json()\n    print(detail)\n\nrequests.delete(f"{BASE}/api/mailboxes/{mb['id']}", headers=HEADERS, timeout=10)`,
      javascript: `const BASE = "${base}";\nconst headers = { Authorization: "Bearer ${key}", "Content-Type": "application/json" };\n\nconst { mailbox } = await fetch(\`\${BASE}/api/mailboxes\`, { method: "POST", headers, body: "{}" }).then(r => r.json());\nconsole.log("Created:", mailbox.full_address);\n\nawait new Promise(r => setTimeout(r, 5000));\nconst { data } = await fetch(\`\${BASE}/api/mailboxes/\${mailbox.id}/emails\`, { headers }).then(r => r.json());\nif (data[0]) {\n  const detail = await fetch(\`\${BASE}/api/mailboxes/\${mailbox.id}/emails/\${data[0].id}\`, { headers }).then(r => r.json());\n  console.log(detail);\n}\nawait fetch(\`\${BASE}/api/mailboxes/\${mailbox.id}\`, { method: "DELETE", headers });`,
    }),
  },
  {
    id: 'load-test',
    group: '自动化脚本',
    method: 'SCRIPT',
    path: 'wrk / k6 / Locust',
    title: '并发压测示例',
    description: '用于验证高并发注册与创建邮箱吞吐性能的压测脚本示例。',
    buildCode: (base, key) => ({
      curl: `# k6 压测示例（500 并发，持续 30 秒）\ncat > /tmp/test.js << 'EOF'\nimport http from 'k6/http';\nimport { check } from 'k6';\nexport const options = { vus: 500, duration: '30s' };\nexport default function() {\n  const r = http.post('${base}/api/mailboxes', '{}', {\n    headers: { Authorization: 'Bearer ${key}', 'Content-Type': 'application/json' }\n  });\n  check(r, { 'created': res => res.status === 201 });\n}\nEOF\nk6 run /tmp/test.js`,
      python: `# pip install locust\nfrom locust import HttpUser, task, between\n\nclass SimpleMailUser(HttpUser):\n    host = "${base}"\n    wait_time = between(0.01, 0.2)\n\n    @task\n    def create_mailbox(self):\n        self.client.post(\n            "/api/mailboxes",\n            json={},\n            headers={"Authorization": "Bearer ${key}"},\n        )\n# locust -f locustfile.py --headless -u 500 -r 50 -t 30s`,
      javascript: `// k6 script\nimport http from 'k6/http';\nimport { check } from 'k6';\nexport const options = { vus: 500, duration: '30s' };\nexport default function () {\n  const r = http.post('${base}/api/mailboxes', '{}', {\n    headers: { Authorization: 'Bearer ${key}', 'Content-Type': 'application/json' },\n  });\n  check(r, { 'status is 201': (res) => res.status === 201 });\n}`,
    }),
  },
]

export function ApiDocsPage() {
  const { apiKey } = useAuth()
  const navigate = useNavigate()
  const [lang, setLang] = React.useState<CodeLang>('curl')
  const { copiedId, copy } = useCopyFeedback()

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://your-host'
  const displayKey = apiKey || 'YOUR_API_KEY'

  const handleCopy = async (text: string, id: string, label = '已复制到剪贴板') => {
    await copy(text, id, label)
  }

  return (
    <PageShell>
      <PageHeader
        title='API 文档'
        description='查看接口规范与多语言调用示例，所有代码已自动注入当前登录密钥。'
        actions={
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              size='sm'
              variant='outline'
              className='h-8 text-xs'
              onClick={() =>
                handleCopy(
                  buildSimpleMailSkill(baseUrl),
                  'copy-skill',
                  'AI Skill（完整 API 文档）已复制到剪贴板'
                )
              }
            >
              {copiedId === 'copy-skill' ? (
                <Check className='size-3.5 text-success' />
              ) : (
                <Sparkles className='size-3.5 text-primary' />
              )}
              {copiedId === 'copy-skill' ? '已复制 Skill' : '复制 Skill'}
            </Button>
            <Button
              size='sm'
              variant='outline'
              className='h-8 text-xs'
              onClick={() => navigate('/api-keys')}
            >
              <KeyRound className='size-3.5' />
              管理密钥
            </Button>
            <div className='bg-muted inline-flex w-fit items-center rounded-lg p-1'>
              {(['curl', 'python', 'javascript'] as const).map((item) => (
                <button
                  key={item}
                  type='button'
                  onClick={() => setLang(item)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-all ${
                    lang === item
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item === 'curl' ? 'cURL' : item === 'python' ? 'Python' : 'JavaScript'}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {/* Mobile Quick Jump TOC (hidden on lg+ where sticky sidebar TOC is shown) */}
      <div className='lg:hidden'>
        <Select
          onValueChange={(id) => {
            document.getElementById(`ep-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
        >
          <SelectTrigger className='h-9 w-full text-xs'>
            <SelectValue placeholder='快速跳转至接口目录...' />
          </SelectTrigger>
          <SelectContent>
            {ENDPOINT_GROUPS.map((groupName) => {
              const items = ENDPOINTS.filter((ep) => ep.group === groupName)
              if (items.length === 0) return null
              return (
                <SelectGroup key={groupName}>
                  <div className='px-2 py-1 text-[11px] font-medium text-muted-foreground'>
                    {groupName}
                  </div>
                  {items.map((ep) => (
                    <SelectItem key={ep.id} value={ep.id} className='text-xs'>
                      <span className='mr-2 font-mono text-[10px] font-semibold opacity-80'>
                        {ep.method}
                      </span>
                      {ep.title}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )
            })}
          </SelectContent>
        </Select>
      </div>

      {/* Two-Column API Reference */}
      <div className='grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]'>
        <aside className='hidden lg:block'>
          <div className='sticky top-18 max-h-[calc(100vh-8rem)] space-y-4 overflow-y-auto pr-1'>
            {ENDPOINT_GROUPS.map((groupName) => {
              const items = ENDPOINTS.filter((ep) => ep.group === groupName)
              if (items.length === 0) return null
              return (
                <div key={groupName} className='space-y-1'>
                  <div className='px-2 pb-1 text-[11px] font-medium text-muted-foreground'>
                    {groupName}
                  </div>
                  {items.map((ep) => (
                    <a
                      key={ep.id}
                      href={`#ep-${ep.id}`}
                      title={ep.title}
                      className='hover:bg-accent flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors'
                    >
                      <span
                        className={`inline-flex w-13 shrink-0 justify-center rounded border px-1 py-0.5 font-mono text-[10px] font-semibold ${METHOD_STYLE[ep.method]}`}
                      >
                        {ep.method}
                      </span>
                      <span className='min-w-0 truncate text-foreground/90'>{ep.title}</span>
                    </a>
                  ))}
                </div>
              )
            })}
          </div>
        </aside>

        <div className='min-w-0 space-y-4'>
          {ENDPOINTS.map((ep) => {
            const code = ep.buildCode(baseUrl, displayKey)[lang]
            return (
              <Card key={ep.id} id={`ep-${ep.id}`} className='scroll-mt-18 gap-3 overflow-hidden py-4'>
                <CardHeader className='px-4 pb-0 sm:px-5'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='flex min-w-0 flex-wrap items-center gap-2'>
                      <span
                        className={`inline-flex shrink-0 items-center rounded border px-2 py-0.5 font-mono text-xs font-semibold ${METHOD_STYLE[ep.method]}`}
                      >
                        {ep.method}
                      </span>
                      <code className='break-all font-mono text-xs font-medium text-foreground sm:text-sm'>
                        {ep.path}
                      </code>
                      {ep.adminOnly && <Badge variant='warning'>仅管理员</Badge>}
                    </div>
                    <Button
                      size='sm'
                      variant='ghost'
                      className='h-7 shrink-0 px-2 text-xs'
                      onClick={() => handleCopy(code, ep.id)}
                    >
                      {copiedId === ep.id ? (
                        <Check className='size-3.5 text-success' />
                      ) : (
                        <Copy className='size-3.5' />
                      )}
                      复制代码
                    </Button>
                  </div>
                  <CardTitle className='pt-1 text-base'>{ep.title}</CardTitle>
                  <CardDescription>{ep.description}</CardDescription>
                </CardHeader>
                <CardContent className='px-4 sm:px-5'>
                  <div className='bg-[#21222c] text-[#f8f8f2] relative overflow-hidden rounded-lg border border-[#44475a]'>
                    <div className='flex items-center gap-1.5 border-b border-[#44475a]/80 px-3.5 py-2 text-[11px] text-[#9aa7cc]'>
                      <Terminal className='size-3.5 text-[#bd93f9]' />
                      <span>{lang}</span>
                    </div>
                    <pre className='max-w-full overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-[#f8f8f2]'>
                      {code}
                    </pre>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </PageShell>
  )
}
