import {
  creditedGoals,
  inExtraTime,
  type LineMedia,
  type MatchEventId,
  sideStart,
  formationChanges,
  timelineOf,
  type GoalEvent,
  type Match,
  type MatchEvent,
  type PlayerId,
} from '@repo/domain'
import {
  ArrowLeftRight,
  Clapperboard,
  Ellipsis,
  Pencil,
  RectangleVertical,
  Trash2,
  Volleyball,
} from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { TeamBadge } from '@/components/ui/team-badge'
import { MarkdownText } from '@/components/ui/markdown'
import { isEditable, removeEvent, teamPicture } from '@/lib/data'
import { minuteText, unknownValue } from '@/lib/punctuation'
import { describe, LookIcon, lookOf } from './event-look'
import { startOf, type MatchLength } from './event-sheet'
import { LogEvent, type LogDraft } from './log-event'
import { useMediaViewer } from '../media/viewer-search'
import { PlayerLink } from '../player-peek'
import { type AttachMedia } from '../media/line-media'
import { type Squad } from '../use-squad'
import { useTeamName } from '@/lib/team-label'

/** The match line by line. Any detail can be added, fixed or taken out later. */
export function Timeline({
  match,
  events,
  squad,
  session,
  editable,
  mediaByLine,
  onAttach,
}: {
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  /** How long its matches are meant to last: the pelada's or the championship's. */
  session: MatchLength
  editable: boolean
  /** Photos and videos that show each line, by the line's id. */
  mediaByLine: ReadonlyMap<MatchEventId, readonly LineMedia[]>
  /** Offers photos and videos with a new or edited line. */
  onAttach?: AttachMedia | undefined
}) {
  const intl = useIntl()
  const viewer = useMediaViewer()
  const [draft, setDraft] = useState<LogDraft>()

  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return null

  /* Where someone stands is in the log, not in the story: only who edits the lines sees those. */
  const told = formationChanges(match, events)
  const lines = timelineOf(events).filter(
    (event) =>
      editable ||
      event.type !== 'substitution' ||
      event.change.kind !== 'arrange' ||
      told.has(event.id),
  )
  /* Extra-time goals come last (`timelineOf`): a divider says where they start. */
  const firstExtra = lines.findIndex(
    (event) => (event.type === 'goal' || event.type === 'ownGoal') && inExtraTime(event, events),
  )
  /* Shows who a confirmed claim credited. */
  const credited = new Map<string, GoalEvent>(creditedGoals(events).map((goal) => [goal.id, goal]))
  const teamName = useTeamName()
  const context = { squad, match, home, away, teamName, credited }

  return (
    <div className="flex flex-col gap-3">
      {editable ? (
        /* Under the thumb on a phone, held at the bottom; at the top of the sidebar from desktop. */
        <div
          className="bottom-over-nav sticky z-10 order-last grid grid-cols-4 gap-2 bg-surface py-2 lg:top-0 lg:bottom-auto lg:order-first"
          role="group"
          aria-label={intl.formatMessage({ id: 'event.pick.title' })}
        >
          <Quick
            testId="add-goal"
            icon={<Volleyball aria-hidden="true" className="size-5" />}
            onClick={() => {
              setDraft({ step: 'form', draft: { start: { type: 'goal' } } })
            }}
          >
            <FormattedMessage id="event.goal" />
          </Quick>
          <Quick
            testId="add-card"
            icon={<RectangleVertical aria-hidden="true" className="size-5" />}
            onClick={() => {
              setDraft({ step: 'form', draft: { start: { type: 'card', card: 'yellow' } } })
            }}
          >
            <FormattedMessage id="event.card" />
          </Quick>
          <Quick
            testId="add-sub"
            icon={<ArrowLeftRight aria-hidden="true" className="size-5" />}
            onClick={() => {
              setDraft({ step: 'substitution' })
            }}
          >
            <FormattedMessage id="event.sub" />
          </Quick>
          <Quick
            testId="add-more"
            icon={<Ellipsis aria-hidden="true" className="size-5" />}
            onClick={() => {
              setDraft({ step: 'pick' })
            }}
          >
            <FormattedMessage id="event.more" />
          </Quick>
        </div>
      ) : null}

      {lines.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'match.timeline.empty' })} />
      ) : (
        <ol className="divide-y divide-border" data-testid="timeline">
          {lines.map((event, index) => {
            const team =
              event.teamId === undefined ? undefined : event.teamId === home.id ? home : away
            const { title, detail } = describe(intl, context, event, personLink)
            return (
              <Fragment key={event.id}>
                {index === firstExtra ? (
                  <li
                    className="py-2 text-xs font-semibold tracking-wide text-text-muted uppercase"
                    data-testid="timeline-extra-time"
                  >
                    <FormattedMessage id="result.timeline.extraTime" />
                  </li>
                ) : null}
                <li className="flex items-start gap-2 py-3" data-testid={`line-${event.type}`}>
                  <span className="flex min-h-8 w-9 shrink-0 items-center justify-end text-sm font-semibold tabular-nums">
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
                  <span className="flex min-h-8 items-center">
                    <LookIcon look={lookOf(event)} />
                  </span>
                  <span className="flex min-h-8 w-6 shrink-0 items-center">
                    {team === undefined ? null : (
                      <>
                        <TeamBadge
                          colours={team.colours}
                          picture={teamPicture(team)}
                          name={teamName(team)}
                          size="sm"
                        />
                        <span className="sr-only">{teamName(team)}</span>
                      </>
                    )}
                  </span>
                  <div className="flex min-h-8 min-w-0 flex-1 flex-col justify-center">
                    <p
                      className={
                        event.type === 'ownGoal'
                          ? 'font-semibold break-words text-danger'
                          : 'font-semibold break-words'
                      }
                    >
                      {title}
                    </p>
                    {detail === undefined ? null : (
                      <p className="text-sm break-words text-text-muted">{detail}</p>
                    )}
                    {event.type !== 'substitution' && event.description !== undefined ? (
                      <MarkdownText
                        source={event.description}
                        size="sm"
                        tone="muted"
                        className="mt-1"
                        data-testid="event-description-text"
                      />
                    ) : null}
                    <LineMediaButton
                      media={mediaByLine.get(event.id)}
                      onOpen={(line) => {
                        viewer.show(
                          line.media.id,
                          line.atMs === undefined ? undefined : line.atMs / 1000,
                        )
                      }}
                    />
                  </div>
                  {editable && isEditable(event) ? (
                    <IconButton
                      label={intl.formatMessage({ id: 'event.edit' })}
                      data-testid="event-edit"
                      className="pointer-fine:size-8"
                      onClick={() => {
                        const current =
                          event.type === 'goal' ? (credited.get(event.id) ?? event) : event
                        setDraft({
                          step: 'form',
                          draft: { start: startOf(current), editing: current },
                        })
                      }}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                    </IconButton>
                  ) : null}
                  {editable ? (
                    <IconButton
                      label={intl.formatMessage({ id: 'event.remove' })}
                      data-testid="event-remove"
                      className="pointer-fine:size-8"
                      onClick={() => {
                        removeEvent(event)
                      }}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </IconButton>
                  ) : null}
                </li>
              </Fragment>
            )
          })}
        </ol>
      )}

      {editable ? (
        <LogEvent
          draft={draft}
          onDraftChange={setDraft}
          match={match}
          events={events}
          squad={squad}
          session={session}
          onAttach={onAttach}
        />
      ) : null}
    </div>
  )
}

