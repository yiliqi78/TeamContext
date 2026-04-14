import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FolderKanban, Search as SearchIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { ContextItem, ContextType, Profile, Project } from '@/types'
import {
  CONTEXT_TYPE_LABELS,
  PROJECT_STATUS_LABELS,
} from '@/types'
import { STATUS_BADGE, TAG_STYLE } from '@/lib/theme'
import { cn, relativeTime } from '@/lib/utils'

interface ContextHit
  extends Omit<ContextItem, 'profiles'> {
  profiles: Profile | Profile[] | null
  projects: { id: string; name: string } | { id: string; name: string }[] | null
}

function unwrap<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null
  return Array.isArray(v) ? (v[0] ?? null) : v
}

export default function Search() {
  const [params] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''

  const [projects, setProjects] = useState<Project[]>([])
  const [items, setItems] = useState<ContextHit[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!q) return
    setLoading(true)
    void search(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  async function search(query: string) {
    const pattern = `*${query.replace(/[*%_]/g, '')}*`
    const [projRes, itemRes] = await Promise.all([
      supabase
        .from('projects')
        .select('*')
        .or(`name.ilike.${pattern},description.ilike.${pattern}`)
        .limit(20),
      supabase
        .from('context_items')
        .select(
          '*,profiles!author_id(id,name,alias),projects(id,name)',
        )
        .or(`title.ilike.${pattern},content.ilike.${pattern}`)
        .order('created_at', { ascending: false })
        .limit(30),
    ])
    setProjects((projRes.data ?? []) as Project[])
    setItems((itemRes.data ?? []) as unknown as ContextHit[])
    setLoading(false)
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 md:px-10 md:py-10">
      <div className="mb-6 flex items-center gap-2 text-sm text-neutral-500">
        <SearchIcon className="h-4 w-4" />
        {q ? (
          <>
            搜索 <span className="font-medium text-neutral-900">"{q}"</span>
          </>
        ) : (
          '请输入搜索关键词'
        )}
      </div>

      {loading && <div className="text-sm text-neutral-500">搜索中...</div>}

      {!loading && q && (
        <>
          {/* Projects */}
          {projects.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                项目 ({projects.length})
              </h2>
              <div className="space-y-2">
                {projects.map(p => (
                  <Link
                    key={p.id}
                    to={`/projects/${p.id}`}
                    className="card-interactive flex items-center gap-3 p-4"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-md bg-neutral-100 text-neutral-500">
                      <FolderKanban className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-neutral-900">
                          {p.name}
                        </span>
                        <span
                          className={cn('badge', STATUS_BADGE[p.status])}
                        >
                          {PROJECT_STATUS_LABELS[p.status]}
                        </span>
                      </div>
                      {p.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-neutral-500">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Context items */}
          {items.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                Context 内容 ({items.length})
              </h2>
              <div className="space-y-2">
                {items.map(item => {
                  const author = unwrap(item.profiles)
                  const project = unwrap(item.projects)
                  return (
                    <Link
                      key={item.id}
                      to={project ? `/projects/${project.id}` : '/'}
                      className="card-interactive block p-4"
                    >
                      <div className="mb-1.5 flex items-center gap-2">
                        <span
                          className={cn('tag', TAG_STYLE[item.type as ContextType])}
                        >
                          {CONTEXT_TYPE_LABELS[item.type as ContextType]}
                        </span>
                        <span className="text-2xs text-neutral-400">
                          {project?.name ?? '?'} · {author?.name ?? '?'} ·{' '}
                          {relativeTime(item.created_at)}
                        </span>
                      </div>
                      {item.title && (
                        <div className="text-sm font-medium text-neutral-900">
                          {item.title}
                        </div>
                      )}
                      <div className="line-clamp-2 text-xs text-neutral-600">
                        {item.content}
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {projects.length === 0 && items.length === 0 && (
            <div className="card p-12 text-center text-sm text-neutral-500">
              没有找到匹配的内容
            </div>
          )}
        </>
      )}
    </div>
  )
}
