<div align="center">

<br />

<img src="docs/assets/logo.svg" alt="Simple Mail Logo" width="84" height="84" />

<h1>Simple Mail</h1>

<p>
  <strong>现代化的自托管临时邮箱平台</strong><br />
  单容器开箱即用 · 多账户与域名分组隔离 · 多把受限 API Key · 邮件反追踪 · 收藏永久归档
</p>

<p>
  <a href="https://github.com/LingyeNBird/simplemail/stargazers">
    <img src="https://img.shields.io/github/stars/LingyeNBird/simplemail?style=flat-square&logo=github&color=bd93f9" alt="GitHub Stars" />
  </a>
  <a href="https://github.com/LingyeNBird/simplemail/commits/main">
    <img src="https://img.shields.io/github/last-commit/LingyeNBird/simplemail?style=flat-square&color=50fa7b" alt="Last Commit" />
  </a>
  <a href="https://github.com/LingyeNBird/simplemail">
    <img src="https://img.shields.io/badge/License-MIT-6272a4?style=flat-square" alt="MIT License" />
  </a>
</p>

<p>
  <a href="#界面预览">界面预览</a>
  &nbsp;·&nbsp;
  <a href="#核心特性">核心特性</a>
  &nbsp;·&nbsp;
  <a href="#快速部署">快速部署</a>
  &nbsp;·&nbsp;
  <a href="#多账户与权限模型">多账户与权限</a>
  &nbsp;·&nbsp;
  <a href="#api-与-ai-skill">API 与 AI Skill</a>
  &nbsp;·&nbsp;
  <a href="#致谢与友链">致谢</a>
</p>

</div>

---

## 界面预览

<div align="center">
  <img src="docs/assets/preview-workspace.png" alt="Simple Mail 三栏收件箱工作台" width="100%" />
  <p><sub>三栏渐进式收件箱工作台（Dracula 深色主题）— 自动识别验证码、倒计时进度条、常驻续期/永久固定与反追踪盾牌</sub></p>
</div>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/preview-overview.png" alt="Simple Mail 概览仪表盘" width="100%" />
      <br />
      <sub><strong>概览仪表盘</strong> — 邮箱状态分布、域名池健康度与反追踪状态</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/preview-accounts.png" alt="Simple Mail 多账户与域名分组授权" width="100%" />
      <br />
      <sub><strong>多账户与域名授权</strong> — 分组白名单、配额控制、代建邮箱与多密钥管理</sub>
    </td>
  </tr>
</table>

---

## 核心特性

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>📬 现代化收件工作台</h3>
      <ul>
        <li><strong>渐进式三栏 + 手机端翻页栈</strong>：桌面端按需展开 1→2→3 栏，移动端支持 iOS 风格三层左右推拉翻页。</li>
        <li><strong>生命周期可视化</strong>：倒计时进度条、常驻续期（支持未过期顺延与一键设为 <code>∞ 永久固定</code>）、邮箱自定义备注。</li>
        <li><strong>验证码自动提取</strong>：自动识别 4–8 位验证码并一键复制，支持右键菜单快捷操作与页面 Keep-Alive 状态缓存。</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ 隐私反追踪与永久收藏</h3>
      <ul>
        <li><strong>全站邮件反追踪</strong>：纯前端阻断 1×1 追踪像素、远程图片与外链 CSS，自动净化 <code>utm_* / fbclid / gclid</code> 参数并采用严格 iframe 沙箱隔离。</li>
        <li><strong>独立收藏邮件归档</strong>：支持收藏普通邮箱与留存邮件，拥有独立「收藏邮件」汇总页；<strong>即使原邮箱过期或删除，收藏内容仍完整保留</strong>。</li>
        <li><strong>统一阅读器</strong>：支持 HTML / 纯文本 / 原始 MIME 报文 / 元数据统计四视图切换。</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>👥 多账户 RBAC 与域名分组</h3>
      <ul>
        <li><strong>域名分组授权</strong>：内置默认「公共池」与自定义分组，支持按组或单域授权，未勾选即对普通用户完全隐身；用户自提交域名自动归属本人私有。</li>
        <li><strong>多管理员 + 细粒度配额</strong>：支持多名管理员（防自锁与防清空最后一位管理员），支持冻结/有效期、活跃上限（<code>0</code>=禁自建）、固定上限、独立限速与管理员代建指定邮箱。</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🔑 多 API Key 与 AI Agent 友好</h3>
      <ul>
        <li><strong>多把独立密钥</strong>：单账号可签发多把 API Key，独立配置 <code>读写 / 仅只读</code>、<code>限定域名子集</code> 与自动过期时间，随时单独吊销。</li>
        <li><strong>一键复制 AI Skill</strong>：API 文档页内置「复制 Skill」按钮，直接复制标准 <code>SKILL.md</code> 给 Claude Code / Cursor / Codex / Antigravity 等 AI 自动化接码。</li>
        <li><strong>Cloudflare 自动化</strong>：支持通过 CF API 一键创建/清理子域名 MX 解析，后台自动轮询验证。</li>
      </ul>
    </td>
  </tr>
