import {
  creditedGoals,
  sideStart,
  timelineOf,
  type GoalEvent,
  type Match,
  type MatchEvent,
  type PlayEvent,
} from '@repo/domain'
import { ArrowLeftRight, Pencil, Plus, RectangleVertical, Trash2, Volleyball } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { KitBadge } from '@/components/ui/kit-badge'
import { removeEvent } from '@/lib/data'
import { minuteText, unknownValue } from '@/lib/punctuation'
import { SubstitutionSheet } from '../../../-shared/substitution-sheet'
import { type SessionDay } from '../../../-shared/use-session-day'
import { nameOf } from '../../../../../-shared/use-squad'
import { EventSheet, type EventDraft } from './event-sheet'

const icons = { goal: Volleyball, card: RectangleVertical, substitution: ArrowLeftRight }

/** The match line by line. Any detail can be added, fixed or taken out later. */
export function Timeline({
  match,
  events,
  day,
  editable,
}: {
  match: Match
  events: readonly MatchEvent[]
  day: SessionDay
  editable: boolean
}) {
  const intl = useIntl()
  const { squad } = day
  const [draft, setDraft] = useState<EventDraft>()
  const [substituting, setSubstituting] = useState(false)

  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return null

  const lines = timelineOf(events)
  /* Shows who a confirmed claim credited. */
  const credited = new Map<string, GoalEvent>(creditedGoals(events).map((goal) => [goal.id, goal]))

  function describe(event: PlayEvent): { title: string; detail: string | undefined } {
    if (event.type === 'goal') {
      const scorerId = credited.get(event.id)?.scorerId
      return {
        title:
          scorerId === undefined
            ? intl.formatMessage({ id: 'event.goal.unknown' })
            : intl.formatMessage({ id: 'event.goal.by' }, { name: nameOf(squad, scorerId) }),
        detail:
          event.assistId === undefined
            ? undefined
            : intl.formatMessage(
                { id: 'event.assist.by' },
                { name: nameOf(squad, event.assistId) },
              ),
      }
    }
    if (event.type === 'card') {
      return {
        title: intl.formatMessage(
          { id: `play.card.done.${event.card}` },
          { name: nameOf(squad, event.playerId) },
        ),
        detail: undefined,
      }
    }
    const { change } = event
    switch (change.kind) {
      case 'swap':
        return {
          title: intl.formatMessage({ id: 'event.sub.in' }, { name: nameOf(squad, change.inId) }),
          detail: intl.formatMessage(
            { id: 'event.sub.out' },
            { name: nameOf(squad, change.outId) },
          ),
        }
      case 'in':
        return {
          title: intl.formatMessage({ id: 'event.sub.in' }, { name: nameOf(squad, change.inId) }),
          detail: undefined,
        }
      case 'out':
        return {
          title: intl.formatMessage({ id: 'event.sub.out' }, { name: nameOf(squad, change.outId) }),
          detail: undefined,
        }
      case 'position':
        return {
          title: intl.formatMessage(
            { id: 'event.sub.position' },
            { a: nameOf(squad, change.playerId), b: nameOf(squad, change.withId) },
          ),
          detail: undefined,
        }
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {editable ? (
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="secondary"
            className="px-2"
            data-testid="add-goal"
            onClick={() => {
              setDraft({ type: 'goal' })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="event.goal" />
          </Button>
          <Button
            variant="secondary"
            className="px-2"
            data-testid="add-card"
            onClick={() => {
              setDraft({ type: 'card' })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="event.card" />
          </Button>
          <Button
            variant="secondary"
            className="px-2"
            data-testid="add-sub"
            onClick={() => {
              setSubstituting(true)
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="event.sub" />
          </Button>
        </div>
      ) : null}

      {lines.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'match.timeline.empty' })} />
      ) : (
        <ol className="divide-y divide-border" data-testid="timeline">
          {lines.map((event) => {
            const team = event.teamId === home.id ? home : away
            const { title, detail } = describe(event)
            const Icon = icons[event.type]
            return (
              <li key={event.id} className="flex items-center gap-2 py-2">
                <span className="w-9 shrink-0 text-right text-sm font-semibold">
                  {event.minute === undefined ? (
                    <>
                      <span aria-hidden="true">{unknownValue}</span>
                      <span className="sr-only">
                        <FormattedMessage id="event.minute.unknown" />
                      </span>
                    </>
                  ) : (
                    minuteText(event.minute)
                  )}
                </span>
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                <KitBadge kit={team.kit} colours={team.colours} name={team.name} size="sm" />
                <span className="sr-only">{team.name}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">{title}</p>
                  {detail === undefined ? null : (
                    <p className="text-sm break-words text-text-muted">{detail}</p>
                  )}
                  {event.type === 'goal' && event.note !== undefined ? (
                    <p className="text-sm break-words text-text-muted italic">{event.note}</p>
                  ) : null}
                </div>
                {editable && event.type === 'goal' ? (
                  <IconButton
                    label={intl.formatMessage({ id: 'event.edit' })}
                    data-testid="event-edit"
                    onClick={() => {
                      setDraft({ type: 'goal', editing: credited.get(event.id) ?? event })
                    }}
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                  </IconButton>
                ) : null}
                {editable ? (
                  <IconButton
                    label={intl.formatMessage({ id: 'event.remove' })}
                    data-testid="event-remove"
                    onClick={() => {
                      removeEvent(event)
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </IconButton>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}

      <EventSheet
        draft={draft}
        match={match}
        events={events}
        squad={squad}
        onClose={() => {
          setDraft(undefined)
        }}
      />
      <SubstitutionSheet
        open={substituting}
        onOpenChange={setSubstituting}
        match={match}
        events={events}
        squad={squad}
      />
    </div>
  )
}
