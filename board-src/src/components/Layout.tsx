import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  ChevronRight,
  Inbox as InboxIcon,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  Settings,
  BookOpen,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/store/auth'
import { cn } from '@/lib/utils'
import { STATUS_DOT_CLASS } from '@/lib/theme'
import Avatar from '@/components/Avatar'
import type { Project } from '@/types'

export default function Layout() {
  const profile = useAuth(s => s.profile)
  const signOut = useAuth(s => s.signOut)
  const navigate = useNavigate()

  const [projects, setProjects] = useState<Project[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    void loadProjects()
    void loadUnread()

    // Realtime:侧栏跟随 projects/notifications 变动
    const channel = supabase
      .channel('layout-sidebar')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects' },
        () => void loadProjects(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => void loadUnread(),
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  async function loadProjects() {
    const { data } = await supabase
      .from('projects')
      .select('id,name,status,deadline,owner_id')
      .order('created_at', { ascending: false })
    setProjects((data ?? []) as Project[])
  }

  async function loadUnread() {
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('read', false)
    setUnreadCount(count ?? 0)
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const active = projects.filter(p => p.status === 'active')
  const delivered = projects.filter(p => p.status === 'delivered')
  const archived = projects.filter(p => p.status === 'archived')

  return (
    <div className="flex h-full bg-neutral-50">
      <aside className="flex w-64 flex-col border-r border-neutral-200 bg-white">
        {/* Brand */}
        <div className="px-4 pb-3 pt-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white">
              <span className="text-base font-bold">T</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-neutral-900">
                TeamContext
              </div>
              <div className="text-2xs text-neutral-500">团队 context 协作</div>
            </div>
          </Link>
        </div>

        {/* Search */}
        <div className="px-3 pb-2 pt-1">
          <SearchBox />
        </div>

        {/* Main nav */}
        <nav className="space-y-0.5 px-2 py-2">
          <NavItem to="/" icon={<LayoutGrid className="h-4 w-4" />}>
            团队本周
          </NavItem>
          <NavItem
            to="/inbox"
            icon={<InboxIcon className="h-4 w-4" />}
            badge={unreadCount > 0 ? unreadCount : undefined}
          >
            收件箱
          </NavItem>
        </nav>

        {/* Projects */}
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          <SectionHeader
            label="项目"
            action={
              <button
                type="button"
                onClick={() => navigate('/projects/new')}
                className="rounded p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
                title="新建项目"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            }
          />
          {active.length === 0 && (
            <div className="px-3 py-2 text-2xs text-neutral-400">
              还没有活跃项目
            </div>
          )}
          {active.map(p => (
            <ProjectLink key={p.id} project={p} />
          ))}

          {delivered.length > 0 && (
            <>
              <SectionHeader label="已交付" />
              {delivered.map(p => (
                <ProjectLink key={p.id} project={p} />
              ))}
            </>
          )}

          {archived.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowArchived(!showArchived)}
                className="mt-3 flex w-full items-center gap-1 px-3 py-1 text-2xs font-semibold uppercase tracking-wide text-neutral-400 hover:text-neutral-600"
              >
                <ChevronRight
                  className={cn(
                    'h-3 w-3 transition-transform',
                    showArchived && 'rotate-90',
                  )}
                />
                已归档 ({archived.length})
              </button>
              {showArchived &&
                archived.map(p => <ProjectLink key={p.id} project={p} />)}
            </>
          )}
        </div>

        {/* About link */}
        <div className="px-3 pb-2">
          <Link
            to="/about"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <BookOpen className="h-3.5 w-3.5" />
            关于 TeamContext
          </Link>
        </div>

        {/* User area */}
        <div className="border-t border-neutral-200 p-2">
          <div className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-neutral-50">
            <Avatar name={profile?.name} alias={profile?.alias} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-neutral-900">
                {profile?.name ?? '...'}
              </div>
              <div className="truncate text-2xs text-neutral-500">
                @{profile?.alias ?? '?'}
              </div>
            </div>
            <Link
              to="/profile"
              className="rounded p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
              title="个人设置"
            >
              <Settings className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
              title="登出"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}

// ---- sub components ----

function NavItem({
  to,
  icon,
  badge,
  children,
}: {
  to: string
  icon: ReactNode
  badge?: number
  children: ReactNode
}) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors',
          isActive
            ? 'bg-neutral-900 text-white'
            : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
        )
      }
    >
      {icon}
      <span className="flex-1">{children}</span>
      {badge !== undefined && (
        <span className="badge badge-brand bg-brand-500 text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </NavLink>
  )
}

function SectionHeader({
  label,
  action,
}: {
  label: string
  action?: ReactNode
}) {
  return (
    <div className="mt-4 flex items-center justify-between px-3 pb-1">
      <div className="text-2xs font-semibold uppercase tracking-wide text-neutral-400">
        {label}
      </div>
      {action}
    </div>
  )
}

function SearchBox() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!q.trim()) return
    navigate(`/search?q=${encodeURIComponent(q.trim())}`)
  }

  return (
    <form onSubmit={handleSubmit} className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
      <input
        type="text"
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="搜索项目 / 内容..."
        className="input input-sm pl-8"
      />
    </form>
  )
}

function ProjectLink({ project }: { project: Project }) {
  return (
    <NavLink
      to={`/projects/${project.id}`}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors',
          isActive
            ? 'bg-brand-50 text-brand-700'
            : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
        )
      }
    >
      <span className={cn('dot', STATUS_DOT_CLASS[project.status])} />
      <span className="min-w-0 flex-1 truncate">{project.name}</span>
    </NavLink>
  )
}
