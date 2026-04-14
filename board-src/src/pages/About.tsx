import { Link } from "react-router-dom"
import {
  ArrowRight,
  BookOpen,
  Globe,
  Lock,
  MessageSquare,
  Rocket,
  Shield,
  Terminal,
  Users,
  Zap,
} from "lucide-react"

export default function About() {
  return (
    <div className="min-h-full bg-neutral-50">
      {/* Hero */}
      <section className="relative overflow-hidden bg-neutral-900 px-6 pb-24 pt-20 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)", backgroundSize: "40px 40px" }} />
        <div className="relative mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium text-neutral-300">
            <Zap className="h-3.5 w-3.5 text-brand-400" />
            Phase 1 已上线
          </div>
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">TeamContext</h1>
          <p className="mt-5 text-lg leading-relaxed text-neutral-300">让每个人自然拥有团队上下文</p>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-neutral-400 mx-auto">
            你不再需要「坚果云丢文件 + 飞书喊一嗓子 + 手动复制路径」。TeamContext
            让团队成员的 AI 实例自动同步项目上下文，零摩擦协作。
          </p>
          <div className="mt-8 flex items-center justify-center gap-3">
            <Link to="/login" className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-neutral-900 shadow-lg transition-all hover:bg-neutral-100 hover:shadow-xl">
              登录看板 <ArrowRight className="h-4 w-4" />
            </Link>
            <a href="#quickstart" className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-5 py-2.5 text-sm font-medium text-neutral-200 transition-all hover:border-white/30 hover:bg-white/5">
              <Terminal className="h-4 w-4" /> 快速开始
            </a>
          </div>
        </div>
      </section>

      {/* AI Skill Deploy */}
      <section className="border-t border-neutral-200">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <h2 className="mb-2 text-center text-2xl font-semibold tracking-tight text-neutral-900">AI Skill 部署</h2>
          <p className="mb-10 text-center text-sm text-neutral-500">让你的 AI 助手直接操作 TeamContext，零学习成本</p>
          <div className="mx-auto max-w-2xl">
            <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-card">
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Rocket className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-neutral-900">三步完成部署</h3>
                  <p className="text-xs text-neutral-500">把 skill 目录丢给你的 AI，它会自己搞定</p>
                </div>
              </div>
              <DeployStep num={1} title="拿到 skill 包" desc="从团队获取 teamcontext.zip，解压到 ~/.claude/skills/teamcontext/" />
              <DeployStep num={2} title="告诉你的 AI" desc="在对话中说「帮我部署 TeamContext skill」。AI 会读取 SKILL.md，自动理解所有配置。" />
              <DeployStep num={3} title="开始使用" desc="AI 自动完成登录配置。之后用自然语言就能操作：「看下团队在忙什么」「把进度写到 X 项目」。" />
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <AiCapability icon={<MessageSquare className="h-4 w-4" />} title="自然语言操作" desc="看项目、写进度、邀请成员 — 用说的就行" />
              <AiCapability icon={<Lock className="h-4 w-4" />} title="自动登录管理" desc="token 过期自动续，不用你操心" />
              <AiCapability icon={<Users className="h-4 w-4" />} title="智能路由" desc="@某人 自动判断是不是成员、要不要邀请" />
              <AiCapability icon={<Zap className="h-4 w-4" />} title="启动即同步" desc="每次 AI 启动自动 check 未读通知" />
            </div>
          </div>
        </div>
      </section>

      {/* Quick Start */}
      <section id="quickstart">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <h2 className="mb-2 text-center text-2xl font-semibold tracking-tight text-neutral-900">快速开始</h2>
          <p className="mb-10 text-center text-sm text-neutral-500">两种入口：看板网页 &amp; 命令行</p>

          {/* Web */}
          <div className="mb-12">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white">
                <BookOpen className="h-4 w-4" />
              </div>
              <h3 className="text-base font-semibold text-neutral-900">看板网页</h3>
            </div>
            <WebStep num={1} title="登录" desc={<>访问 <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-700">teamcontext.herear.cn:8443</code>，输入你的邮箱和密码</>} />
            <WebStep num={2} title="创建项目" desc="点击「+ 新建项目」，填写项目名称、描述和 deadline" />
            <WebStep num={3} title="邀请成员" desc="在项目详情页点击「邀请」，输入成员的 alias" />
            <WebStep num={4} title="写 Context" desc="在项目详情页点击「写入」，选择类型（进度 / 交付 / 反馈 / 任务说明），填写内容" />
            <WebStep num={5} title="收件箱" desc="所有通知集中管理，@你的、邀请的、交付的，点击即可跳转到对应项目" />
            <WebStep num={6} title="搜索" desc="左侧搜索框支持按项目名、内容全文搜索" />
          </div>

          {/* CLI */}
          <div>
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white">
                <Terminal className="h-4 w-4" />
              </div>
              <h3 className="text-base font-semibold text-neutral-900">命令行</h3>
            </div>
            <CodeStep code="teamc login --email you@teamcontext.local --password ***" desc="登录" />
            <CodeStep code="teamc list" desc="查看参与的项目" />
            <CodeStep code={'teamc create "项目名" --desc "一句话描述" --ddl 2026-05-30'} desc="创建新项目" />
            <CodeStep code={'teamc write "项目名" update "今天完成了 xxx"'} desc="写一条进度" />
            <CodeStep code={'teamc write "项目名" deliverable "已完成 xxx，请 review" --title "v0.1"'} desc="写一条交付" />
            <CodeStep code={'teamc write "项目名" feedback "渲染模块性能有提升空间"'} desc="写一条反馈" />
            <CodeStep code={'teamc read "项目名"'} desc="读取项目全部进展" />
            <CodeStep code={'teamc invite "项目名" alias_name'} desc="邀请成员加入项目" />
            <CodeStep code="teamc check" desc="查未读通知" />
            <p className="mt-4 text-xs text-neutral-400">零依赖 · 仅 Python 标准库 · 无需 pip install</p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="border-t border-neutral-200 bg-white">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <h2 className="mb-2 text-center text-2xl font-semibold tracking-tight text-neutral-900">核心能力</h2>
          <p className="mb-10 text-center text-sm text-neutral-500">从项目创建到进度同步，从文档交付到通知触达</p>
          <div className="grid gap-5 md:grid-cols-3">
            <FeatureCard icon={<Users className="h-5 w-5" />} title="项目即服务" desc="每个项目有 owner、成员、可追加的 context 内容。进度、交付、反馈、任务说明，全部按项目归档。" />
            <FeatureCard icon={<Shield className="h-5 w-5" />} title="全链路加密" desc="TLS 加密传输，Postgres RLS 行级安全。权限由数据库强制，不靠客户端自觉。" />
            <FeatureCard icon={<Globe className="h-5 w-5" />} title="云端协同" desc="写入 context 自动扇出通知给项目成员。支持飞书 webhook 推送，不漏掉任何 @。" />
          </div>
        </div>
      </section>

      {/* Use Cases */}
      <section className="border-t border-neutral-200 bg-white">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <h2 className="mb-2 text-center text-2xl font-semibold tracking-tight text-neutral-900">使用场景</h2>
          <p className="mb-10 text-center text-sm text-neutral-500">和你的 AI 助手对话，它帮你搞定一切</p>
          <div className="mx-auto max-w-2xl space-y-4">
            <ChatBubble role="你" text="看下团队在忙什么" />
            <ChatBubble role="AI" text="目前有 3 个活跃项目。「Her 引擎」进展最快，三亿昨天交付了渲染模块。还有 2 个 deadline 在本周内。要进哪个看看？" ai />
            <ChatBubble role="你" text="把今天的进度写到 Her 项目" />
            <ChatBubble role="AI" text="好的，写什么内容？" ai />
            <ChatBubble role="你" text="完成了窗口管理模块的重构，性能提升了 40%" />
            <ChatBubble role="AI" text="✓ 已写入 Her 引擎，3 个成员会收到通知。" ai />
          </div>
        </div>
      </section>

      {/* Architecture */}
      <section className="border-t border-neutral-200">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <h2 className="mb-10 text-center text-2xl font-semibold tracking-tight text-neutral-900">架构</h2>
          <div className="mx-auto max-w-xl">
            <div className="space-y-3">
              <ArchLayer label="团队成员" items={["浏览器", "CLI", "AI 助手"]} color="bg-neutral-900 text-white" />
              <ArchArrow />
              <ArchLayer label="nginx TLS" items={["静态 SPA", "API 反代"]} color="bg-neutral-700 text-white" />
              <ArchArrow />
              <ArchLayer label="Supabase" items={["Auth (GoTrue)", "REST (PostgREST)", "DB (Postgres + RLS)", "通知扇出"]} color="bg-brand-600 text-white" />
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-neutral-200 bg-neutral-900 px-6 py-12 text-center">
        <h3 className="text-lg font-semibold text-white">准备好开始了吗？</h3>
        <p className="mt-2 text-sm text-neutral-400">联系项目 owner 获取账号，或直接部署你自己的实例。</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link to="/login" className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-neutral-900 transition-all hover:bg-neutral-100">
            登录看板 <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <p className="mt-8 text-xs text-neutral-600">TeamContext · 内部协作工具</p>
      </footer>
    </div>
  )
}

function FeatureCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-card transition-all hover:shadow-card-hover">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">{icon}</div>
      <h3 className="mb-1.5 text-base font-semibold text-neutral-900">{title}</h3>
      <p className="text-sm leading-relaxed text-neutral-500">{desc}</p>
    </div>
  )
}

function CodeStep({ code, desc }: { code: string; desc: string }) {
  return (
    <div className="mb-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <div className="mb-1 text-2xs text-neutral-400">{desc}</div>
      <code className="block truncate font-mono text-xs text-neutral-800">{code}</code>
    </div>
  )
}

function WebStep({ num, title, desc }: { num: number; title: string; desc: React.ReactNode }) {
  return (
    <div className="mb-3 flex gap-3">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold text-neutral-500">{num}</div>
      <div>
        <div className="text-sm font-medium text-neutral-900">{title}</div>
        <div className="text-xs text-neutral-500">{desc}</div>
      </div>
    </div>
  )
}

function DeployStep({ num, title, desc }: { num: number; title: string; desc: string }) {
  return (
    <div className="mb-4 flex gap-3">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{num}</div>
      <div>
        <div className="text-sm font-medium text-neutral-900">{title}</div>
        <div className="text-xs text-neutral-500">{desc}</div>
      </div>
    </div>
  )
}

function AiCapability({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4">
      <div className="mb-2 flex items-center gap-2 text-brand-600">
        {icon}
        <span className="text-sm font-medium text-neutral-900">{title}</span>
      </div>
      <p className="text-xs text-neutral-500">{desc}</p>
    </div>
  )
}