</table>

---

## 系统架构

整个平台打包在**单个 Docker 容器**内运行，数据持久化仅依赖单个 SQLite 文件（无需外部 PostgreSQL 或 Redis）：

```mermaid
flowchart LR
    Client["浏览器 / API 客户端 / AI Agent"] -->|":80 → 8080"| Nginx["Nginx<br/>静态前端 + 反向代理"]
    SMTP["外部发件服务器"] -->|":25 SMTP"| Postfix["Postfix + mail-receiver.py"]

    Nginx -->|"/ (React 19 SPA)"| Dist["frontend/dist"]
    Nginx -->|"/api/* · /public/* · /health"| GoAPI["Go API Server<br/>127.0.0.1:8081"]
    Postfix -->|"/internal/deliver"| GoAPI

    GoAPI <--> DB[("SQLite<br/>/data/tempmail.db")]
    Sync["sync-domains.sh"] -.->|"定时同步激活域名"| Postfix
    Sync -.->|"/internal/virtual-domains"| GoAPI
```

| 端口 | 组件 | 说明 |
| --- | --- | --- |
| `80`（宿主机）→ `8080` | **Nginx** | 托管 React 19 前端静态产物（Gzip + SPA 路由）并反代 API |
| `127.0.0.1:8081` | **Go API** | 仅容器内监听，负责鉴权、RBAC、配额、收发与后台轮询 |
| `25`（宿主机）→ `25` | **Postfix** | 接收外部 SMTP 来信，匹配邮箱或进入留存邮件 |

---

## 快速部署

### 前置条件

- Docker `20.10+` & Docker Compose `v2+`
- 具备公网 IP 且开放 `25` 端口（收信）和 `80` 端口（Web / API）的服务器

### 1. 拉取代码并配置环境变量

```bash
git clone https://github.com/LingyeNBird/simplemail.git
cd simplemail
cp .env.example .env
```

编辑 `.env`，填写服务器公网 IP 与邮件主机名：

```dotenv
SMTP_SERVER_IP=1.2.3.4
SMTP_HOSTNAME=mail.yourdomain.com
API_DB_PATH=/data/tempmail.db
API_RATE_LIMIT=500
API_RATE_WINDOW=60
```

### 2. 一键构建并启动

```bash
docker compose up -d --build
```

首次启动会自动初始化 SQLite 数据库、生成默认管理员账号与主密钥，并写入 `./data/admin.key`。

### 3. 获取管理员 API Key 并登录

```bash
cat data/admin.key
```

浏览器打开 `http://<你的服务器IP>`，粘贴 `ADMIN_API_KEY` 即可登录管理后台。

> [!TIP]
> **老版本无缝升级**：直接执行 `git pull origin main && docker compose up -d --build`。启动时数据库迁移全部幂等执行——老域名与老账号会自动归入默认「公共池」，原有单 Key 自动迁移为主密钥，历史收藏邮件自动同步至独立归档表，零数据丢失。

---

## 多账户与权限模型

系统采用**白名单 + 交集收敛**设计，保证模型简单清晰、无隐式越权：

```text
账号可见/可用域名 = (已授权域名分组 ∪ 额外指定单域名 ∪ 本人提交的私有域名)
最终生效域名范围   = 账号可见域名 ∩ 当前 API Key 限定的域名子集
```

