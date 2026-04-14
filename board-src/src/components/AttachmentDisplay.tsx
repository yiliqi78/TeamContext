import { useEffect, useState } from 'react'
import { Download, FileText, Image as ImageIcon, Link2, X } from 'lucide-react'
import {
  formatFileSize,
  signUrls,
  type Attachment,
  type LinkRef,
} from '@/lib/storage'
import { cn } from '@/lib/utils'

export default function AttachmentDisplay({
  attachments,
  links,
}: {
  attachments?: Attachment[]
  links?: LinkRef[]
}) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [lightbox, setLightbox] = useState<string | null>(null)

  useEffect(() => {
    if (!attachments || attachments.length === 0) return
    const paths = attachments.map(a => a.path)
    void signUrls(paths).then(setUrls)
  }, [attachments])

  useEffect(() => {
    if (!lightbox) return
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [lightbox])

  const hasAttachments = attachments && attachments.length > 0
  const hasLinks = links && links.length > 0
  if (!hasAttachments && !hasLinks) return null

  const images = (attachments ?? []).filter(a => a.type === 'image')
  const files = (attachments ?? []).filter(a => a.type === 'file')

  return (
    <div className="mt-2.5 space-y-1.5">
      {/* 图片网格 */}
      {images.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((img, i) => {
            const url = urls[img.path]
            return (
              <button
                key={i}
                type="button"
                onClick={() => url && setLightbox(url)}
                className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-md border border-neutral-200 bg-neutral-100"
                title={img.name}
              >
                {url ? (
                  <img
                    src={url}
                    alt={img.name}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-neutral-300">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* 其他文件 */}
      {files.map((file, i) => {
        const url = urls[file.path]
        return (
          <a
            key={`f-${i}`}
            href={url ?? '#'}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-md border border-neutral-200 bg-white p-2 text-2xs transition-colors hover:border-brand-300 hover:bg-brand-50"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
            <span className="min-w-0 flex-1 truncate font-medium text-neutral-700">
              {file.name}
            </span>
            <span className="shrink-0 text-neutral-400">
              {formatFileSize(file.size)}
            </span>
            <Download className="h-3 w-3 shrink-0 text-neutral-400" />
          </a>
        )
      })}

      {/* Links */}
      {(links ?? []).map((link, i) => (
        <a
          key={`l-${i}`}
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className={cn(
            'flex items-center gap-2 rounded-md p-2 text-2xs transition-colors',
            link.type === 'nutstore'
              ? 'border border-brand-200 bg-brand-50 hover:bg-brand-100'
              : 'border border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50',
          )}
        >
          <Link2
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              link.type === 'nutstore' ? 'text-brand-600' : 'text-neutral-400',
            )}
          />
          <span className="min-w-0 flex-1 truncate font-medium text-neutral-700">
            {link.title}
          </span>
          <span
            className={cn(
              'shrink-0 badge',
              link.type === 'nutstore' ? 'badge-brand' : 'badge-neutral',
            )}
          >
            {link.type === 'nutstore' ? '坚果云' : '外链'}
          </span>
        </a>
      ))}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-8"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white/80 backdrop-blur hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightbox}
            alt=""
            className="max-h-full max-w-full object-contain"
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  )
}
