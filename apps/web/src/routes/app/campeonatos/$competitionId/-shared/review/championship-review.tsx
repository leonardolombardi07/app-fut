import {
  creditedGoals,
  displayName,
  goalsCount,
  loggingReview,
  neutralScore,
  sideNow,
  teamRoster,
  type Competition,
  type CompetitionId,
  type LoggingReview,
  type Match,
  type MatchId,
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
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { isEditable, useCompetition, usePlayers, type EditableEvent } from '@/lib/data'
import { useChampionship, type Championship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { minuteText, versus } from '@/lib/punctuation'
import { useOpenSide, type OpenSide } from '../../../../-shared/player-peek'
import { itemText } from '../../../../-shared/review/item-text'
import { ReviewButton } from '../../../../-shared/review/review-button'
import { ReviewSummary } from '../../../../-shared/review/review-summary'
import { SideView } from '../../../../-shared/side-view'
import { type Squad, type SquadPlayer } from '../../../../-shared/use-squad'
/* The match log's form is the pelada's: a championship game has no page of its own yet. */
import {
  describe,
  LookIcon,
  lookOf,
} from '../../../../pelada/$sessionId/partidas/-shared/event-look'
import { EventSheet, startOf } from '../../../../pelada/$sessionId/partidas/-shared/event-sheet'

/*
 * The data assistant of a championship (C6.4), for its organizers: the same
 * review as a pelada's, game by game. A championship has no day total and no
 * presence; a W.O. or a game whose goals do not count is left out.
 */

const looks: Record<ReviewItem['severity'], { icon: LucideIcon; text: string }> = {
  danger: { icon: CircleAlert, text: 'text-danger' },
  warning: { icon: TriangleAlert, text: 'text-warning' },
  info: { icon: Info, text: 'text-text-muted' },
}

function useChampionshipReview(championship: Championship): LoggingReview {
  const { competition, matches, events } = championship
  return useMemo(() => {
    const rosters = new Map(competition.teams.map((team) => [team.id, teamRoster(team)]))
    return loggingReview({
      matches: matches.filter(
        (match) => match.status === 'finished' && goalsCount(match, events.get(match.id) ?? []),
      ),
      eventsByMatch: events,
      rosters,
      over: false,
      lineups: false,
    })
  }, [competition.teams, matches, events])
}

/** The header's way in, beside the championship's other icons. */
export function ChampionshipReview({ competition }: { competition: Competition }) {
  const openSide = useOpenSide()
  if (openSide === undefined) return null
  return (
    <Suspense fallback={<span aria-hidden="true" className="size-11 shrink-0" />}>
      <Trigger competition={competition} openSide={openSide} />
    </Suspense>
  )
}

function Trigger({ competition, openSide }: { competition: Competition; openSide: OpenSide }) {
  const championship = useChampionship(competition)
  const review = useChampionshipReview(championship)
  if (review.score === null) return null
  return (
    <ReviewButton
      review={review}
      onOpen={() => {
        openReview(openSide, competition.id)
      }}
    />
  )
}

function openReview(openSide: OpenSide, competitionId: CompetitionId): void {
  openSide(`review-${competitionId}`, (close) => (
    <ReviewSide competitionId={competitionId} onClose={close} />
  ))
}

function ReviewSide({
  competitionId,
  onClose,
}: {
  competitionId: CompetitionId
  onClose: () => void
}) {
  const competition = useCompetition(competitionId)
  if (competition === undefined) return null
  return <OpenReviewSide competition={competition} onClose={onClose} />
}

/**
 * Everyone who may be named in a game, as the line form needs them: each
 * team's roster. Skill is not read here, so nothing about the group is computed.
 */
function useCompetitionSquad(competition: Competition): Squad {
  const players = usePlayers()
  return useMemo(() => {
    const byId = new Map<PlayerId, SquadPlayer>()
    for (const player of players.values()) {
      byId.set(player.id, {
        id: player.id,
        position: player.position,
        rating: neutralScore,
        player,
        name: displayName(player),
        score: null,
        attributes: {},
        available: true,
      })
    }
    const ids = [...new Set(competition.teams.flatMap(teamRoster))]
    const pool = ids.flatMap((id) => byId.get(id) ?? [])
    return { byId, pool, poolIds: pool.map((person) => person.id) }
  }, [players, competition.teams])
}

type Editing = { matchId: MatchId; event: EditableEvent }

/** A game logged without lineups could have been anyone on either roster, and no one else. */
function sidesOf(squad: Squad, competition: Competition, match: Match): Squad {
  const ids = new Set(
    competition.teams
      .filter((team) => team.id === match.homeTeamId || team.id === match.awayTeamId)
      .flatMap(teamRoster),
  )
  const pool = squad.pool.filter((person) => ids.has(person.id))
  return { ...squad, pool, poolIds: pool.map((person) => person.id) }
}

function OpenReviewSide({
  competition,
  onClose,
}: {
  competition: Competition
  onClose: () => void
}) {
  const intl = useIntl()
  const championship = useChampionship(competition)
  const review = useChampionshipReview(championship)
  const squad = useCompetitionSquad(competition)
  const [editing, setEditing] = useState<Editing>()
  const editedMatch = editing && championship.matches.find((match) => match.id === editing.matchId)
  const gaps = review.items.filter((item) => item.severity !== 'info')
  const more = review.items.filter((item) => item.severity === 'info')

  function card(item: ReviewItem): ReactNode {
    return (
      <ItemCard key={item.kind} item={item}>
        <Fixes item={item} championship={championship} squad={squad} onEdit={setEditing} />
      </ItemCard>
    )
  }

  return (
    <SideView
      title={intl.formatMessage({ id: 'review.title' })}
      kicker={competition.name}
      onClose={onClose}
      testId="review-side"
    >
      <div className="flex flex-col gap-5">
        <ReviewSummary
          review={review}
          lead={intl.formatMessage({ id: 'review.lead.championship' })}
        />
        {review.score === null ? (
          <EmptyState title={intl.formatMessage({ id: 'review.empty' })} />
        ) : gaps.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border border-border p-3 text-sm font-semibold">
            <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-positive" />
            <FormattedMessage id="review.allGood" />
          </p>
        ) : (
          <ul className="flex flex-col gap-3">{gaps.map(card)}</ul>
        )}
        {more.length > 0 ? (
          <section className="flex flex-col gap-2" aria-labelledby="review-more">
            <div>
              <h3
                id="review-more"
                className="text-sm font-semibold tracking-wide text-text-muted uppercase"
              >
                <FormattedMessage id="review.more" />
              </h3>
              <p className="text-sm text-text-muted">
                <FormattedMessage id="review.more.hint" />
              </p>
            </div>
            <ul className="flex flex-col gap-3">{more.map(card)}</ul>
          </section>
        ) : null}
      </div>
      {editing !== undefined && editedMatch !== undefined ? (
        <EventSheet
          draft={{ start: startOf(editing.event), editing: editing.event }}
          match={editedMatch}
          events={championship.events.get(editedMatch.id) ?? []}
          squad={sidesOf(squad, competition, editedMatch)}
          session={competition}
          poolLabel={intl.formatMessage({ id: 'review.pool.teams' })}
          onClose={() => {
            setEditing(undefined)
          }}
        />
      ) : null}
    </SideView>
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

function gameName(championship: Championship, matchId: MatchId): string {
  const match = championship.matches.find((row) => row.id === matchId)
  if (!match) return ''
  const home = championship.teams.get(match.homeTeamId)?.name ?? ''
  const away = championship.teams.get(match.awayTeamId)?.name ?? ''
  return `${home} ${versus} ${away}`
}

function Fixes({
  item,
  championship,
  squad,
  onEdit,
}: {
  item: ReviewItem
  championship: Championship
  squad: Squad
  onEdit: (editing: Editing) => void
}) {
  switch (item.kind) {
    case 'goalsWithoutScorer':
    case 'goalsWithoutMinute':
    case 'scorerNotOnSide':
      return (
        <LinesFix
          matches={item.matches}
          championship={championship}
          squad={squad}
          onEdit={onEdit}
        />
      )
    case 'pendingClaims':
      return <GamesLink championship={championship} />
    /* A pelada's own: a championship has no day total, no presence and no lineup editor. */
    case 'matchesWithoutLineups':
    case 'nothingLogged':
    case 'presenceUnchecked':
    case 'confirmedNotPlayed':
    case 'absentButPlayed':
    case 'tallyAboveMatches':
    case 'tallyUnnamed':
    case 'logMatches':
      return null
  }
}

function GamesLink({ championship }: { championship: Championship }) {
  return (
    <Link
      to="/app/campeonatos/$competitionId/jogos"
      params={{ competitionId: championship.competition.id }}
      className="inline-flex min-h-9 w-fit items-center gap-1 rounded-full border border-border px-3 text-sm font-semibold hover:bg-surface-muted"
    >
      <FormattedMessage id="championship.area.games" />
      <ChevronRight aria-hidden="true" className="size-4" />
    </Link>
  )
}

/** The lines an item is about, game by game, each a tap from its form. */
function LinesFix({
  matches,
  championship,
  squad,
  onEdit,
}: {
  matches: readonly MatchLines[]
  championship: Championship
  squad: Squad
  onEdit: (editing: Editing) => void
}) {
  const intl = useIntl()
  return (
    <div className="flex flex-col gap-2">
      {matches.map((row) => {
        const match = championship.matches.find((candidate) => candidate.id === row.matchId)
        if (!match) return null
        const events = championship.events.get(match.id) ?? []
        const home = sideNow(match, events, 'home')
        const away = sideNow(match, events, 'away')
        if (!home || !away) return null
        const credited = new Map(creditedGoals(events).map((goal) => [goal.id, goal]))
        const wanted = new Set(row.eventIds)
        const lines = events.filter(
          (event): event is EditableEvent => wanted.has(event.id) && isEditable(event),
        )
        const context = { squad, match, home, away, credited }
        return (
          <div key={row.matchId} className="flex flex-col">
            <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              {gameName(championship, match.id)}
            </p>
            <ul className="divide-y divide-border">
              {lines.map((event) => {
                const { title } = describe(intl, context, event)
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
                      <span className="w-8 shrink-0 text-sm text-text-muted tabular-nums">
                        {event.minute === undefined ? null : minuteText(event.minute)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">{title}</span>
                      <span className="inline-flex items-center gap-1 text-sm font-semibold">
                        <Pencil aria-hidden="true" className="size-4" />
                        <FormattedMessage id="review.fix" />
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
