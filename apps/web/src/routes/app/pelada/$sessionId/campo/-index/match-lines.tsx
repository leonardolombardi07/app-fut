import { creditedGoals, sideNow, timelineOf, type Match, type MatchEvent } from '@repo/domain'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { TeamBadge } from '@/components/ui/team-badge'
import { isEditable, removeEvent, teamPicture } from '@/lib/data'
import { minuteText, unknownValue } from '@/lib/punctuation'
import { type AttachMedia } from '../../../../-shared/media/line-media'
import { describe, LookIcon, lookOf } from '../../../../-shared/match/event-look'
import { startOf } from '../../../../-shared/match/event-sheet'
import { LogEvent, type LogDraft } from '../../../../-shared/match/log-event'
import { type SessionDay } from '../../-shared/use-session-day'
import { useTeamName } from '@/lib/team-label'

/**
 * Every line of one match, on the board: a tap on a line opens it to fix
 * (name who scored a goal tapped in a hurry), the bin takes it out, and the
 * "+" adds any kind of line, with photos or videos. Simple on purpose: the
 * full timeline lives on the match's page.
 */
export function MatchLines({
  match,
  events,
  day,
  title,
  titled = true,
  onAttach,
}: {
  match: Match
  events: readonly MatchEvent[]
  day: SessionDay
  /** "Partida 2", over the list. */
  title: string
  /** False where the match is already named just above, as in the day's review. */
  titled?: boolean
  onAttach: AttachMedia | undefined
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const [draft, setDraft] = useState<LogDraft>()
  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  if (!home || !away) return null
  const lines = timelineOf(events)
  const credited = new Map(creditedGoals(events).map((goal) => [goal.id, goal]))
  const context = { squad: day.squad, match, home, away, teamName, credited }
  const addLabel = intl.formatMessage({ id: 'dataReview.lines.add' })

  return (
    <section className="flex flex-col gap-2" data-testid="match-lines">
      <div
        className={
          titled ? 'flex items-center justify-between gap-2' : 'flex items-center justify-end gap-2'
        }
      >
        <h3 className={titled ? 'text-sm font-semibold tracking-wide uppercase' : 'sr-only'}>
          {title}
        </h3>
        <IconButton
          label={addLabel}
          data-testid="lines-add"
          className="size-12 border-2 border-text"
          onClick={() => {
            setDraft({ step: 'pick' })
          }}
        >
          <Plus aria-hidden="true" className="size-6" />
        </IconButton>
      </div>
      {lines.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="dataReview.lines.empty" />
        </p>
      ) : (
        <ol className="divide-y divide-border rounded-2xl border-2 border-text">
          {lines.map((event) => {
            const team =
              event.teamId === home.id ? home : event.teamId === away.id ? away : undefined
            const { title: line, detail } = describe(intl, context, event)
            const current = event.type === 'goal' ? (credited.get(event.id) ?? event) : event
            const body = (
              <>
                <span className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums">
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
                <LookIcon look={lookOf(event)} size="sm" />
                {team === undefined ? null : (
                  <TeamBadge
                    colours={team.colours}
                    picture={teamPicture(team)}
                    name={teamName(team)}
                    size="sm"
                  />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={
                      event.type === 'ownGoal' ? 'font-semibold text-danger' : 'font-semibold'
                    }
                  >
                    {line}
                  </span>
                  {detail === undefined ? null : (
                    <span className="text-sm text-text-muted">{detail}</span>
                  )}
                </span>
              </>
            )
            return (
              <li key={event.id} className="flex items-center gap-1 pr-1">
                {isEditable(current) ? (
                  <button
                    type="button"
                    data-testid="lines-edit"
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left active:bg-surface-muted"
                    onClick={() => {
                      setDraft({
                        step: 'form',
                        draft: { start: startOf(current), editing: current },
                      })
                    }}
                  >
                    {body}
                    <span className="sr-only">
                      <FormattedMessage id="event.edit" />
                    </span>
                  </button>
                ) : (
                  <span className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-2">
                    {body}
                  </span>
                )}
                <IconButton
                  label={intl.formatMessage({ id: 'event.remove' })}
                  data-testid="lines-remove"
                  onClick={() => {
                    removeEvent(event)
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </IconButton>
              </li>
            )
          })}
        </ol>
      )}
      <LogEvent
        draft={draft}
        onDraftChange={setDraft}
        match={match}
        events={events}
        squad={day.squad}
        session={day.session}
        subject={title}
        onAttach={onAttach}
      />
    </section>
  )
}
