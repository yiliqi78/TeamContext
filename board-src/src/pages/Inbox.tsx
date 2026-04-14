import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AtSign,
  Bell,
  CheckCheck,
  Inbox as InboxIcon,
  MessageCircle,
  Package,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Notification, NotificationType } from '@/types'
import { cn, relativeTime } from '@/lib/utils'

type TabKey = 'all' | 'mention' | 'update' | 'other'

const TAB_LABEL: Record<TabKey, string> = {
  all: '全部',
  mention: '@我的',
  update: '项目更新',
  other: '其他',
}

const TAB_ICON: Record<TabKey, React.ReactNode> = {
  all: <InboxIcon className="h-3.5 w-3.5" />,
  mention: <AtSign className="h-3.5 w-3.5" />,
  update: <Bell className="h-3.5 w-3.5" />,
  other: <Package className="h-3.5 w-3.5" />,
}

const TYPE_ICON: Record<NotificationType, React.ReactNode> = {
  mention: <AtSign className="h-3.5 w-3.5" />,
  invite: <Package className="h-3.5 w-3.5" />,
  update: <Bell className="h-3.5 w-3.5" />,
  deadline: <MessageCircle className="h-3.5 w-3.5" />,
  delivered: <CheckCheck className="h-3.5 w-3.5" />,
}

const TYPE_COLOR: Record<NotificationType, string> = {
  mention: 'bg-amber-100 text-amber-700',
  invite: 'bg-purple-100 text-purple-700',
  update: 'bg-brand-100 text-brand-700',
  deadline: 'bg-rose-100 text-rose-700',
  delivered: 'bg-emerald-100 text-emerald-700',
}

function matchesTab(n: Notification, tab: TabKey): boolean {
  if (tab === 'all') return true
  if (tab === 'mention') return n.type === 'mention'
  if (tab === 'update') return n.type === 'update'
  if (tab === 'other')
    return n.type === 'delivered' || n.type === 'invite' || n.type === 'deadline'
  return false
}

export default function Inbox() {
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<TabKey>('all')
  const [marking, setMarking] = useState(false)

  useEffect(() => {
    void load()
  }, [])

  async function load() {
    setLoading(true)
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    setItems((data ?? []) as Notification[])
    setLoading(false)
  }

  async function markRead(id: string) {
    await supabase.from('notifications').update({ read: true }).eq('id', id)
    setItems(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)))
  }

  async function markAllRead() {
    setMarking(true)
    const unreadIds = items.filter(n => !n.read).map(n => n.id)
    if (unreadIds.length > 0) {
      await supabase
        .from('notifications')
        .update({ read: true })
        .in('id', unreadIds)
      setItems(prev => prev.map(n => ({ ...n, read: true })))
    }
    setMarking(false)
  }

  const counts = useMemo(() => {
    const c: Record<TabKey, number> = {
      all: 0,
      mention: 0,
      update: 0,
      other: 0,
    }
    for (const n of items) {
      if (n.read) continue
      c.all++
      if (n.type === 'mention') c.mention++
      else if (n.type === 'update') c.update++
      else c.other++
    }
    return c
  }, [items])

  const filtered = items.filter(n => matchesTab(n, tab))
  const unreadTotal = counts.all

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 md:px-10 md:py-10">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            收件箱
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            所有项目的通知汇总 · {unreadTotal} 条未读
          </p>
        </div>
        {unreadTotal > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            disabled={marking}
            className="btn btn-outline btn-sm"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            全部标记已读
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-4 flex items-center gap-1 border-b border-neutral-200">
        {(['all', 'mention', 'update', 'other'] as TabKey[]).map(t => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'flex items-center gap-1.5 px-3 pb-2 pt-1 text-sm font-medium transition-colors',
              tab === t
                ? 'border-b-2 border-brand-500 text-brand-700'
                : 'border-b-2 border-transparent text-neutral-500 hover:text-neutral-900',
            )}
          >
            {TAB_ICON[t]}
            {TAB_LABEL[t]}
            {counts[t] > 0 && (
              <span
                className={cn(
                  'badge',
                  tab === t ? 'badge-brand' : 'badge-neutral',
                )}
              >
                {counts[t]}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading && <div className="text-sm text-neutral-500">载入中...</div>}

      {!loading && filtered.length === 0 && (
        <div className="card flex flex-col items-center gap-2 p-12 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
            <InboxIcon className="h-5 w-5" />
          </div>
          <div className="text-sm text-neutral-500">
            {tab === 'all' ? '没有通知' : `没有 ${TAB_LABEL[tab]} 通知`}
          </div>
        </div>
      )}

      <div className="space-y-2">
        {filtered.map(n => {
          const payload = (n.payload || {}) as Record<string, unknown>
          const projectName = payload.project_name as string | undefined
          const authorName = payload.author_name as string | undefined
          const target = n.project_id ? `/projects/${n.project_id}` : '/'
          return (
            <Link
              key={n.id}
              to={target}
              onClick={() => {
                if (!n.read) void markRead(n.id)
              }}
              className={cn(
                'card-interactive block p-4',
                !n.read && 'border-brand-200 bg-brand-50/30',
              )}
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-md',
                    TYPE_COLOR[n.type],
                  )}
                >
                  {TYPE_ICON[n.type]}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-neutral-900">
                      {n.title}
                    </span>
                    {!n.read && <span className="dot dot-delivered" />}
                  </div>
                  {n.body && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600">
                      {n.body}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2 text-2xs text-neutral-400">
                    <span>{relativeTime(n.created_at)}</span>
                    {projectName && (
                      <>
                        <span>·</span>
                        <span>{projectName}</span>
                      </>
                    )}
                    {authorName && (
                      <>
                        <span>·</span>
                        <span>by {authorName}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