/** A name in a line opens the player beside the match. */
function personLink(playerId: PlayerId, name: string): ReactNode {
  return (
    <PlayerLink playerId={playerId} className="underline-offset-4 hover:underline">
      {name}
    </PlayerLink>
  )
}

/** One of the common lines, a tap away: the icon over its name where it is narrow, beside it where there is room. */
function Quick({
  icon,
  testId,
  onClick,
  children,
}: {
  icon: ReactNode
  testId: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant="secondary"
      className="min-h-14 flex-col gap-1 rounded-2xl px-1 text-sm @md:min-h-11 @md:flex-row @md:gap-2 @md:rounded-full @md:text-base"
      data-testid={testId}
      onClick={onClick}
    >
      {icon}
      {children}
    </Button>
  )
}

/** The way from a line to the footage that shows it, at the moment it happens when known. */
function LineMediaButton({
  media,
  onOpen,
}: {
  media: readonly LineMedia[] | undefined
  onOpen: (line: LineMedia) => void
}) {
  const first = media?.[0]
  if (media === undefined || first === undefined) return null
  return (
    <button
      type="button"
      onClick={() => {
        onOpen(first)
      }}
      className="mt-1 inline-flex min-h-9 w-fit items-center gap-1.5 rounded-full border border-border px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
      data-testid="line-media"
    >
      <Clapperboard aria-hidden="true" className="size-4" />
      <FormattedMessage id="media.line.open" values={{ count: media.length }} />
    </button>
  )
}
