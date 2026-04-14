#!/usr/bin/env python3
"""
TeamContext CLI - Phase 1 MVP

通过云端 Supabase (PostgREST + GoTrue) 读写团队 context。
零依赖:只用 Python 标准库。

用法:
    teamc login [--email X --password Y]
    teamc list
    teamc create "项目名" [--desc "..."] [--ddl 2026-04-30]
    teamc write <project> <type> "内容" [--title "..."]
    teamc read <project>
    teamc check
"""

import argparse
import getpass
import json
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# ============================================================================
# 常量
# ============================================================================

SKILL_DIR = Path(__file__).resolve().parent
CONFIG_PATH = SKILL_DIR / "auth.json"
DEFAULT_SERVER = "http://127.0.0.1:8000"
DEFAULT_TUNNEL_HOST = "openclaw"
DEFAULT_REMOTE_ENV = "/opt/teamcontext/supabase-docker/.env"

CONTEXT_TYPES = ("brief", "update", "deliverable", "feedback")


# ============================================================================
# 配置
# ============================================================================

def load_config():
    if not CONFIG_PATH.exists():
        return None
    with open(CONFIG_PATH, encoding="utf-8") as f:
        return json.load(f)


def save_config(cfg):
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
    os.chmod(CONFIG_PATH, 0o600)


def fetch_anon_key_from_remote(tunnel_host=DEFAULT_TUNNEL_HOST, remote_env=DEFAULT_REMOTE_ENV):
    """通过 ssh 拉取服务器 .env 里的 ANON_KEY。"""
    try:
        result = subprocess.run(
            ["ssh", tunnel_host, f"grep ^ANON_KEY= {remote_env} | cut -d= -f2"],
            capture_output=True,
            text=True,
            check=True,
            timeout=15,
        )
        return result.stdout.strip()
    except subprocess.CalledProcessError as e:
        eprint(f"  ✗ 拉取 anon_key 失败: {e.stderr.strip()}")
        sys.exit(1)
    except subprocess.TimeoutExpired:
        eprint("  ✗ 拉取 anon_key 超时")
        sys.exit(1)


# ============================================================================
# SSH 隧道(自动管理)
# ============================================================================

def is_port_open(host, port, timeout=1.0):
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(timeout)
    try:
        sock.connect((host, port))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def ensure_tunnel(server_url, tunnel_host=DEFAULT_TUNNEL_HOST):
    parsed = urllib.parse.urlparse(server_url)
    host = parsed.hostname or "127.0.0.1"
    port = parsed.port or (443 if parsed.scheme == "https" else 80)

    # 公网服务器,不需要隧道
    if host not in ("127.0.0.1", "localhost"):
        return

    if is_port_open(host, port):
        return

    eprint(f"  ⓘ 隧道未就绪,正通过 {tunnel_host} 建立 (-fNL {port}:127.0.0.1:{port})...")
    try:
        subprocess.run(
            ["ssh", "-fNL", f"{port}:127.0.0.1:{port}", tunnel_host],
            check=True,
            stderr=subprocess.PIPE,
            timeout=15,
        )
    except subprocess.CalledProcessError as e:
        eprint(f"  ✗ SSH 隧道建立失败: {e.stderr.decode().strip()}")
        sys.exit(1)
    except subprocess.TimeoutExpired:
        eprint("  ✗ SSH 隧道命令超时")
        sys.exit(1)

    # 等待端口就绪
    for _ in range(20):
        if is_port_open(host, port):
            eprint(f"  ✓ 隧道就绪 ({host}:{port})")
            return
        time.sleep(0.25)
    eprint(f"  ✗ 隧道建立后端口仍不可达 ({host}:{port})")
    sys.exit(1)


# ============================================================================
# HTTP 客户端
# ============================================================================

