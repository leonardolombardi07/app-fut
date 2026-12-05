import {
  MatchId,
  askedReinforcements,
  competitionPlayers,
  effectiveEvents,
  planOf,
  reinforcementsOf,
  walkoverOf,
  sideAtKickOff,
  sideStart,
  squadOf,
  stageOfMatch,
  withReinforcement,
  withoutReinforcement,
  type Bonds,
  type Competition,
  type GroupId,
  type LineMedia,
  type Match,
  type MatchEventId,
  type MatchEvent,
  type PlayerId,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarCog, Palette } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import {
  competitionTeams,
  editCompetitionTeams,
  planGames,
  useBonds,
  useGroupInsights,
  useMemberships,
  type GroupInsights,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, scoreText, versus } from '@/lib/punctuation'
import { pageHead } from '@/lib/head'
import { BackLink } from '../../../../-shared/back-link'
import { NotFound } from '../../../../-shared/not-found'
import { Lineups } from '../../../../-shared/match/lineups'
import { MatchColoursSheet } from '../../../../-shared/match/match-colours'
import { MatchNumbers } from '../../../../-shared/match/match-numbers'
import { MatchTimesButton, MatchTimesLine } from '../../../../-shared/match/match-times'
import { dropFromMatch, reinforceMatch } from '../../../../-shared/match/reinforce'
import { Reinforcements, type ReinforcementScope } from '../../../../-shared/match/reinforcements'
import { Scoreboard } from '../../../../-shared/match/scoreboard'
import { Timeline } from '../../../../-shared/match/timeline'
import { useGroupSquad, type Squad } from '../../../../-shared/use-squad'
import { useCourts } from '../../-shared/championship-hub'
import { ChampionshipScreen } from '../../-shared/championship-screen'
import { useCompetitionSquad } from '../../-shared/competition-squad'
import { GameSheet } from '../../-shared/game-sheet'
import { Rosters } from './-index/rosters'
import { useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/jogos/$matchId/')({
  params: { parse: (raw) => ({ matchId: MatchId.parse(raw.matchId) }) },
  head: () => pageHead({ title: 'meta.competition.game.title' }),
  component: GameScreen,
})

const views = ['timeline', 'lineups', 'numbers'] as const
type View = (typeof views)[number]

/**
 * A championship game with the pelada match's page (C7.9.3): the score and
 * who did what, the lines with their minutes, the lineups and their
 * formations, the numbers, reforcos and dates. The plan (when, where,
 * between whom, a W.O.) stays in the game sheet, opened from here.
 */
function GameScreen() {
  const { competitionId, matchId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="games" deep>
      {(championship, manages) => {
        const match = championship.matches.find((row) => row.id === matchId)
        if (!match) return <NotFound />
        const { groupId } = championship.competition
        return groupId === undefined ? (
          <WithoutGroup championship={championship} match={match} />
        ) : (
          <WithGroup
            championship={championship}
            match={match}
            manages={manages}
            groupId={groupId}
          />
        )
      }}
    </ChampionshipScreen>
  )
}

/** The group's people, with what the lenses and the lineup editor read of them. */
function WithGroup({
  championship,
  match,
  manages,
  groupId,
}: {
  championship: Championship
  match: Match
  manages: boolean
  groupId: GroupId
}) {
  const insights = useGroupInsights(groupId)
  const squad = useGroupSquad(groupId, insights)
  const bonds = useBonds(groupId, insights, false)
  const members = useMemberships(groupId)
  const candidates = useMemo(
    () => [...competitionPlayers(championship.competition), ...members.map((row) => row.playerId)],
    [championship.competition, members],
  )
  return (
    <Game
      championship={championship}
      match={match}
      manages={manages}
      squad={squad}
      group={{ insights, bonds }}
      candidates={candidates}
    />
  )
}