| 能力维度 | 说明 |
| --- | --- |
| **域名分组** | 管理员在「域名池与接入 → 域名分组」中管理分组；未放入任何分组的域名自动为私有 |
| **配额控制** | 活跃邮箱上限（`0` = 禁止自建）、永久固定上限（`0` = 禁止固定）、独立请求限速、是否允许自提域名 |
| **管理员代建** | 即使某账号设为禁止自建（上限 `0`），管理员仍可在账号抽屉中为其代建/指定固定邮箱 |
| **多把 API Key** | 每把密钥独立设置 `read_write / read_only`、域名子集与到期时间，支持随时单把吊销 |
| **多管理员安全** | 支持多位管理员协作，内置防自锁保护（无法冻结/降级/删除自己，且不允许清空最后一名活跃管理员） |

---

## 域名接入与 DNS 配置

### 方式一：DNS 手动配置（自动 MX 轮询验证）

在域名 DNS 控制台添加以下记录，提交后后台每 **30 秒**自动检测，生效即激活（已激活域名每 **6 小时**自动健康复检）：

| 类型 | 主机记录 | 记录值 | 优先级 |
| --- | --- | --- | --- |
| `MX` | `@`（或子域前缀） | `mail.yourdomain.com` | `10` |
| `A` | `mail`（若未共用已有主机名） | `<服务器公网 IP>` | — |
| `TXT` | `@` | `v=spf1 ip4:<服务器公网 IP> ~all` | — |

### 方式二：Cloudflare 一键自动部署

在「管理后台 → 系统设置 → SMTP 与 Cloudflare」中填入具备 `Zone:DNS:Edit` 权限的 Cloudflare API Token，即可在「域名池与接入」页一键创建或批量清理子域名 MX 解析。

---

## API 与 AI Skill

所有受保护接口支持 `Authorization: Bearer <API_KEY>`（推荐）或 `?api_key=<API_KEY>` 鉴权。

### 快速接码示例

```bash
BASE="http://<你的服务器IP>"
KEY="tm_xxxxxxxxxxxx"

# 1. 随机创建临时邮箱（也可指定 {"address":"demo","domain":"mail.yourdomain.com","remark":"测试"}）
MB=$(curl -s -X POST "$BASE/api/mailboxes" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -d '{}')
MB_ID=$(echo "$MB" | jq -r '.mailbox.id')
echo "邮箱地址: $(echo "$MB" | jq -r '.mailbox.full_address')"

# 2. 轮询收件列表
curl -s "$BASE/api/mailboxes/$MB_ID/emails" -H "Authorization: Bearer $KEY" | jq '.data'

# 3. 延长有效期（支持未过期顺延与已过期恢复）或设为永久固定
curl -s -X PUT "$BASE/api/mailboxes/$MB_ID/renew" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{"minutes":30}'
```

> [!NOTE]
> **给 AI Agent 使用**：登录 Web 端后打开 **「API 文档」** 页面，点击右上角 **「复制 Skill」** 即可一键复制包含完整接口规范的 `SKILL.md`，直接交给 Claude Code / Cursor / Codex / Antigravity 等智能体使用。

<details>
<summary><strong>点击展开完整 REST API 路由清单</strong></summary>

#### 公开接口
- `GET /health` — 健康检查
- `GET /public/settings` — 站点公开配置（标题、公告、注册开关、反追踪开关）
- `GET /public/stats` — 平台统计指标
- `POST /public/register` — 公开自助注册

#### 账号与多密钥
- `GET /api/me` — 当前账号信息、配额与当前密钥元数据
- `GET /api/keys` / `POST /api/keys` / `DELETE /api/keys/:key_id` — 自助管理多把 API Key

