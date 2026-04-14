import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Archive,
  ArrowLeft,
  AtSign,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  LayoutGrid,
  Link2,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  Settings,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/store/auth'
import {
  CONTEXT_TYPE_LABELS,
  PROJECT_STATUS_LABELS,
  type ContextType,
  type Profile,
  type Project,
} from '@/types'
import {
  STATUS_BADGE,
  TAG_STYLE,
  deadlineStyle,
  daysUntil,
} from '@/lib/theme'
import { cn, formatDate, relativeTime } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import AttachmentUploader from '@/components/AttachmentUploader'
import ContextCard, {
  type ContextItemWithAuthor,
  unwrapProfile,
} from '@/components/ContextCard'
import type { Attachment, LinkRef } from '@/lib/storage'
import { formatFileSize, signUrls } from '@/lib/storage'

// ============================================================================
// Types
// ============================================================================

type EmbeddedProfile = Profile | Profile[] | null

interface ProjectMember {
  project_id: string
  user_id: string
  role: 'owner' | 'collaborator'
  joined_at: string
  profiles: EmbeddedProfile
}

type TabKey =
  | 'overview'
  | 'brief'
  | 'workspace'
  | 'timeline'
  | 'mentions'
  | 'files'
  | 'settings'

const TABS: { key: TabKey; label: string; icon: ReactNode }[] = [
  { key: 'overview', label: '概览', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  { key: 'brief', label: '任务说明', icon: <FileText className="h-3.5 w-3.5" /> },
  { key: 'workspace', label: '协作空间', icon: <FolderKanban className="h-3.5 w-3.5" /> },
  { key: 'timeline', label: '时间线', icon: <Clock className="h-3.5 w-3.5" /> },
  { key: 'mentions', label: '@我的', icon: <AtSign className="h-3.5 w-3.5" /> },
  { key: 'files', label: '文件', icon: <Paperclip className="h-3.5 w-3.5" /> },
  { key: 'settings', label: '设置', icon: <Settings className="h-3.5 w-3.5" /> },
]

const WRITE_TYPES: ContextType[] = ['update', 'deliverable', 'feedback']

// ============================================================================
// Main
// ============================================================================

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>()
  const user = useAuth(s => s.user)
  const profile = useAuth(s => s.profile)

  const [project, setProject] = useState<Project | null>(null)
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [items, setItems] = useState<ContextItemWithAuthor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('overview')

  useEffect(() => {
    if (!id) return
    void load()

    const channel = supabase
      .channel(`project-detail-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'context_items', filter: `project_id=eq.${id}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_members', filter: `project_id=eq.${id}` }, () => void load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'projects', filter: `id=eq.${id}` }, () => void load())
      .subscribe()

    return () => { void supabase.removeChannel(channel) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function load() {
    if (!id) return
    setLoading(true)
    setError(null)

    const [projRes, memRes, itemRes] = await Promise.all([
      supabase.from('projects').select('*').eq('id', id).single(),
      supabase.from('project_members').select('*,profiles(id,name,alias,her_instance_id)').eq('project_id', id).order('joined_at', { ascending: true }),
      supabase.from('context_items').select('*,profiles!author_id(id,name,alias)').eq('project_id', id).order('created_at', { ascending: true }),
    ])

    if (projRes.error) { setError(projRes.error.message); setLoading(false); return }
    setProject(projRes.data as Project)
    setMembers((memRes.data ?? []) as unknown as ProjectMember[])
    setItems((itemRes.data ?? []) as unknown as ContextItemWithAuthor[])
    setLoading(false)
  }

  const isOwner = project?.owner_id === user?.id
  const myAlias = profile?.alias ?? ''

  // 派生数据
  const briefs = useMemo(() => items.filter(i => i.type === 'brief'), [items])
  const workItems = useMemo(() => items.filter(i => i.type !== 'brief'), [items])
  const memberProfiles = useMemo(() => members.map(m => unwrapProfile(m.profiles)).filter((p): p is Profile => p !== null), [members])

  // 按 author 分组
  const itemsByAuthor = useMemo(() => {
    const map = new Map<string, ContextItemWithAuthor[]>()
    for (const item of workItems) {
      const arr = map.get(item.author_id) ?? []
      arr.push(item)
      map.set(item.author_id, arr)
    }
    return map
  }, [workItems])

  // @我的
  const mentionItems = useMemo(() => {
    if (!myAlias) return []
    return items.filter(i =>
      i.content.includes(`@${myAlias}`) ||
      (i.title && i.title.includes(`@${myAlias}`)) ||
      ((i.metadata as Record<string, unknown>)?.visible_to && Array.isArray((i.metadata as Record<string, unknown>)?.visible_to) && user?.id && ((i.metadata as Record<string, unknown>)?.visible_to as string[]).includes(user.id))
    )
  }, [items, myAlias, user?.id])

  // 文件聚合
  const allAttachments = useMemo(() => {
    const result: Array<{ att: Attachment; author: string; time: string }> = []
    for (const item of items) {
      const meta = item.metadata as Record<string, unknown> | null
      const atts = meta?.attachments as Attachment[] | undefined
      const author = unwrapProfile(item.profiles)
      if (atts) {
        for (const att of atts) {
          result.push({ att, author: author?.name ?? '?', time: item.created_at })
        }
      }
    }
    return result
  }, [items])

  const allLinks = useMemo(() => {
    const result: Array<{ link: LinkRef; author: string; time: string }> = []
    for (const item of items) {
      const meta = item.metadata as Record<string, unknown> | null
      const links = meta?.links as LinkRef[] | undefined
      const author = unwrapProfile(item.profiles)
      if (links) {
        for (const link of links) {
          result.push({ link, author: author?.name ?? '?', time: item.created_at })
        }
      }
    }
    return result
  }, [items])

  async function handleWrite(type: ContextType, title: string, content: string, metadata: Record<string, unknown>) {
    if (!user || !id) return
    const { error: err } = await supabase.from('context_items').insert({
      project_id: id, author_id: user.id, type, title: title.trim() || null, content: content.trim(), metadata,
    })
    if (err) throw new Error(err.message)
    await load()
  }

  async function handleStatusChange(newStatus: 'active' | 'delivered' | 'archived') {
    if (!id) return
    const { error: err } = await supabase.from('projects').update({ status: newStatus }).eq('id', id)
    if (err) setError(err.message)
    else await load()
  }

  async function handleUpdateProject(updates: Partial<Pick<Project, 'name' | 'description' | 'deadline'>>) {
    if (!id) return
    const { error: err } = await supabase.from('projects').update(updates).eq('id', id)
    if (err) setError(err.message)
    else await load()
  }

  if (loading) return <div className="flex h-full items-center justify-center text-sm text-neutral-500">载入中...</div>
  if (!project) return <div className="p-8 text-sm text-rose-600">{error ?? '项目不存在或无权访问'}</div>

  const ddl = deadlineStyle(project.deadline)

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-neutral-200 bg-white">
        <div className="mx-auto max-w-[1400px] px-6 pt-5 md:px-10">
          <Link to="/" className="inline-flex items-center gap-1 text-2xs text-neutral-500 hover:text-neutral-800">
            <ArrowLeft className="h-3 w-3" />团队本周
          </Link>
          <div className="mt-2 flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-semibold tracking-tight text-neutral-900">{project.name}</h1>
                <span className={cn('badge', STATUS_BADGE[project.status])}>{PROJECT_STATUS_LABELS[project.status]}</span>
              </div>
              {project.description && <p className="mt-1 max-w-2xl text-sm text-neutral-500">{project.description}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isOwner && project.status === 'active' && (
                <button type="button" onClick={() => void handleStatusChange('delivered')} className="btn btn-outline btn-sm">
                  <CheckCircle2 className="h-3.5 w-3.5" />标记已交付
                </button>
              )}
              {isOwner && project.status === 'delivered' && (
                <>
                  <button type="button" onClick={() => void handleStatusChange('active')} className="btn btn-outline btn-sm"><RotateCcw className="h-3.5 w-3.5" />恢复</button>
                  <button type="button" onClick={() => void handleStatusChange('archived')} className="btn btn-outline btn-sm"><Archive className="h-3.5 w-3.5" />归档</button>
                </>
              )}
            </div>
          </div>

          {/* Tab bar */}
          <div className="mt-4 flex items-center gap-0.5 overflow-x-auto">
            {TABS.map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'flex items-center gap-1.5 whitespace-nowrap px-3 pb-2.5 pt-1 text-sm font-medium transition-colors',
                  activeTab === tab.key
                    ? 'border-b-2 border-brand-500 text-brand-700'
                    : 'border-b-2 border-transparent text-neutral-500 hover:text-neutral-900',
                )}
              >
                {tab.icon}{tab.label}
                {tab.key === 'mentions' && mentionItems.length > 0 && (
                  <span className="badge badge-brand">{mentionItems.length}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1400px] px-6 py-6 md:px-10">
          {activeTab === 'overview' && (
            <OverviewContent
              project={project}
              members={members}
              items={items}
              ddl={ddl}
            />
          )}
          {activeTab === 'brief' && (
            <BriefSection
              projectId={id!}
              briefs={briefs}
              isOwner={isOwner}
              memberProfiles={memberProfiles}
              onWrite={handleWrite}
            />
          )}
          {activeTab === 'workspace' && (
            <KanbanSection
              projectId={id!}
              members={members}
              itemsByAuthor={itemsByAuthor}
              currentUserId={user?.id ?? null}
              memberProfiles={memberProfiles}
              onWrite={handleWrite}
            />
          )}
          {activeTab === 'timeline' && (
            <TimelineContent items={[...items].reverse()} />
          )}
          {activeTab === 'mentions' && (
            <MentionsContent items={mentionItems} myAlias={myAlias} />
          )}
          {activeTab === 'files' && (
            <FilesContent attachments={allAttachments} links={allLinks} />
          )}
          {activeTab === 'settings' && (
            <SettingsContent
              project={project}
              members={members}
              isOwner={isOwner}
              onUpdate={handleUpdateProject}
              onStatusChange={handleStatusChange}
              onReload={load}
            />
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// Tab: Overview
// ============================================================================

function OverviewContent({
  project, members, items, ddl,
}: {
  project: Project
  members: ProjectMember[]
  items: ContextItemWithAuthor[]
  ddl: { label: string; className: string }
}) {
  const d = daysUntil(project.deadline)
  const deliverables = items.filter(i => i.type === 'deliverable')
  const feedbacks = items.filter(i => i.type === 'feedback')
  const pendingReview = deliverables.length - feedbacks.length
  const recentItems = [...items].reverse().slice(0, 5)
  const createdDays = Math.max(1, Math.floor((Date.now() - new Date(project.created_at).getTime()) / 86400000))

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="活跃天数" value={createdDays} icon={<Clock className="h-4 w-4" />} tone="brand" />
        <StatCard label="Context 总数" value={items.length} icon={<FileText className="h-4 w-4" />} tone="muted" />
        <StatCard label="待 review" value={Math.max(0, pendingReview)} icon={<CheckCircle2 className="h-4 w-4" />} tone={pendingReview > 0 ? 'warning' : 'muted'} />
        <StatCard label="距 DDL" value={d !== null ? `${d}天` : '-'} icon={<Calendar className="h-4 w-4" />} tone={d !== null && d <= 3 ? 'danger' : 'muted'} />
      </div>

      {/* Members */}
      <div className="card p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">成员 ({members.length})</h3>
        <div className="flex flex-wrap gap-3">
          {members.map(m => {
            const p = unwrapProfile(m.profiles)
            return (
              <div key={m.user_id} className="flex items-center gap-2 rounded-md bg-neutral-50 px-3 py-1.5">
                <Avatar name={p?.name} alias={p?.alias} size="sm" />
                <div>
                  <div className="text-sm font-medium text-neutral-900">{p?.name ?? '?'}</div>
                  <div className="text-2xs text-neutral-500">@{p?.alias} {m.role === 'owner' && '· owner'} {p?.her_instance_id && `· Her: ${p.her_instance_id}`}</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Project info */}
      <div className="card p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">项目信息</h3>
        <div className="space-y-2 text-sm">
          <div className="flex gap-2"><span className="w-20 shrink-0 text-neutral-500">状态</span><span className={cn('badge', STATUS_BADGE[project.status])}>{PROJECT_STATUS_LABELS[project.status]}</span></div>
          <div className="flex gap-2"><span className="w-20 shrink-0 text-neutral-500">截止日期</span><span className={ddl.className}>{project.deadline ? `${project.deadline} (${ddl.label})` : '无'}</span></div>
          <div className="flex gap-2"><span className="w-20 shrink-0 text-neutral-500">创建日期</span><span>{formatDate(project.created_at)}</span></div>
          {project.description && <div className="flex gap-2"><span className="w-20 shrink-0 text-neutral-500">描述</span><span className="text-neutral-700">{project.description}</span></div>}
        </div>
      </div>

      {/* Recent activity */}
      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">最近动态</h3>
        {recentItems.length === 0 && <div className="card p-8 text-center text-sm text-neutral-400">暂无内容</div>}
        <div className="space-y-2">
          {recentItems.map(item => <ContextCard key={item.id} item={item} compact />)}
        </div>
      </div>
    </div>
  )
}

function StatCard({ label, value, icon, tone }: { label: string; value: number | string; icon: ReactNode; tone: 'brand' | 'warning' | 'danger' | 'muted' }) {
  const toneClass = { brand: 'bg-brand-50 text-brand-700', warning: 'bg-amber-50 text-amber-700', danger: 'bg-rose-50 text-rose-700', muted: 'bg-neutral-100 text-neutral-600' }[tone]
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2">
        <div className={cn('flex h-7 w-7 items-center justify-center rounded-md', toneClass)}>{icon}</div>
        <div className="text-xs font-medium text-neutral-500">{label}</div>
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-neutral-900">{value}</div>
    </div>
  )
}

// ============================================================================
// Tab: Brief + Checklist
// ============================================================================

function BriefSection({
  projectId, briefs, isOwner, memberProfiles, onWrite,
}: {
  projectId: string
  briefs: ContextItemWithAuthor[]
  isOwner: boolean
  memberProfiles: Profile[]
  onWrite: (type: ContextType, title: string, content: string, metadata: Record<string, unknown>) => Promise<void>
}) {
  const [writing, setWriting] = useState(false)

  // 从所有 brief 里解析 checklist
  const checklistItems = useMemo(() => {
    const result: Array<{ text: string; done: boolean }> = []
    for (const b of briefs) {
      const lines = b.content.split('\n')
      for (const line of lines) {
        const m = line.match(/^[-*]\s*\[([ xX/])\]\s*(.+)/)
        if (m) {
          result.push({ text: m[2].trim(), done: m[1] !== ' ' })
        }
      }
    }
    return result
  }, [briefs])

  const doneCount = checklistItems.filter(c => c.done).length
  const totalCount = checklistItems.length
  const progress = totalCount > 0 ? doneCount / totalCount : 0

  return (
    <div className="space-y-6">
      {/* Checklist summary */}
      {totalCount > 0 && (
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">进度 ({doneCount}/{totalCount})</h3>
            <span className="text-sm font-medium text-neutral-700">{Math.round(progress * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-500 transition-all" style={{ width: `${progress * 100}%` }} />
          </div>
          <div className="mt-3 space-y-1.5">
            {checklistItems.map((c, i) => (
              <div key={i} className="flex items-start gap-2 text-sm">
                <span className={cn('mt-0.5 text-base', c.done ? 'text-emerald-500' : 'text-neutral-300')}>{c.done ? '☑' : '☐'}</span>
                <span className={cn(c.done && 'text-neutral-400 line-through')}>{c.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Brief cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">任务说明</h3>
          {isOwner && !writing && (
            <button type="button" onClick={() => setWriting(true)} className="btn btn-ghost btn-sm"><Plus className="h-3 w-3" />写说明</button>
          )}
        </div>
        {writing && (
          <div className="mb-3">
            <InlineWriteForm
              projectId={projectId}
              defaultType="brief"
              allowedTypes={['brief']}
              placeholder="这个项目要做什么?谁负责什么?用 - [ ] 标记待办"
              members={memberProfiles}
              onCancel={() => setWriting(false)}
              onSubmit={async (type, title, content, metadata) => { await onWrite(type, title, content, metadata); setWriting(false) }}
            />
          </div>
        )}
        {briefs.length === 0 && !writing && (
          <div className="card p-8 text-center text-sm text-neutral-400">
            {isOwner ? '点击"写说明"描述项目目标和分工' : '还没有任务说明'}
          </div>
        )}
        <div className="space-y-3">
          {briefs.map(item => <ContextCard key={item.id} item={item} />)}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// Tab: Workspace (Kanban)
// ============================================================================

function KanbanSection({
  projectId, members, itemsByAuthor, currentUserId, memberProfiles, onWrite,
}: {
  projectId: string
  members: ProjectMember[]
  itemsByAuthor: Map<string, ContextItemWithAuthor[]>
  currentUserId: string | null
  memberProfiles: Profile[]
  onWrite: (type: ContextType, title: string, content: string, metadata: Record<string, unknown>) => Promise<void>
}) {
  const sortedMembers = useMemo(() => {
    const self = members.find(m => m.user_id === currentUserId)
    const owner = members.find(m => m.role === 'owner' && m.user_id !== currentUserId)
    const others = members.filter(m => m.user_id !== currentUserId && m.role !== 'owner')
    const result: typeof members = []
    if (self) result.push(self)
    if (owner) result.push(owner)
    result.push(...others)
    return result
  }, [members, currentUserId])

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">协作空间</h3>
        <div className="text-2xs text-neutral-400">每人只能写自己的区域 · RLS 强制</div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sortedMembers.map(member => {
          const memberProfile = unwrapProfile(member.profiles)
          const memberItems = itemsByAuthor.get(member.user_id) ?? []
          const isSelf = member.user_id === currentUserId
          return (
            <MemberColumn
              key={member.user_id}
              projectId={projectId}
              profile={memberProfile}
              role={member.role}
              items={memberItems}
              isSelf={isSelf}
              memberProfiles={memberProfiles}
              onWrite={onWrite}
            />
          )
        })}
      </div>
    </div>
  )
}

function MemberColumn({
  projectId, profile, role, items, isSelf, memberProfiles, onWrite,
}: {
  projectId: string; profile: Profile | null; role: 'owner' | 'collaborator'
  items: ContextItemWithAuthor[]; isSelf: boolean; memberProfiles: Profile[]
  onWrite: (type: ContextType, title: string, content: string, metadata: Record<string, unknown>) => Promise<void>
}) {
  const [writing, setWriting] = useState(false)
  return (
    <div className={cn('card', isSelf && 'ring-2 ring-brand-100')}>
      <div className="flex items-center gap-2.5 border-b border-neutral-150 p-3">
        <Avatar name={profile?.name} alias={profile?.alias} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-neutral-900">{profile?.name ?? '?'}</span>
            {isSelf && <span className="text-2xs text-brand-600">我</span>}
            {role === 'owner' && <span className="badge badge-neutral">owner</span>}
          </div>
          <div className="truncate text-2xs text-neutral-500">
            @{profile?.alias ?? '?'}
            {profile?.her_instance_id && <span className="ml-1.5 text-neutral-400">· Her: {profile.her_instance_id}</span>}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2 p-3">
        {isSelf && !writing && (
          <button type="button" onClick={() => setWriting(true)}
            className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-neutral-200 bg-neutral-25 px-3 py-2 text-xs text-neutral-500 transition-all hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">
            <Plus className="h-3 w-3" />写点什么
          </button>
        )}
        {isSelf && writing && (
          <InlineWriteForm projectId={projectId} defaultType="update" allowedTypes={WRITE_TYPES}
            placeholder="进度?交付?反馈?@xxx 提及成员" members={memberProfiles}
            onCancel={() => setWriting(false)}
            onSubmit={async (type, title, content, metadata) => { await onWrite(type, title, content, metadata); setWriting(false) }}
          />
        )}
        {items.length === 0 && !writing && !isSelf && (
          <div className="py-6 text-center text-2xs text-neutral-400">还没有内容</div>
        )}
        {items.map(item => <ContextCard key={item.id} item={item} compact />)}
      </div>
    </div>
  )
}

// ============================================================================
// Tab: Timeline
// ============================================================================

function TimelineContent({ items }: { items: ContextItemWithAuthor[] }) {
  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">
        时间线 ({items.length})
      </h3>
      {items.length === 0 && <div className="card p-8 text-center text-sm text-neutral-400">暂无内容</div>}
      <div className="space-y-3">
        {items.map(item => <ContextCard key={item.id} item={item} />)}
      </div>
    </div>
  )
}

// ============================================================================
// Tab: @我的
// ============================================================================

function MentionsContent({ items, myAlias }: { items: ContextItemWithAuthor[]; myAlias: string }) {
  const reversed = [...items].reverse()
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">@{myAlias} 的内容</h3>
      <p className="mb-4 text-2xs text-neutral-400">这些是在 content 或 visible_to 里提到你的 context</p>
      {reversed.length === 0 && <div className="card p-8 text-center text-sm text-neutral-400">没有 @ 你的内容</div>}
      <div className="space-y-3">
        {reversed.map(item => <ContextCard key={item.id} item={item} />)}
      </div>
    </div>
  )
}

// ============================================================================
// Tab: Files
// ============================================================================

function FilesContent({
  attachments, links,
}: {
  attachments: Array<{ att: Attachment; author: string; time: string }>
  links: Array<{ link: LinkRef; author: string; time: string }>
}) {
  const images = attachments.filter(a => a.att.type === 'image')
  const docs = attachments.filter(a => a.att.type === 'file')
  const [urls, setUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    const paths = attachments.map(a => a.att.path)
    if (paths.length > 0) void signUrls(paths).then(setUrls)
  }, [attachments])

  const totalCount = attachments.length + links.length

  return (
    <div className="space-y-6">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
        文件 & 链接 ({totalCount})
      </h3>

      {totalCount === 0 && <div className="card p-8 text-center text-sm text-neutral-400">还没有附件或链接</div>}

      {images.length > 0 && (
        <div>
          <div className="mb-2 text-2xs font-medium text-neutral-500">📷 图片 ({images.length})</div>
          <div className="flex flex-wrap gap-2">
            {images.map((a, i) => {
              const url = urls[a.att.path]
              return (
                <a key={i} href={url} target="_blank" rel="noreferrer" className="group relative h-24 w-24 overflow-hidden rounded-md border border-neutral-200 bg-neutral-100">
                  {url ? <img src={url} alt={a.att.name} className="h-full w-full object-cover transition-transform group-hover:scale-105" loading="lazy" /> : <div className="flex h-full w-full items-center justify-center text-neutral-300"><Paperclip className="h-5 w-5" /></div>}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/50 to-transparent p-1">
                    <div className="truncate text-[10px] text-white">{a.author} · {relativeTime(a.time)}</div>
                  </div>
                </a>
              )
            })}
          </div>
        </div>
      )}

      {docs.length > 0 && (
        <div>
          <div className="mb-2 text-2xs font-medium text-neutral-500">📄 文档 ({docs.length})</div>
          <div className="space-y-2">
            {docs.map((a, i) => {
              const url = urls[a.att.path]
              return (
                <a key={i} href={url ?? '#'} target="_blank" rel="noreferrer" className="card-interactive flex items-center gap-3 p-3">
                  <FileText className="h-4 w-4 shrink-0 text-neutral-400" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-neutral-700">{a.att.name}</div>
                    <div className="text-2xs text-neutral-400">{formatFileSize(a.att.size)} · {a.author} · {relativeTime(a.time)}</div>
                  </div>
                </a>
              )
            })}
          </div>
        </div>
      )}

      {links.length > 0 && (
        <div>
          <div className="mb-2 text-2xs font-medium text-neutral-500">🔗 链接 ({links.length})</div>
          <div className="space-y-2">
            {links.map((l, i) => (
              <a key={i} href={l.link.url} target="_blank" rel="noreferrer"
                className={cn('card-interactive flex items-center gap-3 p-3', l.link.type === 'nutstore' && 'border-brand-200 bg-brand-50/30')}>
                <Link2 className={cn('h-4 w-4 shrink-0', l.link.type === 'nutstore' ? 'text-brand-600' : 'text-neutral-400')} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-neutral-700">{l.link.title}</div>
                  <div className="text-2xs text-neutral-400">{l.link.type === 'nutstore' ? '📦 坚果云' : '外链'} · {l.author} · {relativeTime(l.time)}</div>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// Tab: Settings
// ============================================================================

function SettingsContent({
  project, members, isOwner, onUpdate, onStatusChange, onReload,
}: {
  project: Project; members: ProjectMember[]; isOwner: boolean
  onUpdate: (updates: Partial<Pick<Project, 'name' | 'description' | 'deadline'>>) => Promise<void>
  onStatusChange: (status: 'active' | 'delivered' | 'archived') => Promise<void>
  onReload: () => Promise<void>
}) {
  const [name, setName] = useState(project.name)
  const [desc, setDesc] = useState(project.description ?? '')
  const [ddl, setDdl] = useState(project.deadline ?? '')
  const [saving, setSaving] = useState(false)
  const [searchQ, setSearchQ] = useState('')
  const [searchResults, setSearchResults] = useState<Profile[]>([])

  const memberIds = new Set(members.map(m => m.user_id))

  async function handleSave() {
    setSaving(true)
    await onUpdate({ name: name.trim(), description: desc.trim() || null, deadline: ddl || null })
    setSaving(false)
  }

  // Member search
  useEffect(() => {
    if (!searchQ.trim() || !isOwner) { setSearchResults([]); return }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('profiles').select('id,name,alias,her_instance_id,feishu_open_id,avatar_url,created_at,updated_at').or(`alias.ilike.%${searchQ}%,name.ilike.%${searchQ}%`).limit(8)
      setSearchResults(((data ?? []) as Profile[]).filter(p => !memberIds.has(p.id)))
    }, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQ, isOwner, members.length])

  async function handleAddMember(p: Profile) {
    await supabase.from('project_members').insert({ project_id: project.id, user_id: p.id, role: 'collaborator' })
    setSearchQ('')
    setSearchResults([])
    await onReload()
  }

  async function handleRemoveMember(userId: string) {
    if (userId === project.owner_id) return
    await supabase.from('project_members').delete().eq('project_id', project.id).eq('user_id', userId)
    await onReload()
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Project info */}
      <div className="card space-y-4 p-5">
        <h3 className="text-sm font-semibold text-neutral-700">基本信息</h3>
        <div>
          <label className="mb-1 block text-2xs font-medium text-neutral-500">项目名</label>
          <input className="input" value={name} onChange={e => setName(e.target.value)} disabled={!isOwner} />
        </div>
        <div>
          <label className="mb-1 block text-2xs font-medium text-neutral-500">描述</label>
          <textarea className="input min-h-[60px]" value={desc} onChange={e => setDesc(e.target.value)} disabled={!isOwner} />
        </div>
        <div>
          <label className="mb-1 block text-2xs font-medium text-neutral-500">截止日期</label>
          <input type="date" className="input" value={ddl} onChange={e => setDdl(e.target.value)} disabled={!isOwner} />
        </div>
        {isOwner && (
          <button type="button" onClick={() => void handleSave()} disabled={saving} className="btn btn-primary btn-sm">
            {saving ? '保存中...' : '保存修改'}
          </button>
        )}
      </div>

      {/* Members */}
      <div className="card space-y-3 p-5">
        <h3 className="text-sm font-semibold text-neutral-700">成员 ({members.length})</h3>
        {members.map(m => {
          const p = unwrapProfile(m.profiles)
          return (
            <div key={m.user_id} className="flex items-center gap-3 rounded-md p-2 hover:bg-neutral-50">
              <Avatar name={p?.name} alias={p?.alias} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-medium">{p?.name ?? '?'}</span>
                  {m.role === 'owner' && <span className="badge badge-brand">owner</span>}
                </div>
                <div className="text-2xs text-neutral-500">@{p?.alias} {p?.her_instance_id && `· Her: ${p.her_instance_id}`}</div>
              </div>
              {isOwner && m.user_id !== project.owner_id && (
                <button type="button" onClick={() => void handleRemoveMember(m.user_id)} className="rounded p-1 text-neutral-400 hover:bg-rose-50 hover:text-rose-600">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )
        })}
        {isOwner && (
          <div className="pt-2">
            <input type="text" value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="搜索 alias 或名字添加..." className="input input-sm" />
            {searchResults.length > 0 && (
              <div className="mt-2 space-y-1">
                {searchResults.map(p => (
                  <button key={p.id} type="button" onClick={() => void handleAddMember(p)}
                    className="flex w-full items-center gap-2.5 rounded-md p-2 text-left hover:bg-brand-50">
                    <Avatar name={p.name} alias={p.alias} size="sm" />
                    <div className="text-sm font-medium">{p.name} <span className="text-2xs text-neutral-500">@{p.alias}</span></div>
                    <Plus className="ml-auto h-3.5 w-3.5 text-neutral-400" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Danger zone */}
      {isOwner && (
        <div className="card border-rose-200 p-5">
          <h3 className="mb-3 text-sm font-semibold text-rose-700">危险操作</h3>
          <div className="flex flex-wrap gap-2">
            {project.status === 'active' && (
              <button type="button" onClick={() => void onStatusChange('delivered')} className="btn btn-outline btn-sm">
                <CheckCircle2 className="h-3.5 w-3.5" />标记已交付
              </button>
            )}
            {project.status !== 'archived' && (
              <button type="button" onClick={() => void onStatusChange('archived')} className="btn btn-outline btn-sm text-rose-600 hover:bg-rose-50">
                <Archive className="h-3.5 w-3.5" />归档项目
              </button>
            )}
            {project.status === 'archived' && (
              <button type="button" onClick={() => void onStatusChange('active')} className="btn btn-outline btn-sm">
                <RotateCcw className="h-3.5 w-3.5" />恢复为活跃
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// InlineWriteForm + MentionTextarea (kept inline, used by Brief + Workspace)
// ============================================================================

function InlineWriteForm({
  projectId, defaultType, allowedTypes, placeholder, members, onSubmit, onCancel,
}: {
  projectId: string; defaultType: ContextType; allowedTypes: ContextType[]
  placeholder: string; members: Profile[]
  onSubmit: (type: ContextType, title: string, content: string, metadata: Record<string, unknown>) => Promise<void>
  onCancel: () => void
}) {
  const [type, setType] = useState<ContextType>(defaultType)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [links, setLinks] = useState<LinkRef[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!content.trim()) return
    setSubmitting(true)
    setError(null)
    const metadata: Record<string, unknown> = {}
    if (attachments.length > 0) metadata.attachments = attachments
    if (links.length > 0) metadata.links = links
    try { await onSubmit(type, title, content, metadata) }
    catch (err) { setError(err instanceof Error ? err.message : '写入失败'); setSubmitting(false) }
  }

  return (
    <form onSubmit={handleSubmit} className="card space-y-2 p-3 shadow-card">
      {allowedTypes.length > 1 && (
        <div className="flex gap-1">
          {allowedTypes.map(t => (
            <button key={t} type="button" onClick={() => setType(t)}
              className={cn('rounded px-2 py-0.5 text-2xs font-medium transition-colors', type === t ? TAG_STYLE[t] : 'text-neutral-500 hover:bg-neutral-100')}>
              {CONTEXT_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      )}
      <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="标题(可选)" className="input input-sm" />
      <MentionTextarea value={content} onChange={setContent} members={members} placeholder={placeholder} className="input input-sm min-h-[80px] resize-y" />
      <AttachmentUploader projectId={projectId} attachments={attachments} links={links} onAttachmentsChange={setAttachments} onLinksChange={setLinks} />
      {error && <div className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-2xs text-rose-700">{error}</div>}
      <div className="flex items-center justify-end gap-1.5">
        <button type="button" onClick={onCancel} className="btn btn-ghost btn-sm">取消</button>
        <button type="submit" disabled={submitting || !content.trim()} className="btn btn-brand btn-sm"><Send className="h-3 w-3" />{submitting ? '写入中...' : '写入'}</button>
      </div>
    </form>
  )
}

function MentionTextarea({
  value, onChange, members, placeholder, className,
}: {
  value: string; onChange: (v: string) => void; members: Profile[]; placeholder?: string; className?: string
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionAtPos, setMentionAtPos] = useState(0)
  const [selectedIdx, setSelectedIdx] = useState(0)

  const filteredMembers = useMemo(() => {
    if (mentionQuery === null) return []
    const q = mentionQuery.toLowerCase()
    if (!q) return members.slice(0, 6)
    return members.filter(m => (m.alias?.toLowerCase().includes(q) ?? false) || (m.name?.toLowerCase().includes(q) ?? false)).slice(0, 6)
  }, [members, mentionQuery])

  function handleChange(e: ChangeEvent<HTMLTextAreaElement>) {
    const v = e.target.value
    const cursor = e.target.selectionStart
    onChange(v)
    const before = v.slice(0, cursor)
    const atIdx = before.lastIndexOf('@')
    if (atIdx >= 0) {
      const between = before.slice(atIdx + 1)
      if (/^[a-zA-Z0-9_\u4e00-\u9fa5]*$/.test(between) && between.length <= 20) {
        setMentionQuery(between); setMentionAtPos(atIdx); setSelectedIdx(0); return
      }
    }
    setMentionQuery(null)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionQuery === null || filteredMembers.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx((selectedIdx + 1) % filteredMembers.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx((selectedIdx - 1 + filteredMembers.length) % filteredMembers.length) }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); const t = filteredMembers[selectedIdx]; if (t) selectMention(t) }
    else if (e.key === 'Escape') { e.preventDefault(); setMentionQuery(null) }
  }

  function selectMention(p: Profile) {
    if (!p.alias) return
    const before = value.slice(0, mentionAtPos)
    const after = value.slice(mentionAtPos + 1 + (mentionQuery?.length ?? 0))
    const nv = `${before}@${p.alias} ${after}`
    onChange(nv); setMentionQuery(null)
    setTimeout(() => { const np = mentionAtPos + p.alias!.length + 2; const el = textareaRef.current; if (el) { el.focus(); el.setSelectionRange(np, np) } }, 0)
  }

  return (
    <div className="relative">
      <textarea ref={textareaRef} value={value} onChange={handleChange} onKeyDown={handleKeyDown} placeholder={placeholder} className={className} />
      {mentionQuery !== null && filteredMembers.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-neutral-200 bg-white shadow-panel">
          {filteredMembers.map((m, i) => (
            <button key={m.id} type="button" onMouseDown={e => { e.preventDefault(); selectMention(m) }}
              className={cn('flex w-full items-center gap-2.5 p-2 text-left transition-colors', i === selectedIdx ? 'bg-brand-50' : 'hover:bg-neutral-50')}>
              <Avatar name={m.name} alias={m.alias} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-neutral-900">{m.name}</div>
                <div className="truncate text-2xs text-neutral-500">@{m.alias}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
