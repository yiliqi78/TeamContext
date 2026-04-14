import { supabase } from '@/lib/supabase'

export const BUCKET = 'context-attachments'
export const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB
export const MAX_FILES_PER_ITEM = 5

export const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'text/plain',
  'text/markdown',
])

export interface Attachment {
  type: 'image' | 'file'
  path: string
  name: string
  size: number
  mime: string
}

export interface LinkRef {
  type: 'nutstore' | 'external'
  url: string
  title: string
}

export function classifyFile(mime: string): 'image' | 'file' {
  return mime.startsWith('image/') ? 'image' : 'file'
}

export function isNutstoreUrl(url: string): boolean {
  return /^(https?:\/\/)?(www\.)?jianguoyun\.com\//.test(url.trim())
}

export async function uploadFile(
  projectId: string,
  file: File,
): Promise<Attachment> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`${file.name} 超过 10 MB 限制`)
  }
  if (!ALLOWED_MIME.has(file.type)) {
    throw new Error(`${file.name} 类型不允许 (${file.type || '未知'})`)
  }

  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2)
  const safeName = file.name.replace(/[^\w.\-]+/g, '_').slice(0, 100)
  const path = `${projectId}/${uuid}-${safeName}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    upsert: false,
    cacheControl: '3600',
  })

  if (error) throw new Error(error.message)

  return {
    type: classifyFile(file.type),
    path,
    name: file.name,
    size: file.size,
    mime: file.type,
  }
}

export async function signUrls(
  paths: string[],
  expires = 3600,
): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, expires)
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[teamc storage] signUrls error', error)
    return {}
  }
  const map: Record<string, string> = {}
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) {
      map[item.path] = item.signedUrl
    }
  }
  return map
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
