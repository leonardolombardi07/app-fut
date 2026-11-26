import { initials, spotsLeft, type OpenCall } from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { CallAction, Requirements } from './call-parts'
import { ago, callTitle, callWhere } from './words'
import { decisionFor, type Subject, type Viewer } from './world'

/**
 * One call in the feed, read like a post: who asks, what for, when and where,
 * and the one action. The whole card opens the details; the action inside it
 * sits above that link, so the two never fight.
 */
export function PostCard({
  call,
  subject,
  viewer,
  now,
  selected,
  onOpen,
}: {
  call: OpenCall
  subject: Subject
  viewer: Viewer
  now: string
  selected: boolean
  onOpen: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const decision = decisionFor(call, viewer)
  const left = spotsLeft(call)
  const title = callTitle(intl, call, subject)

  return (
    <article
      data-testid={`call-${call.id}`}
      className={cn(
        'relative flex h-full flex-col gap-3 rounded-2xl border bg-surface p-4 transition-colors',
        selected ? 'border-action' : 'border-border hover:border-text-muted',
      )}
    >
      <header className="flex items-center gap-3">
        <Avatar initials={initials(subject.group.name)} shape="square" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{subject.group.name}</p>
          <p className="truncate text-xs text-text-muted">
            <FormattedMessage id={`discover.kind.${call.kind}`} />
            {dot}
            {ago(intl, call.openedAt, now)}
          </p>
        </div>
        <Badge tone={left > 0 ? 'positive' : 'neutral'}>
          {left > 0 ? (
            <FormattedMessage
              id={call.kind === 'competitionEntry' ? 'discover.spots.teams' : 'discover.spots'}
              values={{ count: left }}
            />
          ) : (
            <FormattedMessage id="discover.filled.short" />
          )}
        </Badge>
      </header>

      <div className="flex flex-col gap-1">
        <h2 className="text-lg leading-tight font-semibold">
          {/* Stretched over the card: the card is the tap target, and this names it. */}
          <button
            type="button"
            aria-pressed={selected}
            data-testid={`open-${call.id}`}
            onClick={onOpen}
            className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none after:focus-visible:outline-2 after:focus-visible:outline-action"
          >
            {title}
          </button>
        </h2>
        <p className="text-sm text-text-muted first-letter:uppercase">
          {callWhere(intl, format, subject)}
        </p>
      </div>

      {call.note === undefined ? null : (
        <blockquote className="border-l-2 border-border pl-3 text-sm">{call.note}</blockquote>
      )}

      <Facts call={call} subject={subject} />
      <Requirements call={call} decision={decision} compact />

      <div className="mt-auto pt-1">
        <CallAction
          call={call}
          viewerId={viewer.playerId}
          decision={decision}
          onOpen={onOpen}
          place="card"
        />
      </div>
    </article>
  )
}

/** The plain numbers people decide on: pay, entry fee, size. */
export function Facts({ call, subject }: { call: OpenCall; subject: Subject }) {
  const format = useFormat()
  const facts: { id: string; node: ReactNode }[] = []
  if (call.kind === 'session' && call.pays !== undefined) {
    facts.push({
      id: 'pays',
      node: <FormattedMessage id="discover.pays" values={{ amount: format.money(call.pays) }} />,
    })
  }
  if (subject.kind === 'session') {
    facts.push({
      id: 'size',
      node: <FormattedMessage id="hub.size" values={{ size: subject.session.playersPerTeam }} />,
    })
  } else {
    facts.push({
      id: 'format',
      node: <FormattedMessage id={`format.${subject.competition.format}`} />,
    })
    facts.push({
      id: 'size',
      node: (
        <FormattedMessage id="hub.size" values={{ size: subject.competition.playersPerTeam }} />
      ),
    })
    if (subject.competition.entryFee !== undefined && call.kind === 'competitionEntry') {
      facts.push({
        id: 'fee',
        node: (
          <FormattedMessage
            id="discover.entryFee"
            values={{ amount: format.money(subject.competition.entryFee) }}
          />
        ),
      })
    }
  }
  return (
    <p className="text-sm font-semibold">
      {facts.map((fact, index) => (
        <span key={fact.id}>
          {index === 0 ? null : dot}
          {fact.node}
        </span>
      ))}
    </p>
  )
}
