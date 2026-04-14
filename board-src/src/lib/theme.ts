import type { ContextType, ProjectStatus } from '@/types'

/**
 * Context type → 彩色样式映射
 * 对应参考图里那些彩色分类标签(Website / Design / App / Planning)
 * 每种类型给一组呼应的配色
 */
export const TAG_STYLE: Record<ContextType, string> = {
  brief:       'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
  update:      'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  deliverable: 'bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-200',
  feedback:    'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
}

/**
 * Context type → 图标点(用于 timeline 显示,比 tag 更轻)
 */
export const TAG_DOT_CLASS: Record<ContextType, string> = {
  brief:       'bg-brand-500',
  update:      'bg-emerald-500',
  deliverable: 'bg-purple-500',
  feedback:    'bg-amber-500',
}

/**
 * Project status → 样式
 */
export const STATUS_BADGE: Record<ProjectStatus, string> = {
  active:    'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  delivered: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
  archived:  'bg-neutral-100 text-neutral-600 ring-1 ring-inset ring-neutral-200',
}

export const STATUS_DOT_CLASS: Record<ProjectStatus, string> = {
  active:    'bg-emerald-500',
  delivered: 'bg-brand-500',
  archived:  'bg-neutral-300',
}

/**
 * 成员头像的柔和背景色(基于 alias 哈希轮转)
 * 避免所有头像都是一个颜色
 */
const AVATAR_PALETTE = [
  'bg-brand-100 text-brand-700',
  'bg-emerald-100 text-emerald-700',
  'bg-purple-100 text-purple-700',
  'bg-amber-100 text-amber-700',
  'bg-pink-100 text-pink-700',
  'bg-sky-100 text-sky-700',
  'bg-rose-100 text-rose-700',
  'bg-teal-100 text-teal-700',
]

export function avatarColorFor(key: string | null | undefined): string {
  if (!key) return AVATAR_PALETTE[0]!
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length]!
}

/**
 * 将 ISO 日期计算为"距今 N 天"(负数 = 已过期,正数 = 剩余)
 */
export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null
  const target = new Date(iso).getTime()
  const now = Date.now()
  return Math.floor((target - now) / (1000 * 60 * 60 * 24))
}

/**
 * Deadline 紧急度 → 样式
 */
export function deadlineStyle(
  iso: string | null | undefined,
): { label: string; className: string } {
  const d = daysUntil(iso)
  if (d === null) return { label: '无 ddl', className: 'text-neutral-400' }
  if (d < 0) return { label: `逾期 ${-d} 天`, className: 'text-rose-600 font-medium' }
  if (d === 0) return { label: '今天', className: 'text-rose-600 font-medium' }
  if (d <= 2) return { label: `${d} 天后`, className: 'text-amber-600 font-medium' }
  if (d <= 7) return { label: `${d} 天后`, className: 'text-neutral-700' }
  return { label: `${d} 天后`, className: 'text-neutral-500' }
}