#### 临时邮箱、收件与收藏归档
- `POST /api/mailboxes` / `GET /api/mailboxes` / `DELETE /api/mailboxes/:id` — 创建、列表、删除邮箱
- `PUT /api/mailboxes/:id/renew` — 延长未过期邮箱或恢复已过期邮箱（1–1440 分钟）
- `PUT /api/mailboxes/:id/pin` — 设为永久固定 / 取消永久
- `PUT /api/mailboxes/:id/remark` — 设置或清空邮箱备注
- `GET /api/mailboxes/:id/emails` / `GET /api/mailboxes/:id/emails/:email_id` / `DELETE /api/mailboxes/:id/emails/:email_id` — 收件列表、详情与删除
- `PUT /api/mailboxes/:id/emails/:email_id/star` — 收藏 / 取消收藏邮件
- `GET /api/starred-emails` / `GET /api/starred-emails/:id` / `DELETE /api/starred-emails/:id` — 跨邮箱收藏汇总（邮箱删除后保留）

#### 域名池
- `GET /api/domains` / `GET /api/domains/:id/status` / `POST /api/domains/submit` / `GET /api/stats`

#### 管理员接口（`/api/admin/*`，需管理员 + 读写密钥）
- **账户与代建**：`GET/POST /accounts`、`PUT/DELETE /accounts/:id`、`GET/POST/DELETE /accounts/:id/mailboxes*`、`GET/POST/DELETE /accounts/:id/keys*`
- **域名分组**：`GET/POST /domain-groups`、`PUT/DELETE /domain-groups/:id`、`PUT /domains/:id/groups`
- **域名与 CF**：`POST /domains`、`POST /domains/mx-import`、`POST /domains/mx-register`、`POST /domains/cf-create`、`PUT /domains/:id/toggle`、`PUT /domains/:id/hostname`、`DELETE /domains/:id`、`DELETE /domains/:id/cf`、`PUT /domains/batch/*`
- **留存邮件与设置**：`GET /retained-mails`、`GET /retained-mails/:id`、`PUT /retained-mails/:id/star`、`DELETE /retained-mails/:id`、`GET/PUT /settings`

</details>

---

## 环境变量与本地开发

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SMTP_SERVER_IP` | *(必填)* | 服务器公网 IP，用于 MX 验证与 SPF 指引 |
| `SMTP_HOSTNAME` | *(推荐)* | 邮件服务器主机名（如 `mail.yourdomain.com`） |
| `API_DB_PATH` | `/data/tempmail.db` | SQLite 数据库文件路径 |
| `API_RATE_LIMIT` | `500` | 全站默认单窗口最大请求数（可按账号单独覆盖） |
| `API_RATE_WINDOW` | `60` | 限流时间窗口（秒） |

<details>
<summary><strong>点击展开项目目录结构与本地前端演示模式</strong></summary>

```bash
# 本地启动前端开发服务器（无后端时支持一键进入内置「本地演示模式」）
cd frontend
pnpm install
pnpm dev
```

```text
simplemail/
├── api/                    # Go 1.23 + Gin 后端服务
│   ├── main.go             # 路由注册、过期清理、MX 轮询与内部投递
│   ├── config/             # 环境变量与配置加载
│   ├── handler/            # 账户、密钥、域名、分组、邮箱、邮件、收藏、留存、设置处理器
│   ├── middleware/         # 多密钥认证、只读拦截、管理员鉴权、按账号限流
│   ├── model/              # 数据模型与请求响应体
│   ├── store/              # SQLite 存储、幂等迁移、RBAC 与收藏归档层
│   └── cf/                 # Cloudflare DNS API 客户端
├── frontend/               # React 19 + TypeScript + Vite 6 + Tailwind v4 + shadcn/ui
├── docs/assets/            # 品牌 Logo SVG 与 README 界面预览图
├── nginx/                  # 静态资源托管与 API 反向代理配置
├── postfix/                # Postfix 配置、来信投递脚本与域名同步守护脚本
├── Dockerfile              # 多阶段单容器构建（Go + Node 并行构建）
├── docker-compose.yml      # 生产一键部署编排
└── supervisord.conf        # 容器内进程管理
```

</details>

---

## 致谢与友链

本项目基于原作者优秀的开源项目进行深度重构与功能扩展，特此致谢：

- **原项目仓库**：[123nhh/tempmail](https://github.com/123nhh/tempmail)
- **社区原贴**：[Linux.do 原贴讨论](https://linux.do/t/topic/1667604/90) · [Linux.do](https://linux.do)

## 许可证

本项目遵循 [MIT License](https://opensource.org/licenses/MIT) 开源协议。
