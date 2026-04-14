import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import {
  CONTEXT_TYPE_LABELS,
  type ContextItem,
  type Profile,
} from '@/types'
import { TAG_STYLE } from '@/lib/theme'
import { cn, relativeTime } from '@/lib/utils'
import AttachmentDisplay from '@/components/AttachmentDisplay'
import type { Attachment, LinkRef } from '@/lib/storage'

// ============================================================================
// Types
// ============================================================================

type EmbeddedProfile = Profile | Profile[] | null

export type ContextItemWithAuthor = Omit<ContextItem, 'profiles'> & {
  profiles: EmbeddedProfile
}

export function unwrapProfile(p: EmbeddedProfile): Profile | null {
  if (!p) return null
  return Array.isArray(p) ? (p[0] ?? null) : p
}

// ============================================================================
// 轻量 markdown-like 渲染
// ============================================================================

export function renderWithMentions(text: string): React.ReactNode {
  const parts: React.ReactNode[] = []
  const regex =
    /(@[a-zA-Z0-9_\u4e00-\u9fa5]+)|(\*\*[^*\n]+\*\*)|(`[^`\n]+`)|(https?:\/\/[^\s]+)/g
  let lastIdx = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index))
    }
    const full = match[0]
    if (full.startsWith('@')) {
      parts.push(
        <span key={key++} className="rounded bg-brand-50 px-1 font-medium text-brand-700">
          {full}
        </span>,
      )
    } else if (full.startsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-neutral-900">
          {full.slice(2, -2)}
        </strong>,
      )
    } else if (full.startsWith('`')) {
      parts.push(
        <code key={key++} className="rounded bg-neutral-100 px-1 font-mono text-2xs text-neutral-700">
          {full.slice(1, -1)}
        </code>,
      )
    } else if (full.startsWith('http')) {
      const isNutstore = /(^|\/\/)(www\.)?jianguoyun\.com\//.test(full)
      parts.push(
        <a
          key={key++}
          href={full}
          target="_blank"
          rel="noreferrer"
          className={cn(
            'mx-0.5 inline-flex items-center gap-0.5 rounded px-1 font-medium transition-colors',
            isNutstore
              ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200 hover:bg-brand-100'
              : 'text-brand-600 underline hover:text-brand-700',
          )}
        >
          {isNutstore && <span className="text-[9px]">📦</span>}
          {isNutstore ? (
            <span className="max-w-[20ch] truncate">
              {full.replace(/^https?:\/\//, '')}
            </span>
          ) : (
            full
          )}
        </a>,
      )
    }
    lastIdx = match.index + full.length
  }
  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx))
  }
  return parts
}

// ============================================================================
// ContextCard
// ============================================================================

export default function ContextCard({
  item,
  compact,
}: {
  item: ContextItemWithAuthor
  compact?: boolean
}) {
  const [modalOpen, setModalOpen] = useState(false)
  const author = unwrapProfile(item.profiles)
  const isDeliverable = item.type === 'deliverable'
  const isLong = item.content.length > 300
  const shouldCollapse = isDeliverable || isLong

  return (
    <>
      <div
        className={cn(
          'card p-3.5 transition-all',
          !compact && 'shadow-card hover:shadow-card-hover',
          isDeliverable && 'ring-2 ring-purple-200',
          shouldCollapse && 'cursor-pointer',
        )}
        onClick={shouldCollapse ? () => setModalOpen(true) : undefined}
      >
        <div className="flex items-center gap-2">
          <span className={cn('tag', TAG_STYLE[item.type])}>
            {CONTEXT_TYPE_LABELS[item.type]}
          </span>
          <span className="text-2xs text-neutral-400">
            {author?.name ?? '?'} · {relativeTime(item.created_at)}
          </span>
          {isDeliverable && (
            <span className="ml-auto text-2xs font-medium text-purple-600">
              待 review
            </span>
          )}
          {shouldCollapse && !isDeliverable && (
            <span className="ml-auto text-2xs text-neutral-400">
              点击查看 →
            </span>
          )}
        </div>
        {item.title && (
          <div className="mt-1.5 text-sm font-medium text-neutral-900">
            {item.title}
          </div>
        )}
        {!shouldCollapse && (
          <div className="mt-1.5 whitespace-pre-wrap text-xs text-neutral-700">
            {renderWithMentions(item.content)}
          </div>
        )}
        {shouldCollapse && (
          <div className="mt-1 line-clamp-2 text-xs text-neutral-500">
            {item.content.slice(0, 120)}...
          </div>
        )}
        {!shouldCollapse && (
          <AttachmentDisplay
            attachments={
              (item.metadata as Record<string, unknown>)
                ?.attachments as Attachment[] | undefined
            }
            links={
              (item.metadata as Record<string, unknown>)
                ?.links as LinkRef[] | undefined
            }
          />
        )}
      </div>

      {modalOpen && (
        <ContextDetailModal
          item={item}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  )
}

// ============================================================================
// ContextDetailModal
// ============================================================================

function ContextDetailModal({
  item,
  onClose,
}: {
  item: ContextItemWithAuthor
  onClose: () => void
}) {
  const author = unwrapProfile(item.profiles)

  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [onClose])

  function handleDownload() {
    const filename =
      (item.title || 'context').replace(/[/\\?%*:|"<>]/g, '_') + '.md'
    const blob = new Blob([item.content], {
      type: 'text/markdown;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-6 pt-[8vh]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-xl bg-white shadow-panel"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-neutral-150 p-5">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex items-center gap-2">
              <span className={cn('tag', TAG_STYLE[item.type])}>
                {CONTEXT_TYPE_LABELS[item.type]}
              </span>
              <span className="text-2xs text-neutral-400">
                {author?.name ?? '?'} · {relativeTime(item.created_at)}
              </span>
            </div>
            {item.title && (
              <h3 className="text-lg font-semibold text-neutral-900">
                {item.title}
              </h3>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-4 shrink-0 rounded p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-5">
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">
            {renderWithMentions(item.content)}
          </div>
          <AttachmentDisplay
            attachments={
              (item.metadata as Record<string, unknown>)
                ?.attachments as Attachment[] | undefined
            }
            links={
              (item.metadata as Record<string, unknown>)
                ?.links as LinkRef[] | undefined
            }
          />
        </div>

        <div className="flex items-center justify-between border-t border-neutral-150 px-5 py-3">
          <div className="text-2xs text-neutral-400">
            {item.content.length.toLocaleString()} 字符
          </div>
          <button
            type="button"
            onClick={handleDownload}
            className="btn btn-outline btn-sm"
          >
            <Download className="h-3 w-3" />
            下载 Markdown
          </button>
        </div>
      </div>
    </div>
  )
}
