import { type ComponentProps } from 'react'
import { cn } from '@/lib/cn'

/** No elevation in the base register. */
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn('rounded-2xl border border-border bg-surface p-4', className)}
      {...props}
    />
  )
}

/** `StageCard`'s look, for a whole card that is a link. */
export const stageCardClass =
  'scanlines rounded-2xl border border-stage-line bg-stage p-4 text-on-stage shadow-volt'

/** Celebration register: never near money or trust. */
export function StageCard({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn(stageCardClass, className)} {...props} />
}
