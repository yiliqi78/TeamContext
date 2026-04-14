import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar,
  CheckCircle2,
  Clock,
  MessageCircle,
  Plus,
  Users,
  BookOpen,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/store/auth'
import type { Profile, Project } from '@/types'
import { PROJECT_STATUS_LABELS } from '@/types'
import {
  STATUS_BADGE,
  daysUntil,
  deadlineStyle,
} from '@/lib/theme'
import { cn, relativeTime } from '@/lib/utils'
import Avatar, { AvatarGroup } from '@/components/Avatar'

// 带 members 的项目视图类型
// 注:Supabase JS 对 embedded 关系的类型推断会把 one-to-one 也当数组,
// 所以 profiles 这里同时支持 Profile | Profile[] | null,用 unwrapProfile 统一处理
type EmbeddedProfile = Profile | Profile[] | null

interface ProjectWithMembers extends Project {
  project_members: Array<{
    role: 'owner' | 'collaborator'
    profiles: EmbeddedProfile
  }>
  item_count?: number
  last_update?: string | null
}

function unwrapProfile(p: EmbeddedProfile): Profile | null {
  if (!p) return null
  return Array.isArray(p) ? (p[0] ?? null) : p
}

interface DashboardStats {
  activeCount: number
  unreadCount: number
  mentionCount: number
  upcomingCount: number
}

export default function Dashboard() {
  const user = useAuth(s => s.user)
  const [projects, setProjects] = useState<ProjectWithMembers[]>([])
  const [stats, setStats] = useState<DashboardStats>({
    activeCount: 0,
    unreadCount: 0,
    mentionCount: 0,
    upcomingCount: 0,
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void load()

    // Realtime: projects / context_items 变动时 refresh dashboard
    const channel = supabase
      .channel('dashboard-overview')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects' },
        () => void load(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'context_items' },
        () => void load(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_members' },
        () => void load(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => void load(),
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function load() {
    setLoading(true)
    try {
      // 项目 + 成员 + 最近一条 update
      const [projRes, notifRes, mentionRes] = await Promise.all([
        supabase
          .from('projects')
          .select(
            'id,name,description,status,deadline,owner_id,created_at,updated_at,project_members(role,profiles(id,name,alias,her_instance_id))',
          )
          .order('created_at', { ascending: false }),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('read', false),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('read', false)
          .eq('type', 'mention'),
      ])

      const rawList = (projRes.data ?? []) as unknown as ProjectWithMembers[]

      // 并行查每个项目的 item_count + last update(粗粒度进度)
      const counts = await Promise.all(
        rawList.map(p =>
          supabase
            .from('context_items')
            .select('id,created_at', {
              count: 'exact',
            })
            .eq('project_id', p.id)
            .order('created_at', { ascending: false })
            .limit(1),
        ),
      )

      const enriched = rawList.map((p, i) => ({
        ...p,
        item_count: counts[i]?.count ?? 0,
        last_update: counts[i]?.data?.[0]?.created_at ?? null,
      }))

      setProjects(enriched)

      const active = enriched.filter(p => p.status === 'active')
      const upcoming = active.filter(p => {
        const d = daysUntil(p.deadline)
        return d !== null && d >= 0 && d <= 7
      })

      setStats({
        activeCount: active.length,
        unreadCount: notifRes.count ?? 0,
        mentionCount: mentionRes.count ?? 0,
        upcomingCount: upcoming.length,
      })
    } finally {
      setLoading(false)
    }
  }

  const activeProjects = projects.filter(p => p.status === 'active')

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8 md:px-10 md:py-10">
      {/* Header */}
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-neutral-900">
            团队本周
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500">
            从所有活跃项目自动聚合的协作概览
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/about"
            className="btn btn-ghost"
          >
            <BookOpen className="h-4 w-4" />
            了解更多
          </Link>
          <Link to="/projects/new" className="btn btn-primary">
            <Plus className="h-4 w-4" />
            新建项目
          </Link>
        </div>
      </div>

      {/* Stats strip */}
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="活跃项目"
          value={stats.activeCount}
          tone="brand"
        />
        <StatCard
          icon={<MessageCircle className="h-4 w-4" />}
          label="@我的未读"
          value={stats.mentionCount}
          tone={stats.mentionCount > 0 ? 'warning' : 'muted'}
        />
        <StatCard
          icon={<Clock className="h-4 w-4" />}
          label="一周内到期"
          value={stats.upcomingCount}
          tone={stats.upcomingCount > 0 ? 'danger' : 'muted'}
        />
        <StatCard
          icon={<Users className="h-4 w-4" />}
          label="全部未读通知"
          value={stats.unreadCount}
          tone="muted"
        />
      </div>

      {/* Active projects grid */}
      {loading && (
        <div className="text-sm text-neutral-500">载入中...</div>
      )}

      {!loading && activeProjects.length === 0 && (
        <div className="card flex flex-col items-center gap-3 p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
            <Plus className="h-5 w-5" />
          </div>
          <div className="text-sm text-neutral-500">团队本周还没有活跃项目</div>
          <Link to="/projects/new" className="btn btn-brand btn-sm">
            创建第一个项目
          </Link>
        </div>
      )}

      {!loading && activeProjects.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeProjects.map(p => (
            <ProjectCard
              key={p.id}
              project={p}
              currentUserId={user?.id ?? null}
            />
          ))}
        </div>
      )}

      {/* Delivered / Archived 汇总(折叠显示)*/}
      {!loading &&
        projects.filter(p => p.status !== 'active').length > 0 && (
          <div className="mt-12">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">
              其他
            </h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {projects
                .filter(p => p.status !== 'active')
                .map(p => (
                  <MiniProjectCard key={p.id} project={p} />
                ))}
            </div>
          </div>
        )}
    </div>
  )
}

// ============================================================================
// Sub components
// ============================================================================

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode
  label: string
  value: number
  tone: 'brand' | 'warning' | 'danger' | 'muted'
}) {
  const toneClass = {
    brand: 'bg-brand-50 text-brand-700',
    warning: 'bg-amber-50 text-amber-700',
    danger: 'bg-rose-50 text-rose-700',
    muted: 'bg-neutral-100 text-neutral-600',
  }[tone]

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2">
        <div
          className={cn(
            'flex h-7 w-7 items-center justify-center rounded-md',
            toneClass,
          )}
        >
          {icon}
        </div>
        <div className="text-xs font-medium text-neutral-500">{label}</div>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900">
        {value}
      </div>
    </div>
  )
}

