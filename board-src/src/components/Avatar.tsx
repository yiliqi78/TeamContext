import { cn, initials } from '@/lib/utils'
import { avatarColorFor } from '@/lib/theme'

interface AvatarProps {
  name?: string | null
  alias?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-5 w-5 text-2xs',
  sm: 'h-7 w-7 text-xs',
  md: 'h-8 w-8 text-sm',
  lg: 'h-10 w-10 text-base',
}

export default function Avatar({
  name,
  alias,
  size = 'md',
  className,
}: AvatarProps) {
  const colorKey = alias || name || '?'
  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-medium ring-2 ring-white',
        SIZE_CLASSES[size],
        avatarColorFor(colorKey),
        className,
      )}
      title={name || alias || ''}
    >
      {initials(name)}
    </div>
  )
}

/**
 * 成员头像组:堆叠显示,超过 max 显示 +N
 */
export function AvatarGroup({
  members,
  max = 4,
  size = 'sm',
}: {
  members: Array<{ name?: string | null; alias?: string | null }>
  max?: number
  size?: AvatarProps['size']
}) {
  const visible = members.slice(0, max)
  const extra = members.length - visible.length
  return (
    <div className="flex -space-x-1.5">
      {visible.map((m, i) => (
        <Avatar key={i} name={m.name} alias={m.alias} size={size} />
      ))}
      {extra > 0 && (
        <div
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-full bg-neutral-100 font-medium text-neutral-600 ring-2 ring-white',
            SIZE_CLASSES[size],
          )}
        >
          +{extra}
        </div>
      )}
    </div>
  )
}