class TCClient:
    def __init__(self, cfg):
        self.cfg = cfg
        self.server = cfg["server"].rstrip("/")
        self.anon_key = cfg["anon_key"]
        self.access_token = cfg.get("auth", {}).get("access_token")

    def _request(self, method, path, data=None, params=None, use_user_token=True):
        url = self.server + path
        if params:
            url += "?" + urllib.parse.urlencode(params)

        headers = {
            "apikey": self.anon_key,
            "Content-Type": "application/json",
        }
        if self.access_token and use_user_token:
            headers["Authorization"] = f"Bearer {self.access_token}"
        if method in ("POST", "PATCH"):
            headers["Prefer"] = "return=representation"

        body = json.dumps(data, ensure_ascii=False).encode("utf-8") if data is not None else None
        req = urllib.request.Request(url, data=body, headers=headers, method=method)

        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            try:
                err_body = json.loads(e.read().decode("utf-8"))
            except Exception:
                err_body = {"message": str(e)}
            return e.code, err_body
        except urllib.error.URLError as e:
            eprint(f"  ✗ 网络错误: {e.reason}")
            sys.exit(1)

    # PostgREST
    def rest_get(self, table, params=None):
        return self._request("GET", f"/rest/v1/{table}", params=params)

    def rest_post(self, table, data):
        return self._request("POST", f"/rest/v1/{table}", data=data)

    def rest_patch(self, table, params, data):
        return self._request("PATCH", f"/rest/v1/{table}", data=data, params=params)

    # GoTrue
    def auth_login(self, email, password):
        url = self.server + "/auth/v1/token?grant_type=password"
        body = json.dumps({"email": email, "password": password}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            method="POST",
            headers={"apikey": self.anon_key, "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            try:
                err_body = json.loads(e.read().decode("utf-8"))
            except Exception:
                err_body = {"message": str(e)}
            return e.code, err_body


# ============================================================================
# 工具函数
# ============================================================================

def eprint(*args, **kwargs):
    print(*args, file=sys.stderr, **kwargs)


def require_auth():
    """鉴权:auto-refresh → auto-login → 手动登录(兜底)

    优先级:
    1. token 还有 >5 min → 直接用
    2. token 过期或快过期 → 用 refresh_token 自动续(~200ms)
    3. refresh 失败 → 用缓存的邮箱密码自动重新 login(~500ms)
    4. 都失败 → 提示用户手动 teamc login
    """
    cfg = load_config()
    if not cfg or not cfg.get("auth", {}).get("access_token"):
        eprint("✗ 未登录。先跑: teamc login")
        sys.exit(1)

    expires = cfg["auth"].get("expires_at", 0)

    # 还有 5 分钟以上有效期 → 直接用
    if expires > time.time() + 300:
        ensure_tunnel(cfg["server"])
        return cfg

    # token 过期或快过期 → 自动续期
    ensure_tunnel(cfg["server"])

    # 尝试 1:refresh_token
    refresh_token = cfg["auth"].get("refresh_token")
    if refresh_token:
        try:
            new_cfg = _auto_refresh(cfg, refresh_token)
            if new_cfg:
                eprint("  ⓘ token 自动续期成功")
                return new_cfg
        except Exception:
            pass

    # 尝试 2:缓存的邮箱密码
    email = cfg.get("user", {}).get("email")
    cached_pw = cfg.get("_cached_password")
    if email and cached_pw:
        try:
            new_cfg = _auto_login(cfg, email, cached_pw)
            if new_cfg:
                eprint("  ⓘ token 过期,已用缓存凭证自动重新登录")
                return new_cfg
        except Exception:
            pass

    eprint("✗ Token 已过期且自动续期失败。重新登录: teamc login")
    sys.exit(1)


def _auto_refresh(cfg, refresh_token):
    """用 refresh_token 拿新 access_token(GoTrue grant_type=refresh_token)"""
    url = cfg["server"].rstrip("/") + "/auth/v1/token?grant_type=refresh_token"
    body = json.dumps({"refresh_token": refresh_token}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "apikey": cfg["anon_key"],
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError:
        return None

    cfg["auth"]["access_token"] = data["access_token"]
    cfg["auth"]["refresh_token"] = data.get("refresh_token", refresh_token)
    cfg["auth"]["expires_at"] = int(time.time()) + data.get("expires_in", 3600)
    save_config(cfg)
    return cfg


def _auto_login(cfg, email, password):
    """用缓存的邮箱密码重新登录"""
    client = TCClient(cfg)
    code, resp = client.auth_login(email, password)
    if code != 200:
        return None
    cfg["auth"]["access_token"] = resp["access_token"]
    cfg["auth"]["refresh_token"] = resp.get("refresh_token")
    cfg["auth"]["expires_at"] = int(time.time()) + resp.get("expires_in", 3600)
    save_config(cfg)
    return cfg


def resolve_project(client, identifier):
    """通过完整 UUID 或 name 精确匹配找项目。"""
    select = "id,name,status,deadline,description,owner_id"

    # 完整 UUID 优先
    if len(identifier) == 36 and identifier.count("-") == 4:
        code, projects = client.rest_get(
            "projects",
            params={"id": f"eq.{identifier}", "select": select},
        )
        if code == 200 and projects:
            return projects[0]

    # name 精确匹配
    code, projects = client.rest_get(
        "projects",
        params={"name": f"eq.{identifier}", "select": select},
    )
    if code == 200 and projects:
        return projects[0]

    return None


def fmt_ts(iso_string):
    return iso_string[:19].replace("T", " ") if iso_string else "?"


# ============================================================================
# 命令实现
# ============================================================================

def cmd_login(args):
    """初始化登录,生成 auth.json。"""
    print("==> TeamContext 登录")

    server = (args.server or DEFAULT_SERVER).strip()

    if args.email and args.password:
        email = args.email
        password = args.password
        print(f"  Server: {server}")
        print(f"  Email:  {email}")
    else:
        prompt_server = input(f"  Server [{server}]: ").strip()
        if prompt_server:
            server = prompt_server
        email = (args.email or input("  Email: ")).strip()
        password = args.password or getpass.getpass("  Password: ")

    print(f"  ⓘ 拉取 anon_key from {DEFAULT_TUNNEL_HOST}...")
    anon_key = fetch_anon_key_from_remote()
    print("  ✓ anon_key 已拉取")

    ensure_tunnel(server)

    tmp_cfg = {"server": server, "anon_key": anon_key}
    client = TCClient(tmp_cfg)
    code, resp = client.auth_login(email, password)
    if code != 200:
        msg = resp.get("error_description") or resp.get("msg") or resp.get("message") or str(resp)
        eprint(f"  ✗ 登录失败 ({code}): {msg}")
        sys.exit(1)

    user = resp.get("user", {})
    user_meta = user.get("user_metadata", {}) or {}
    cfg = {
        "server": server,
        "anon_key": anon_key,
        "user": {
            "id": user.get("id"),
            "email": user.get("email"),
            "name": user_meta.get("name"),
            "alias": user_meta.get("alias"),
        },
        "auth": {
            "access_token": resp["access_token"],
            "refresh_token": resp.get("refresh_token"),
            "expires_at": int(time.time()) + resp.get("expires_in", 3600),
        },
        # 缓存密码:用于 refresh_token 失效后自动重新登录(0600 保护)
        "_cached_password": password,
    }
    save_config(cfg)
    print(f"  ✓ 已登录: {cfg['user']['name']} ({cfg['user']['alias']})")
    print(f"  ✓ 配置写入 {CONFIG_PATH}")
    print(f"  ✓ token 有效期 {resp.get('expires_in', 3600) // 3600}h,过期自动续期")


def cmd_list(args):
    cfg = require_auth()
    client = TCClient(cfg)
    code, projects = client.rest_get(
        "projects",
        params={
            "select": "id,name,status,deadline,description,created_at",
            "status": "eq.active",
            "order": "created_at.desc",
        },
    )
    if code != 200:
        eprint(f"✗ {projects}")
        sys.exit(1)

    if not projects:
        print("(没有活跃项目)")
        return

    print(f"==> 我参与的活跃项目 ({len(projects)})")
    for p in projects:
        ddl = f"  ddl: {p['deadline']}" if p.get("deadline") else ""
        print(f"  [{p['status']}] {p['name']}{ddl}")
        print(f"    id: {p['id']}")
        if p.get("description"):
            print(f"    {p['description']}")


def cmd_create(args):
    cfg = require_auth()
    client = TCClient(cfg)
    data = {
        "name": args.name,
        "owner_id": cfg["user"]["id"],
    }
    if args.desc:
        data["description"] = args.desc
    if args.ddl:
        data["deadline"] = args.ddl

    code, resp = client.rest_post("projects", data=data)
    if code != 201:
        eprint(f"✗ 创建失败 ({code}): {resp}")
        sys.exit(1)

    project = resp[0] if isinstance(resp, list) else resp
    print(f"✓ 已创建项目: {project['name']}")
    print(f"  id: {project['id']}")
    if project.get("deadline"):
        print(f"  ddl: {project['deadline']}")


def cmd_write(args):
    cfg = require_auth()
    client = TCClient(cfg)

    project = resolve_project(client, args.project)
    if not project:
        eprint(f"✗ 找不到项目: {args.project}")
        sys.exit(1)

    data = {
        "project_id": project["id"],
        "author_id": cfg["user"]["id"],
        "type": args.type,
        "content": args.content,
    }
    if args.title:
        data["title"] = args.title

    code, resp = client.rest_post("context_items", data=data)
    if code != 201:
        eprint(f"✗ 写入失败 ({code}): {resp}")
        sys.exit(1)

    item = resp[0] if isinstance(resp, list) else resp
    print(f"✓ 已写入 [{item['type']}] → {project['name']}")
    print(f"  id: {item['id']}")


def cmd_read(args):
    cfg = require_auth()
    client = TCClient(cfg)

    project = resolve_project(client, args.project)
    if not project:
        eprint(f"✗ 找不到项目: {args.project}")
        sys.exit(1)

    # 取 context_items + 关联 author profile
    code, items = client.rest_get(
        "context_items",
        params={
            "project_id": f"eq.{project['id']}",
            "select": "id,type,title,content,created_at,profiles!author_id(name,alias)",
            "order": "created_at.asc",
        },
    )
    if code != 200:
        eprint(f"✗ 读取失败: {items}")
        sys.exit(1)

    ddl = project.get("deadline") or "-"
    print(f"==> {project['name']} ({project['status']}, ddl: {ddl})")
    if project.get("description"):
        print(f"    {project['description']}")
    print(f"    id: {project['id']}")
    print("─" * 60)

    if not items:
        print("    (空)")
        return

    for item in items:
        author = item.get("profiles") or {}
        author_name = author.get("name", "?")
        title = f" - {item['title']}" if item.get("title") else ""
        print(f"  [{fmt_ts(item['created_at'])}] {item['type']} by {author_name}{title}")
        for line in item["content"].split("\n"):
            print(f"    {line}")
        print()


def cmd_check(args):
    cfg = require_auth()
    client = TCClient(cfg)
    code, items = client.rest_get(
        "notifications",
        params={
            "read": "eq.false",
            "select": "id,type,title,body,created_at,project_id,payload",
            "order": "created_at.desc",
        },
    )
    if code != 200:
        eprint(f"✗ {items}")
        sys.exit(1)

    if not items:
        print("✓ 没有未读通知")
        return

    # 分组显示(invite 最醒目,mention 次之,其他最后)
    def sort_key(n):
        priority = {"invite": 0, "mention": 1, "delivered": 2, "update": 3}
        return priority.get(n["type"], 9)

    items.sort(key=sort_key)

    print(f"==> 未读通知 ({len(items)})")
    for n in items:
        icon = {
            "invite": "📬",
            "mention": "📣",
            "delivered": "📦",
            "update": "📝",
            "feedback": "💬",
            "deadline": "⏰",
        }.get(n["type"], "•")
        print(f"\n  {icon} [{fmt_ts(n['created_at'])}] {n['type']}")
        print(f"     {n['title']}")
        if n.get("body"):
            # 对 invite 通知 body 可能很长(带项目摘要),显示前 500 字
            body = n["body"]
            if len(body) > 500:
                body = body[:500] + "\n     ..."
            indented = "\n".join(f"     {line}" for line in body.split("\n"))
            print(indented)


def cmd_invite(args):
    """邀请用户加入项目(仅 owner 可操作)

    机制:本命令写一条 type='brief' 的 context_item,内容里 @alias。
    后端 trigger 检测到 @alias 是非成员 + author 是 owner → 自动 INSERT 成员
    + 生成 type='invite' 通知,body 带完整项目摘要(description + 所有 brief
    + 最近 5 条进展)。被邀请者的 Her 下次 `teamc check` 时就能看到。
    """
    cfg = require_auth()
    client = TCClient(cfg)

    project = resolve_project(client, args.project)
    if not project:
        eprint(f"✗ 找不到项目: {args.project}")
        sys.exit(1)

    if project["owner_id"] != cfg["user"]["id"]:
        eprint("✗ 只有项目 owner 可以邀请新成员")
        eprint(f"  项目 owner 是: {project['owner_id']}")
        eprint(f"  你是:         {cfg['user']['id']}")
        sys.exit(1)

    # 查找目标 profile by alias
    alias = args.alias.lstrip("@")
    code, profiles = client.rest_get(
        "profiles",
        params={
            "alias": f"eq.{alias}",
            "select": "id,name,alias,her_instance_id",
            "limit": "1",
        },
    )
    if code != 200 or not profiles:
        eprint(f"✗ 找不到 alias = @{alias} 的用户")
        sys.exit(1)
    target = profiles[0]

    if target["id"] == cfg["user"]["id"]:
        eprint("✗ 不能邀请自己(你已经是 owner)")
        sys.exit(1)

    # 检查是否已经是成员
    code, existing = client.rest_get(
        "project_members",
        params={
            "project_id": f"eq.{project['id']}",
            "user_id": f"eq.{target['id']}",
            "limit": "1",
        },
    )
    if code == 200 and existing:
        print(
            f"ⓘ {target['name']} (@{target['alias']}) 已经是项目成员,无需重复邀请"
        )
        return

    # 写一条 brief 触发 trigger auto-invite + 推送带摘要的通知
    welcome_msg = (
        args.message or "欢迎加入项目!请先看置顶的任务说明,然后开始你的工作区。"
    )
    content = f"@{target['alias']} {welcome_msg}"
    title = f"邀请 @{target['alias']} 加入"

    code, resp = client.rest_post(
        "context_items",
        data={
            "project_id": project["id"],
            "author_id": cfg["user"]["id"],
            "type": "brief",
            "title": title,
            "content": content,
        },
    )
    if code != 201:
        eprint(f"✗ 邀请失败 ({code}): {resp}")
        sys.exit(1)

    print(f"✓ 已邀请 {target['name']} (@{target['alias']}) 加入项目")
    print(f"  项目: {project['name']}")
    if target.get("her_instance_id"):
        print(f"  Her 实例: {target['her_instance_id']}")
    print()
    print("  系统已自动:")
    print(f"    1. 把 @{target['alias']} 加入项目 members(collaborator)")
    print("    2. 生成 invite 通知,body 包含完整项目摘要")
    print("    3. 对方的 Her 下次 teamc check 会看到项目全貌")


# ============================================================================
# main
# ============================================================================

def build_parser():
    parser = argparse.ArgumentParser(
        prog="teamc",
        description=(
            "TeamContext CLI — 团队原生 context 协作空间\n"
            "\n"
            "本 CLI 面向 Her skill 调用,Claude 会根据用户自然语言引导使用。\n"
            "用户一般不需要直接记命令,和 Her 说「写个进度到 X」即可。\n"
            "\n"
            "详细交互流程参见: ~/.claude/skills/teamcontext/SKILL.md"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    sub = parser.add_subparsers(dest="cmd", required=True, metavar="command")

    # ---- login ----
    p_login = sub.add_parser(
        "login",
        help="登录账号",
        description=(
            "用邮箱密码登录 TeamContext 云端,拿到 JWT 存到 auth.json(0600)。\n"
            "默认通过 SSH 隧道(openclaw)访问,公网上线后走 https://teamcontext.herear.cn:8443。\n"
            "\n"
            "示例:\n"
            "  teamc login\n"
            "  teamc login --email qi@teamcontext.local --password xxx"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p_login.add_argument("--server", help=f"服务器地址(默认 {DEFAULT_SERVER})")
    p_login.add_argument("--email", help="邮箱(交互式时可省略)")
    p_login.add_argument("--password", help="密码(交互式时可省略)")

    # ---- list ----
    sub.add_parser(
        "list",
        help="列出我参与的活跃项目",
        description=(
            "显示当前用户作为 owner 或 collaborator 参与的所有 active 项目。\n"
            "每个项目显示 name / id / deadline / description。"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    # ---- create ----
    p_create = sub.add_parser(
        "create",
        help="创建新项目",
        description=(
            "创建一个新项目。创建者自动成为 owner。\n"
            "系统会自动把 owner 加入 project_members,不需要额外操作。\n"
            "\n"
            "示例:\n"
            "  teamc create \"College W17 课件冲刺\" --desc \"三幕拼接\" --ddl 2026-04-25"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p_create.add_argument("name", help="项目名(中英文皆可)")
    p_create.add_argument("--desc", help="项目描述(可选)")
    p_create.add_argument("--ddl", help="deadline,格式 YYYY-MM-DD")

    # ---- write ----
    p_write = sub.add_parser(
        "write",
        help="写一条 context 到项目",
        description=(
            "向指定项目写入一条 context_item。\n"
            "\n"
            "type 选一个:\n"
            "  brief       — 任务说明(通常只有 owner 写)\n"
            "  update      — 进度更新(日常最常用)\n"
            "  deliverable — 交付物(完成后提交,触发 owner 的待 review 通知)\n"
            "  feedback    — 反馈(owner 对交付物的评论)\n"
            "\n"
            "正文里可以 @alias 提及成员:\n"
            "  - 提及已有成员 → 生成 mention 通知\n"
            "  - owner 提及非成员 → 自动 auto-invite + 发带项目摘要的邀请通知\n"
            "\n"
            "示例:\n"
            "  teamc write \"RLS 验证项目\" update \"完成了幕5的修订\" --title \"Day3 进展\"\n"
            "  teamc write \"RLS 验证项目\" update \"@qi 这版配色你看一下\""
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p_write.add_argument("project", help="项目 UUID 或精确 name")
    p_write.add_argument(
        "type",
        choices=CONTEXT_TYPES,
        help="brief / update / deliverable / feedback",
    )
    p_write.add_argument("content", help="正文(支持 @alias 提及)")
    p_write.add_argument("--title", help="可选标题")

    # ---- read ----
    p_read = sub.add_parser(
        "read",
        help="读取项目的所有 context",
        description=(
            "按时间顺序显示项目内的所有 brief / update / deliverable / feedback。\n"
            "\n"
            "示例:\n"
            "  teamc read \"RLS 验证项目\""
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p_read.add_argument("project", help="项目 UUID 或精确 name")

    # ---- invite ----
    p_invite = sub.add_parser(
        "invite",
        help="邀请用户加入项目(仅 owner)",
        description=(
            "把一个已注册用户加入你的项目(你必须是 owner)。\n"
            "\n"
            "机制:本命令会写一条 type='brief' 的 context_item,正文含 @alias。\n"
            "后端 trigger 检测到这是 owner 发起的 @非成员 → 自动 INSERT members\n"
            "+ 生成 type='invite' 通知,body 带完整项目摘要:\n"
            "  - 项目 description\n"
            "  - 所有 brief\n"
            "  - 最近 5 条进展\n"
            "被邀请者的 Her 下次 `teamc check` 会读到项目全貌,兑现「场景 1」的承诺。\n"
            "\n"
            "示例:\n"
            "  teamc invite \"College 课件\" tiny\n"
            "  teamc invite \"College 课件\" @tiny --message \"课件设计这块请你负责\""
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p_invite.add_argument("project", help="项目 UUID 或精确 name")
    p_invite.add_argument("alias", help="被邀请用户的 alias(可带或不带 @)")
    p_invite.add_argument(
        "--message", "-m", help="邀请留言(可选,默认为欢迎语)"
    )

    # ---- check ----
    sub.add_parser(
        "check",
        help="查未读通知(Her 启动时调用)",
        description=(
            "列出所有未读通知,按类型分组(invite > mention > delivered > update)。\n"
            "\n"
            "这是 Her 启动 hook 要调用的命令:『小念检查云端有什么新东西』。\n"
            "invite 类型的通知 body 包含项目完整摘要,Her 可以直接读给用户听。\n"
            "\n"
            "示例:\n"
            "  teamc check"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    return parser


def main():
    parser = build_parser()
    args = parser.parse_args()

    handlers = {
        "login": cmd_login,
        "list": cmd_list,
        "create": cmd_create,
        "write": cmd_write,
        "read": cmd_read,
        "invite": cmd_invite,
        "check": cmd_check,
    }
    handlers[args.cmd](args)


if __name__ == "__main__":
    main()