/** A championship with no group: who did what, without the group's numbers. */
function WithoutGroup({ championship, match }: { championship: Championship; match: Match }) {
  const squad = useCompetitionSquad(championship.competition)
  return (
    <Game
      championship={championship}
      match={match}
      manages={false}
      squad={squad}
      group={undefined}
      candidates={[]}
    />
  )
}

/** Both sides as the page shows them: as they started, or as the game will start them. */
function sidesOf(competition: Competition, match: Match, events: readonly MatchEvent[]) {
  function side(which: Side): { sheet: TeamSheet; started: boolean } | undefined {
    const start = sideStart(match, events, which)
    if (start) return { sheet: start, started: true }
    const id = which === 'home' ? match.homeTeamId : match.awayTeamId
    const team = competition.teams.find((row) => row.id === id)
    return team && { sheet: sideAtKickOff(team, askedReinforcements(match, which)), started: false }
  }
  const home = side('home')
  const away = side('away')
  return home && away ? { home, away } : undefined
}

function Game({
  championship,
  match,
  manages,
  squad,
  group,
  candidates,
}: {
  championship: Championship
  match: Match
  manages: boolean
  squad: Squad
  group: { insights: GroupInsights; bonds: Bonds } | undefined
  candidates: readonly PlayerId[]
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const courts = useCourts(championship.competition)
  const [view, setView] = useState<View>('timeline')
  const [colouring, setColouring] = useState(false)
  const [planning, setPlanning] = useState(false)
  const { competition, view: table } = championship
  const events = championship.events.get(match.id) ?? []
  const sides = sidesOf(competition, match, events)
  if (!sides) return <NotFound />
  const home = sides.home.sheet
  const away = sides.away.sheet
  const started = sides.home.started && sides.away.started

  const outcome = table.outcomes.get(match.id)
  const result = outcome === 'annulled' ? undefined : outcome
  const editable = manages && match.status !== 'discarded' && outcome !== 'annulled'
  const counted = effectiveEvents(events).length > 0
  const offered = views.filter((value) => value !== 'numbers' || counted)
  const shown = offered.includes(view) ? view : 'timeline'
  const stage = stageOfMatch(competition, match)
  const plan = planOf(match)
  const court = courts.find((row) => row.id === plan.courtId)?.name
  /* A W.O., an award or a stopped game scores apart from its lines; a game ahead has none yet. */
  const score =
    result && (result.absent !== undefined || !started)
      ? scoreText(result)
      : started
        ? undefined
        : versus
  /* The day under the score of a game ahead; its time is in the dates line below. */
  const when = match.scheduledAt === undefined ? undefined : format.shortDay(match.scheduledAt)
  const kicker = [
    stage?.name,
    match.context.kind === 'competition'
      ? intl.formatMessage({ id: 'competition.round' }, { round: match.context.round })
      : undefined,
  ]
    .filter(Boolean)
    .join(dot)

  async function ask(side: Side, playerId: PlayerId, scope: ReinforcementScope): Promise<boolean> {
    const sheet = side === 'home' ? home : away
    const team = competition.teams.find((row) => row.id === sheet.id)
    if (scope === 'whole' && team) {
      /* For the whole championship the roster carries them, and every game from kick-off. */
      const done = await editCompetitionTeams({
        competitionId: competition.id,
        before: competitionTeams(competition.id),
        after: competitionTeams(competition.id).map((row) =>
          row.id === team.id ? withReinforcement(row, playerId) : row,
        ),
        label: { id: 'change.match.reinforcement', values: { team: teamName(team) } },
      })
      if (!done || !started) return done
    }
    if (started) return reinforceMatch(match, sheet, playerId)
    if (scope === 'whole') return true
    const asked = plan.reinforcements ?? { home: [], away: [] }
    return planGames({
      competitionId: competition.id,
      plans: [
        {
          matchId: match.id,
          after: { ...plan, reinforcements: { ...asked, [side]: [...asked[side], playerId] } },
        },
      ],
      label: { id: 'change.match.reinforcement', values: { team: teamName(sheet) } },
    })
  }

  function drop(side: Side, playerId: PlayerId): Promise<boolean> {
    const sheet = side === 'home' ? home : away
    if (started) return dropFromMatch(match, sheet, playerId)
    const asked = plan.reinforcements ?? { home: [], away: [] }
    if (asked[side].includes(playerId)) {
      return planGames({
        competitionId: competition.id,
        plans: [
          {
            matchId: match.id,
            after: {
              ...plan,
              reinforcements: { ...asked, [side]: asked[side].filter((id) => id !== playerId) },
            },
          },
        ],
        label: { id: 'change.match.reinforcement', values: { team: teamName(sheet) } },
      })
    }
    /* Not asked for this game: the roster carries them, so the roster lets them go. */
    return editCompetitionTeams({
      competitionId: competition.id,
      before: competitionTeams(competition.id),
      after: competitionTeams(competition.id).map((row) =>
        row.id === sheet.id ? withoutReinforcement(row, playerId) : row,
      ),
      label: { id: 'change.match.reinforcement', values: { team: teamName(sheet) } },
    })
  }

  const reinforcements = (
    <Reinforcements
      home={home}
      away={away}
      squad={squad}
      candidates={candidates}
      editable={editable && walkoverOf(events) === undefined}
      words={{ match: 'reinforcement.scope.game', whole: 'reinforcement.scope.championship' }}
      whole={(side) =>
        competition.status !== 'finished' &&
        competition.teams.some((team) => team.id === (side === 'home' ? home : away).id)
      }
      onAsk={ask}
      onRemove={drop}
    />
  )

  return (
    <div className="@container/game flex flex-col gap-4" data-testid="game-page">
      <div className="flex items-center gap-1">
        <BackLink
          to="/app/campeonatos/$competitionId/jogos"
          params={{ competitionId: competition.id }}
        />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-text-muted">
          {kicker === '' ? <FormattedMessage id="game.page.back" /> : kicker}
        </p>
        {editable ? <MatchTimesButton match={match} day={match.scheduledAt} /> : null}
        {editable && started ? (
          <IconButton
            label={intl.formatMessage({ id: 'match.colours' })}
            data-testid="match-colours"
            onClick={() => {
              setColouring(true)
            }}
          >
            <Palette aria-hidden="true" />
          </IconButton>
        ) : null}
        {manages ? (
          <Button
            variant="secondary"
            size="sm"
            data-testid="game-plan"
            onClick={() => {
              setPlanning(true)
            }}
          >
            <CalendarCog aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">
              <FormattedMessage id="game.page.plan" />
            </span>
          </Button>
        ) : null}
      </div>

      {/* One column on a phone, tabs picking a part; where there is room the lines go beside. */}
      <div className="flex flex-col gap-6 @4xl/game:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Scoreboard
            match={match}
            events={events}
            home={home}
            away={away}
            squad={squad}
            score={score}
            status={
              started || (when === undefined && court === undefined)
                ? undefined
                : [when, court].filter(Boolean).join(dot)
            }
          />
          {started && court !== undefined ? (
            <p className="-mt-2 text-center text-sm text-text-muted">{court}</p>
          ) : null}
          <MatchTimesLine
            match={match}
            day={match.scheduledAt}
            editable={editable}
            className="-mt-3 self-center"
          />

          <div className="@4xl/game:hidden">
            <Segmented
              label={intl.formatMessage({ id: 'match.view' })}
              value={shown}
              onValueChange={setView}
              options={offered.map((value) => ({
                value,
                label: intl.formatMessage({ id: `match.view.${value}` }),
              }))}
            />
          </div>

          <section
            aria-labelledby="game-lineups-heading"
            className={cn('flex-col gap-3', shown === 'lineups' ? 'flex' : 'hidden @4xl/game:flex')}
          >
            <Heading id="game-lineups-heading" view="lineups" />
            {started && group ? (
              <Lineups
                match={match}
                events={events}
                squad={squad}
                bonds={group.bonds}
                insights={group.insights}
                teams={competition.teams}
                onTeamEdit={(team, next) => {
                  void editCompetitionTeams({
                    competitionId: competition.id,
                    before: competitionTeams(competition.id),
                    after: competitionTeams(competition.id).map((row) =>
                      row.id === team.id ? next : row,
                    ),
                    label: { id: 'change.team.formation', values: { team: teamName(team) } },
                  })
                }}
                editable={editable}
                member
                reinforcements={reinforcements}
                onColours={
                  editable
                    ? () => {
                        setColouring(true)
                      }
                    : undefined
                }
              />
            ) : (
              <Ahead
                started={started}
                home={home}
                away={away}
                squad={squad}
                reinforcements={reinforcements}
              />
            )}
          </section>

          {counted ? (
            <section
              aria-labelledby="game-numbers-heading"
              className={cn(
                'flex-col gap-3',
                shown === 'numbers' ? 'flex' : 'hidden @4xl/game:flex',
              )}
            >
              <Heading id="game-numbers-heading" view="numbers" />
              <MatchNumbers match={match} events={events} />
            </section>
          ) : null}
        </div>

        <aside
          aria-labelledby="game-timeline-heading"
          className={cn(
            '@container min-w-0 flex-col gap-3 @4xl/game:w-88 @4xl/game:shrink-0 @4xl/game:border-l @4xl/game:border-border @4xl/game:pl-6 @6xl/game:w-md',
            shown === 'timeline' ? 'flex' : 'hidden @4xl/game:flex',
          )}
          data-testid="game-timeline"
        >
          <Heading id="game-timeline-heading" view="timeline" />
          {started ? (
            <Timeline
              match={match}
              events={events}
              squad={squad}
              session={competition}
              editable={editable}
              mediaByLine={noMedia}
            />
          ) : (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-text-muted">
              <FormattedMessage id="game.page.timeline.ahead" />
            </p>
          )}
        </aside>
      </div>

      {editable && started ? (
        <MatchColoursSheet
          open={colouring}
          onOpenChange={setColouring}
          match={match}
          home={home}
          away={away}
          teams={competition.teams}
        />
      ) : null}
      {manages ? (
        <GameSheet
          championship={championship}
          matchId={planning ? match.id : undefined}
          courts={courts}
          onClose={() => {
            setPlanning(false)
          }}
        />
      ) : null}
    </div>
  )
}

/** Photos and videos are the championship's media area's. */
const noMedia: ReadonlyMap<MatchEventId, readonly LineMedia[]> = new Map()

/**
 * Before kick-off, or a game logged with no lineup: each team's people, the
 * reforcos marked, so who plays is never a blank.
 */
function Ahead({
  started,
  home,
  away,
  squad,
  reinforcements,
}: {
  started: boolean
  home: TeamSheet
  away: TeamSheet
  squad: Squad
  reinforcements: ReactNode
}) {
  const empty = squadOf(home.lineup).length + squadOf(away.lineup).length === 0
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">
        <FormattedMessage id={started ? 'game.page.noLineups' : 'game.page.lineups.ahead'} />
      </p>
      {reinforcements}
      {empty ? null : (
        <Rosters
          sides={[home, away]}
          squad={squad}
          marked={(sheet) => new Set(reinforcementsOf(sheet))}
        />
      )}
    </div>
  )
}

/** A part's name over it where both show, where no tab says it. */
function Heading({ id, view }: { id: string; view: View }) {
  return (
    <h2
      id={id}
      className="sr-only text-sm font-semibold tracking-wide text-text-muted uppercase @4xl/game:not-sr-only"
    >
      <FormattedMessage id={`match.view.${view}`} />
    </h2>
  )
}
