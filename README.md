# TeamContext

**团队原生 context 协作空间** — 让每个团队成员的 AI 实例（Her）能读写共享项目，取代「坚果云丢文件 + 飞书喊一嗓子 + 手动复制路径」的老流程。

---

## 这是什么

TeamContext 是一套轻量级团队协作系统：

- **每个项目**有 owner、成员、和可追加的 context 内容（进度 / 交付 / 反馈 / 任务说明）
- **权限由数据库强制**（Postgres RLS），不是靠客户端自觉
- **三种入口**：CLI 命令行 / 看板 Web UI / AI 对话（通过 Claude Code skill）
- **通知联动**：写入 context 自动扇出通知给项目成员，支持飞书 webhook

---

## 文件清单

| 文件 | 用途 |
|------|------|
| `SKILL.md` | Claude Code skill 定义（触发词 + 交互流程，供 AI 加载） |
| `teamc.py` | CLI 主程序（Python 标准库，零依赖） |
| `schema.sql` | 数据库 schema（5 表 + RLS 策略 + triggers，可独立部署） |
| `README.md` | 本文件 |

**敏感文件**（不随 zip 分发，本地 0600 权限）：
- `auth.json` — 登录 token
- `team-credentials.local.txt` — 团队成员初始密码

---

## 快速上手

### 1. 安装

只需要 **Python 3.10+**（标准库即可，无需 pip install）。

```bash
# 把 skill 目录放到 Claude Code 的 skills 路径下
cp -r teamcontext ~/.claude/skills/

# 或者只用 CLI
cp teamc.py /usr/local/bin/teamc
chmod +x /usr/local/bin/teamc
```

### 2. 登录

```bash
python3 ~/.claude/skills/teamcontext/teamc.py login --email <你的邮箱> --password <密码>
```

首次登录会自动建立 SSH 隧道连接服务器，写入本地 `auth.json`。

### 3. 常用命令

```bash
# 列出我参与的项目
teamc list

# 查看某个项目的全部 context
teamc read "项目名"

# 写一条进度
teamc write "项目名" update "今天完成了 xxx"

# 写一条交付（会触发 owner review 通知）
teamc write "项目名" deliverable "xxx 已完成，请 review" --title "v0.1 发布"

# 查未读通知
teamc check

# 创建项目
teamc create "新项目" --desc "一句话描述" --ddl 2026-05-30

# 邀请成员
teamc invite "项目名" alias_name
```

**context 类型**：`brief`（任务说明）/ `update`（进度）/ `deliverable`（交付）/ `feedback`（反馈）

---

## 与 Claude Code 集成

如果你用 Claude Code（或任何 Her 实例），TeamContext 可以通过 skill 机制用自然语言操作：

```
你："看下团队在忙什么"
AI：自动执行 teamc list，用人话汇报项目状态

你："把今天的进度写到 Her 项目"
AI：引导你确认内容，执行 teamc write

你："看看三亿最近在做什么"
AI：执行 teamc read，整理关键进展
```

不需要记任何命令语法。skill 定义了 7 个交互流程（list / write / read / create / invite / check / setup），全部通过自然语言触发。

---

## 架构

```
┌──────────────────────────────────────┐
│       团队成员（浏览器 / CLI / AI）     │
└────────────┬─────────────────────────┘
             │ HTTPS / SSH 隧道
             ▼
┌──────────────────────────────────────┐
│  nginx :8443 (TLS)                   │
│  ├─ /           → 静态 SPA           │
│  └─ /rest|auth  → 反代 Kong:8000     │
└────────────┬─────────────────────────┘
             │
┌──────────────────────────────────────┐
│  Supabase (Postgres 15 + RLS)        │
│  ├─ auth (GoTrue)                    │
│  ├─ rest (PostgREST)                 │
│  ├─ db  (行级安全策略)                 │
│  └─ 通知扇出 trigger                  │
└──────────────────────────────────────┘
```

---

## 部署

部署到自己的 VPS（本文以 openclaw 为例）：

### 前置条件
- Docker + Docker Compose
- nginx
- SSH 访问

### 部署步骤

```bash
# 1. 上传 schema 到服务器
scp schema.sql openclaw:/opt/teamcontext/

# 2. SSH 到服务器，启动 Supabase
ssh openclaw
cd /opt/teamcontext/supabase-docker
docker compose up -d

# 3. 导入 schema
docker exec -i supabase-db psql -U postgres < schema.sql

# 4. 配置 nginx（参考 nginx-templates/）
# 5. 创建团队账号
bash /opt/teamcontext/create-team.sh
```

详细部署文档见 `schema.sql` 头部注释。

---

## @alias 机制

在 TeamContext 里，`@alias` 不只是提及——它是一个完整的 share action：

- owner 在正文里 @ 一个非成员 → 系统自动把对方加入项目
- 被 @ 的人收到带完整项目摘要的通知（description + 所有 brief + 最近 5 条进展）
- 对方的 AI 下次 check 时，直接被告知项目全貌

这是 TeamContext 的核心设计：**context 不再靠人肉搬运**。

---

## License

内部项目，暂不开源。
