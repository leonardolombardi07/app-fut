import {
  creditedGoals,
  sideStart,
  type MatchEventId,
  type MatchId,
  type LoggingReview,
  type MatchLines,
  type PlayerId,
  type ReviewItem,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Info,
  Pencil,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { isEditable, markPresence, type EditableEvent } from '@/lib/data'
import { cn } from '@/lib/cn'
import { dot, minuteText } from '@/lib/punctuation'
import { itemText } from '../../../../-shared/review/item-text'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { nameOf } from '../../../../-shared/use-squad'
import { describe, LookIcon, lookOf } from '../../../../-shared/match/event-look'
import { EventSheet, startOf } from '../../../../-shared/match/event-sheet'
import { TallySheet } from '../tally-sheet'
import { type SessionDay } from '../use-session-day'
import { useTeamName } from '@/lib/team-label'

const looks: Record<ReviewItem['severity'], { icon: LucideIcon; text: string }> = {
  danger: { icon: CircleAlert, text: 'text-danger' },
  warning: { icon: TriangleAlert, text: 'text-warning' },
  info: { icon: Info, text: 'text-text-muted' },
}

type Editing = { matchId: MatchId; event: EditableEvent }

/**
 * What to complete or check about a pelada's data, each item with its fix in
 * reach: a line opens its form right here, a player is marked with one tap, a
 * match opens its page. Gaps first, then what would take the day further.
 */
export function ReviewList({
  day,
  review,
  onPresence,
}: {
  day: SessionDay
  review: LoggingReview
  /** Opens the list of who came, to mark who missed. */
  onPresence: () => void
}) {
  const intl = useIntl()
  const [editing, setEditing] = useState<Editing>()
  const [tallying, setTallying] = useState(false)
  const { session, play, squad } = day
  const gaps = review.items.filter((item) => item.severity !== 'info')
  const more = review.items.filter((item) => item.severity === 'info')
  const editedMatch = editing && play.matches.find((match) => match.id === editing.matchId)

  function fixes(item: ReviewItem) {
    return (
      <Fixes
        item={item}
        day={day}
        onEdit={setEditing}
        onTally={() => {
          setTallying(true)
        }}
        onPresence={onPresence}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4" data-testid="review-list">
      {review.score !== null && gaps.length === 0 ? (
        <p className="flex items-center gap-2 rounded-2xl border border-border p-3 text-sm font-semibold">
          <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-positive" />
          <FormattedMessage id="dataReview.allGood" />
        </p>
      ) : null}
      {review.score === null ? (
        <EmptyState title={intl.formatMessage({ id: 'dataReview.empty' })} />
      ) : null}
      {gaps.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {gaps.map((item) => (
            <ItemCard key={item.kind} item={item}>
              {fixes(item)}
            </ItemCard>
          ))}
        </ul>
      ) : null}
      {more.length > 0 ? (
        <section className="flex flex-col gap-2" aria-labelledby="review-more">
          <div>
            <h3
              id="review-more"
              className="text-sm font-semibold tracking-wide text-text-muted uppercase"
            >
              <FormattedMessage id="dataReview.more" />
            </h3>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="dataReview.more.hint" />
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {more.map((item) => (
              <ItemCard key={item.kind} item={item}>
                {fixes(item)}
              </ItemCard>
            ))}
          </ul>
        </section>
      ) : null}

      {editing !== undefined && editedMatch !== undefined ? (
        <EventSheet
          draft={{ start: startOf(editing.event), editing: editing.event }}
          match={editedMatch}
          events={play.eventsByMatch.get(editedMatch.id) ?? []}
          squad={squad}
          session={session}
          onClose={() => {
            setEditing(undefined)
          }}
        />
      ) : null}
      <TallySheet
        open={tallying}
        onOpenChange={setTallying}
        sessionId={session.id}
        play={play}
        squad={squad}
      />
    </div>
  )
}

function ItemCard({ item, children }: { item: ReviewItem; children: ReactNode }) {
  const intl = useIntl()
  const look = looks[item.severity]
  const Icon = look.icon
  const { title, hint } = itemText(intl, item)
  return (
    <li
      className="flex flex-col gap-2 rounded-2xl border border-border p-3"
      data-testid={`review-item-${item.kind}`}
    >
      <div className="flex items-start gap-2">
        <Icon aria-hidden="true" className={cn('mt-0.5 size-5 shrink-0', look.text)} />
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-text-muted">{hint}</p>
        </div>
      </div>
      {children}
    </li>
  )
}

/** The way to fix one item, in place where it can be. */
function Fixes({
  item,
  day,
  onEdit,
  onTally,
  onPresence,
}: {
  item: ReviewItem
  day: SessionDay
  onEdit: (editing: Editing) => void
  onTally: () => void
  onPresence: () => void
}) {
  switch (item.kind) {
    case 'goalsWithoutScorer':
    case 'goalsWithoutMinute':
    case 'scorerNotOnSide':
      return <LinesFix matches={item.matches} day={day} onEdit={onEdit} />
    case 'pendingClaims':
      return <MatchLinks matchIds={item.matches.map((row) => row.matchId)} day={day} />
    case 'matchesWithoutLineups':
      return <MatchLinks matchIds={item.matchIds} day={day} />
    case 'absentButPlayed':
      return <PeopleFix playerIds={item.playerIds} day={day} absentToo={false} />
    case 'confirmedNotPlayed':
      return <PeopleFix playerIds={item.playerIds} day={day} absentToo />
    case 'presenceUnchecked':
      return (
        <Button variant="secondary" size="sm" className="self-start" onClick={onPresence}>
          <FormattedMessage id="dataReview.openPresence" />
        </Button>
      )
    case 'nothingLogged':
    case 'tallyAboveMatches':
    case 'tallyUnnamed':
      return (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={onTally} data-testid="review-tally">
            <FormattedMessage id="dataReview.openTally" />
          </Button>
          <MatchesLink day={day} />
        </div>
      )
    case 'logMatches':
      return <MatchesLink day={day} />
  }
}

function MatchesLink({ day }: { day: SessionDay }) {
  return (
    <Link
      to="/app/pelada/$sessionId/partidas"
      params={{ sessionId: day.session.id }}
      className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border px-3 text-sm font-semibold hover:bg-surface-muted"
    >
      <FormattedMessage id="dataReview.openMatches" />
      <ChevronRight aria-hidden="true" className="size-4" />
    </Link>
  )
}

/** Each match's place in the day, from 1. */
function numberOf(day: SessionDay, matchId: MatchId): number {
  return day.play.matches.findIndex((match) => match.id === matchId) + 1
}

function MatchLinks({ matchIds, day }: { matchIds: readonly MatchId[]; day: SessionDay }) {
  const intl = useIntl()
  return (
    <ul className="flex flex-wrap gap-2">
      {matchIds.map((matchId) => (
        <li key={matchId}>
          <Link
            to="/app/pelada/$sessionId/partidas/$matchId"
            params={{ sessionId: day.session.id, matchId }}
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border px-3 text-sm font-semibold hover:bg-surface-muted pointer-fine:min-h-9"
          >
            {intl.formatMessage({ id: 'match.title' }, { number: numberOf(day, matchId) })}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The lines an item is about, by match, each a tap from its form. */
function LinesFix({
  matches,
  day,
  onEdit,
}: {
  matches: readonly MatchLines[]
  day: SessionDay
  onEdit: (editing: Editing) => void
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  return (
    <div className="flex flex-col gap-2">
      {matches.map((row) => {
        const match = day.play.matches.find((candidate) => candidate.id === row.matchId)
        if (!match) return null
        const events = day.play.eventsByMatch.get(match.id) ?? []
        const home = sideStart(match, events, 'home')
        const away = sideStart(match, events, 'away')
        if (!home || !away) return null
        const credited = new Map(creditedGoals(events).map((goal) => [goal.id, goal]))
        const wanted = new Set<MatchEventId>(row.eventIds)
        const lines = events.filter(
          (event): event is EditableEvent => wanted.has(event.id) && isEditable(event),
        )
        const context = { squad: day.squad, match, home, away, teamName, credited }
        return (
          <div key={row.matchId} className="flex flex-col">
            <Link
              to="/app/pelada/$sessionId/partidas/$matchId"
              params={{ sessionId: day.session.id, matchId: match.id }}
              className="inline-flex min-h-9 w-fit items-center gap-1 text-xs font-semibold tracking-wide text-text-muted uppercase hover:underline"
            >
              {intl.formatMessage({ id: 'match.title' }, { number: numberOf(day, match.id) })}
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </Link>
            <ul className="divide-y divide-border">
              {lines.map((event) => {
                const { title } = describe(intl, context, event)
                const team =
                  event.teamId === home.id ? home : event.teamId === away.id ? away : undefined
                const current = event.type === 'goal' ? (credited.get(event.id) ?? event) : event
                return (
                  <li key={event.id}>
                    <button
                      type="button"
                      data-testid="review-line"
                      onClick={() => {
                        onEdit({ matchId: match.id, event: current })
                      }}
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 text-left hover:bg-surface-muted"
                    >
                      <LookIcon look={lookOf(event)} size="sm" />
                      <span className="w-8 shrink-0 text-sm tabular-nums text-text-muted">
                        {event.minute === undefined ? null : minuteText(event.minute)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {title}
                        {team === undefined ? null : (
                          <span className="text-text-muted">
                            {dot}
                            {teamName(team)}
                          </span>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 text-sm font-semibold">
                        <Pencil aria-hidden="true" className="size-4" />
                        <FormattedMessage id="dataReview.fix" />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

/** People to mark: who came, and with `absentToo` who missed. */
function PeopleFix({
  playerIds,
  day,
  absentToo,
}: {
  playerIds: readonly PlayerId[]
  day: SessionDay
  absentToo: boolean
}) {
  const intl = useIntl()
  const attendance = new Map(day.roster.confirmed.map((row) => [row.playerId, row]))
  return (
    <ul className="divide-y divide-border">
      {playerIds.map((playerId) => {
        const person = day.squad.byId.get(playerId)
        const row = attendance.get(playerId)
        const name = nameOf(day.squad, playerId)
        return (
          <li key={playerId} className="flex min-h-12 items-center gap-2 py-1">
            {person ? <PlayerAvatar player={person.player} size="sm" /> : null}
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
            {row === undefined ? null : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="review-present"
                  onClick={() => {
                    markPresence({ attendanceId: row.id, present: true })
                  }}
                >
                  <FormattedMessage id="dataReview.markPresent" />
                  <span className="sr-only">
                    {intl.formatMessage({ id: 'dataReview.markPresent.named' }, { name })}
                  </span>
                </Button>
                {absentToo ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    data-testid="review-absent"
                    onClick={() => {
                      markPresence({ attendanceId: row.id, present: false })
                    }}
                  >
                    <FormattedMessage id="dataReview.markAbsent" />
                    <span className="sr-only">
                      {intl.formatMessage({ id: 'dataReview.markAbsent.named' }, { name })}
                    </span>
                  </Button>
                ) : null}
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