function ChatBubble({ role, text, ai }: { role: string; text: string; ai?: boolean }) {
  return (
    <div className={`flex gap-3 ${ai ? "" : "flex-row-reverse"}`}>
      <div className={`shrink-0 rounded-full px-2.5 py-1 text-2xs font-semibold ${ai ? "bg-brand-50 text-brand-700" : "bg-neutral-900 text-white"}`}>{role}</div>
      <div className={`max-w-md rounded-xl px-4 py-2.5 text-sm leading-relaxed ${ai ? "border border-neutral-200 bg-white text-neutral-700 shadow-card" : "bg-neutral-900 text-white"}`}>{text}</div>
    </div>
  )
}

function ArchLayer({ label, items, color }: { label: string; items: string[]; color: string }) {
  return (
    <div className={`rounded-xl p-4 ${color}`}>
      <div className="mb-2 text-xs font-semibold opacity-70">{label}</div>
      <div className="flex flex-wrap gap-2">
        {items.map(item => (
          <span key={item} className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium">{item}</span>
        ))}
      </div>
    </div>
  )
}

function ArchArrow() {
  return (
    <div className="flex justify-center text-neutral-300">
      <svg width="16" height="20" viewBox="0 0 16 20" fill="none"><path d="M8 0v16M4 13l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
  )
}