function ProjectCard({
  project,
  currentUserId,
}: {
  project: ProjectWithMembers
  currentUserId: string | null
}) {
  const members = project.project_members || []
  const owner = unwrapProfile(
    members.find(m => m.role === 'owner')?.profiles ?? null,
  )
  const collaborators = members
    .filter(m => m.role === 'collaborator')
    .map(m => unwrapProfile(m.profiles))
    .filter((p): p is Profile => p !== null)
  const isOwner = project.owner_id === currentUserId
  const ddl = deadlineStyle(project.deadline)
  const itemCount = project.item_count ?? 0
  const progress = Math.min(itemCount / 10, 1)

  return (
    <Link
      to={`/projects/${project.id}`}
      className="card-interactive group block p-5"
    >
      {/* Title + status */}
      <div className="mb-2 flex items-start justify-between gap-2">
        <h3 className="text-md font-semibold text-neutral-900 group-hover:text-brand-700">
          {project.name}
        </h3>
        <span className={cn('badge', STATUS_BADGE[project.status])}>
          {PROJECT_STATUS_LABELS[project.status]}
        </span>
      </div>

      {/* Description */}
      {project.description && (
        <p className="line-clamp-2 text-xs text-neutral-500">
          {project.description}
        </p>
      )}

      {/* Owner + collaborators */}
      <div className="mt-4 flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          {owner && <Avatar name={owner.name} alias={owner.alias} size="sm" />}
          <div className="min-w-0">
            <div className="text-2xs text-neutral-400">Owner</div>
            <div className="truncate text-xs font-medium text-neutral-700">
              {owner?.name ?? '?'}
              {isOwner && <span className="ml-1 text-brand-600">(我)</span>}
            </div>
          </div>
        </div>
        {collaborators.length > 0 && (
          <>
            <div className="text-neutral-300">{'\u2192'}</div>
            <AvatarGroup members={collaborators} max={4} size="sm" />
          </>
        )}
      </div>

      {/* Progress bar */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-2xs text-neutral-500">
          <span>活跃度</span>
          <span>{itemCount} 条 context</span>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-neutral-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-500 transition-all"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>

      {/* Meta row */}
      <div className="mt-4 flex items-center justify-between text-2xs">
        <div className={cn('flex items-center gap-1', ddl.className)}>
          <Calendar className="h-3 w-3" />
          {ddl.label}
        </div>
        <div className="text-neutral-400">
          {project.last_update
            ? `更新于 ${relativeTime(project.last_update)}`
            : '无更新'}
        </div>
      </div>
    </Link>
  )
}

function MiniProjectCard({ project }: { project: ProjectWithMembers }) {
  return (
    <Link
      to={`/projects/${project.id}`}
      className="card-interactive flex items-center gap-3 p-3"
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-neutral-700">
          {project.name}
        </div>
        <div className="text-2xs text-neutral-400">
          {PROJECT_STATUS_LABELS[project.status]}
        </div>
      </div>
    </Link>
  )
}
