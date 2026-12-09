import { initials, type OpenCall } from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { CallAction, Requirements } from './call-parts'
import { ago, callTitle, callWhere } from './words'
import { decisionFor, type CallLabels, type Viewer } from './world'
import { CourtFormat } from '../../-shared/places/format-icon'

/** The action sits above the card's stretched link, so the two never fight. */
export function PostCard({
  call,
  labels,
  left,
  viewer,
  now,
  selected,
  onOpen,
}: {
  call: OpenCall
  labels: CallLabels
  /** Places not yet taken: the card is not told who took the others. */
  left: number
  viewer: Viewer
  now: string
  selected: boolean
  onOpen: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const decision = decisionFor(call, viewer)
  const title = callTitle(intl, call, labels)

  return (
    <article
      data-testid={`call-${call.id}`}
      className={cn(
        'relative flex h-full flex-col gap-3 rounded-2xl border bg-surface p-4 transition-colors',
        selected ? 'border-action' : 'border-border hover:border-text-muted',
      )}
    >
      <header className="flex items-center gap-3">
        <Avatar initials={initials(labels.groupName)} shape="square" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{labels.groupName}</p>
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
          {callWhere(intl, format, labels)}
        </p>
      </div>

      {call.note === undefined ? null : (
        <blockquote className="border-l-2 border-border pl-3 text-sm">{call.note}</blockquote>
      )}

      <Facts call={call} labels={labels} />
      <Requirements call={call} decision={decision} compact />

      <div className="mt-auto pt-1">
        <CallAction
          call={call}
          viewerId={viewer.playerId}
          decision={decision}
          left={left}
          onOpen={onOpen}
          place="card"
        />
      </div>
    </article>
  )
}

export function Facts({ call, labels }: { call: OpenCall; labels: CallLabels }) {
  const format = useFormat()
  const facts: { id: string; node: ReactNode }[] = []
  if (call.kind === 'session' && call.pays !== undefined) {
    facts.push({
      id: 'pays',
      node: <FormattedMessage id="discover.pays" values={{ amount: format.money(call.pays) }} />,
    })
  }
  const { about } = labels
  if (about.kind === 'competition') {
    facts.push({
      id: 'format',
      node: <CourtFormat format={about.format} />,
    })
  }
  facts.push({
    id: 'size',
    node: <FormattedMessage id="hub.size" values={{ size: about.playersPerTeam }} />,
  })
  if (
    about.kind === 'competition' &&
    about.entryFee !== undefined &&
    call.kind === 'competitionEntry'
  ) {
    facts.push({
      id: 'fee',
      node: (
        <FormattedMessage
          id="discover.entryFee"
          values={{ amount: format.money(about.entryFee) }}
        />
      ),
    })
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
