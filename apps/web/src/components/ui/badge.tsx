import { type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type BadgeTone = 'neutral' | 'positive' | 'warning' | 'danger'

const tones: Record<BadgeTone, string> = {
  neutral: 'border-border text-text-muted',
  positive: 'border-positive text-positive',
  warning: 'border-warning text-warning',
  danger: 'border-danger text-danger',
}

/** One status, always with words: the tone supports the text, never replaces it. */
export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
