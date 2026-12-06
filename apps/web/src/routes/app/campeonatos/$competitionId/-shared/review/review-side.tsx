import {
  creditedGoals,
  sideNow,
  teamRoster,
  type Competition,
  type CompetitionId,
  type Match,
  type MatchId,
  type MatchLines,
  type ReviewItem,
} from '@repo/domain'
import {
  CircleAlert,
  CircleCheck,
  Info,
  Pencil,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { FieldHelp } from '@/components/ui/field'
import { isEditable, useCompetition, type EditableEvent } from '@/lib/data'
import { useChampionship, type Championship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { minuteText, versus } from '@/lib/punctuation'
import { itemText } from '../../../../-shared/review/item-text'
import { ReviewSummary } from '../../../../-shared/review/review-summary'
import { SideView } from '../../../../-shared/side-view'
import { type Squad } from '../../../../-shared/use-squad'
import { describe, LookIcon, lookOf } from '../../../../-shared/match/event-look'
import { EventSheet, startOf } from '../../../../-shared/match/event-sheet'
import { useCompetitionSquad } from '../competition-squad'
import { useChampionshipReview } from './use-championship-review'
import { TeamNamesProvider, teamNameById, type TeamNamer, useTeamName } from '@/lib/team-label'

/** The assistant's list beside the screen. Loaded on demand: the header carries only the icon. */
const looks: Record<ReviewItem['severity'], { icon: LucideIcon; text: string }> = {
  danger: { icon: CircleAlert, text: 'text-danger' },
  warning: { icon: TriangleAlert, text: 'text-warning' },
  info: { icon: Info, text: 'text-text-muted' },
}

export function ReviewSide({
  competitionId,
  onClose,
}: {
  competitionId: CompetitionId
  onClose: () => void
}) {
  const competition = useCompetition(competitionId)
  if (competition === undefined) return null
  /* Opened from the header, outside the screen's numbering: it brings its own. */
  return (
    <TeamNamesProvider place={{ kind: 'competition', competition }}>
      <OpenReviewSide competition={competition} onClose={onClose} />
    </TeamNamesProvider>
  )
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
  const review = useChampionshipReview(competition, championship.matches, championship.events)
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
      title={intl.formatMessage({ id: 'dataReview.title' })}
      kicker={competition.name}
      onClose={onClose}
      testId="review-side"
    >
      <div className="flex flex-col gap-5">
        <ReviewSummary
          review={review}
          lead={intl.formatMessage({ id: 'dataReview.lead.championship' })}
        />
        {review.score === null ? (
          <EmptyState title={intl.formatMessage({ id: 'dataReview.empty' })} />
        ) : gaps.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border border-border p-3 text-sm font-semibold">
            <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-positive" />
            <FormattedMessage id="dataReview.allGood" />
          </p>
        ) : (
          <ul className="flex flex-col gap-3">{gaps.map(card)}</ul>
        )}
        {more.length > 0 ? (
          <section className="flex flex-col gap-2" aria-labelledby="review-more">
            <div className="flex items-center gap-1">
              <h3
                id="review-more"
                className="text-sm font-semibold tracking-wide text-text-muted uppercase"
              >
                <FormattedMessage id="dataReview.more" />
              </h3>
              <FieldHelp
                label={intl.formatMessage({ id: 'dataReview.more' })}
                help={intl.formatMessage({ id: 'dataReview.more.hint' })}
              />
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
          poolLabel={intl.formatMessage({ id: 'dataReview.pool.teams' })}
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

function gameName(teamName: TeamNamer, championship: Championship, matchId: MatchId): string {
  const match = championship.matches.find((row) => row.id === matchId)
  if (!match) return ''
  const home = teamNameById(teamName, championship.teams, match.homeTeamId)
  const away = teamNameById(teamName, championship.teams, match.awayTeamId)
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
    /* Left out of a championship's review (see `useChampionshipReview`), or a pelada's own. */
    case 'pendingClaims':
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
  const teamName = useTeamName()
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
        const context = { squad, match, home, away, teamName, credited }
        return (
          <div key={row.matchId} className="flex flex-col">
            {/* The game's page, where the rest of it is completed. */}
            <Link
              to="/app/campeonatos/$competitionId/jogos/$matchId"
              params={{ competitionId: championship.competition.id, matchId: match.id }}
              data-testid="review-game"
              className="self-start text-xs font-semibold tracking-wide text-text-muted uppercase underline-offset-4 hover:underline"
            >
              {gameName(teamName, championship, match.id)}
            </Link>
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
