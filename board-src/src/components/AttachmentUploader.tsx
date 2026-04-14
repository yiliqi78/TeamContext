import { useRef, useState } from 'react'
import { Link2, Paperclip, X } from 'lucide-react'
import {
  MAX_FILES_PER_ITEM,
  formatFileSize,
  isNutstoreUrl,
  uploadFile,
  type Attachment,
  type LinkRef,
} from '@/lib/storage'
import { cn } from '@/lib/utils'

export default function AttachmentUploader({
  projectId,
  attachments,
  links,
  onAttachmentsChange,
  onLinksChange,
}: {
  projectId: string
  attachments: Attachment[]
  links: LinkRef[]
  onAttachmentsChange: (a: Attachment[]) => void
  onLinksChange: (l: LinkRef[]) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showLinkForm, setShowLinkForm] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkTitle, setLinkTitle] = useState('')

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setError(null)
    const remaining = MAX_FILES_PER_ITEM - attachments.length
    if (remaining <= 0) {
      setError(`单条最多 ${MAX_FILES_PER_ITEM} 个附件`)
      return
    }
    const toUpload = Array.from(files).slice(0, remaining)
    setUploading(true)
    const newAttachments = [...attachments]
    for (const file of toUpload) {
      try {
        const att = await uploadFile(projectId, file)
        newAttachments.push(att)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
        break
      }
    }
    onAttachmentsChange(newAttachments)
    setUploading(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  function addLink() {
    const url = linkUrl.trim()
    if (!url) return
    const type: LinkRef['type'] = isNutstoreUrl(url) ? 'nutstore' : 'external'
    onLinksChange([
      ...links,
      { type, url, title: linkTitle.trim() || url },
    ])
    setLinkUrl('')
    setLinkTitle('')
    setShowLinkForm(false)
  }

  function removeAttachment(idx: number) {
    onAttachmentsChange(attachments.filter((_, i) => i !== idx))
  }

  function removeLink(idx: number) {
    onLinksChange(links.filter((_, i) => i !== idx))
  }

  const slotsLeft = MAX_FILES_PER_ITEM - attachments.length

  return (
    <div className="space-y-1.5">
      {/* Buttons row */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || slotsLeft <= 0}
          className="btn btn-ghost btn-sm"
          title={`剩余 ${slotsLeft} 个位置`}
        >
          <Paperclip className="h-3 w-3" />
          {uploading ? '上传中...' : '附加文件'}
        </button>
        <button
          type="button"
          onClick={() => setShowLinkForm(!showLinkForm)}
          className="btn btn-ghost btn-sm"
        >
          <Link2 className="h-3 w-3" />
          链接(坚果云 / 外部)
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.docx,.xlsx,.pptx,.doc,.xls,.ppt,.txt,.md"
          onChange={e => void handleFiles(e.target.files)}
          className="hidden"
        />
      </div>

      {/* Link inline form */}
      {showLinkForm && (
        <div className="space-y-1.5 rounded-md border border-neutral-200 bg-neutral-25 p-2">
          <input
            type="url"
            value={linkUrl}
            onChange={e => setLinkUrl(e.target.value)}
            placeholder="https://www.jianguoyun.com/p/... 或其他链接"
            className="input input-sm"
            autoFocus
          />
          <input
            type="text"
            value={linkTitle}
            onChange={e => setLinkTitle(e.target.value)}
            placeholder="标题(可选,如 课件_v2.pptx)"
            className="input input-sm"
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => setShowLinkForm(false)}
              className="btn btn-ghost btn-sm"
            >
              取消
            </button>
            <button
              type="button"
              onClick={addLink}
              disabled={!linkUrl.trim()}
              className="btn btn-brand btn-sm"
            >
              添加
            </button>
          </div>
          {linkUrl && isNutstoreUrl(linkUrl) && (
            <div className="text-2xs text-brand-600">
              ✓ 识别为坚果云链接,会显示坚果云标签
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-2xs text-rose-700">
          {error}
        </div>
      )}

      {/* Preview:已附加的文件和链接 */}
      {(attachments.length > 0 || links.length > 0) && (
        <div className="space-y-1">
          {attachments.map((a, i) => (
            <div
              key={`att-${i}`}
              className="flex items-center gap-2 rounded-md border border-neutral-200 bg-white p-1.5 text-2xs"
            >
              <Paperclip className="h-3 w-3 shrink-0 text-neutral-400" />
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
              <span className="shrink-0 text-neutral-400">
                {formatFileSize(a.size)}
              </span>
              <button
                type="button"
                onClick={() => removeAttachment(i)}
                className="shrink-0 text-neutral-400 hover:text-rose-600"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {links.map((l, i) => (
            <div
              key={`lnk-${i}`}
              className="flex items-center gap-2 rounded-md border border-neutral-200 bg-white p-1.5 text-2xs"
            >
              <Link2 className="h-3 w-3 shrink-0 text-neutral-400" />
              <span className="min-w-0 flex-1 truncate">{l.title}</span>
              <span
                className={cn(
                  'shrink-0 badge',
                  l.type === 'nutstore' ? 'badge-brand' : 'badge-neutral',
                )}
              >
                {l.type === 'nutstore' ? '坚果云' : '外链'}
              </span>
              <button
                type="button"
                onClick={() => removeLink(i)}
                className="shrink-0 text-neutral-400 hover:text-rose-600"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
