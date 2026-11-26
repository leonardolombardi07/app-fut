import { type MessageKey } from '@repo/i18n'
import { Ban, Heart, Users, type LucideIcon } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'
import { type Relation } from './board-state'

const marks = {
  apart: { icon: Ban, label: 'board.relation.apart' },
  friend: { icon: Heart, label: 'board.relation.friend' },
  known: { icon: Users, label: 'board.relation.known' },
} as const satisfies Record<Exclude<Relation, 'none'>, { icon: LucideIcon; label: MessageKey }>

export function RelationMark({ relation, className }: { relation: Relation; className?: string }) {
  if (relation === 'none') return null
  const { icon: Icon, label } = marks[relation]
  return (
    <span className="inline-flex shrink-0">
      <Icon aria-hidden="true" className={cn('size-3.5', className)} />
      <span className="sr-only">
        <FormattedMessage id={label} />
      </span>
    </span>
  )
}
