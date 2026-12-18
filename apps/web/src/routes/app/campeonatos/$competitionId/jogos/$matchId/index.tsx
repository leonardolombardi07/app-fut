import {
  MatchId,
  askedReinforcements,
  competitionPlayers,
  effectiveEvents,
  gameReadiness,
  keeperHistoryOf,
  keepersOf,
  matchEdits,
  mayResetGame,
  mediaOfMatch,
  planOf,
  reinforcementsOf,
  scoreOf,
  seatSharedKeepers,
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
  type Media,
  type PlayerId,
  type ReviewAbout,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ArrowLeftRight,
  CalendarClock,
  History,
  Palette,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { WhileOpen } from '@/components/ui/sheet'
import {
  competitionTeams,
  discardMatch,
  editCompetitionTeams,
  planGames,
  restoreGame,
  useAskGroupFormAndBonds,
  useGroupBonds,
  useGroupForm,
  useMediaOfMatch,
  useMemberships,
  useStanding,
  useViewer,
  type GroupForm,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { tieSettledBy } from '@/lib/competition/tie-of'
import { gameRoundText } from '@/lib/competition/round-name'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, scoreText, versus } from '@/lib/punctuation'
import { pageHead } from '@/lib/head'
import { useTeamName } from '@/lib/team-label'
import { NotFound } from '../../../../-shared/not-found'
import { Lineups } from '../../../../-shared/match/lineups'
import { LiveMatch } from '../../../../-shared/match/live-match'
import { MatchColoursSheet } from '../../../../-shared/match/match-colours'
import { MatchNumbers } from '../../../../-shared/match/match-numbers'
import { MatchTimesButton, MatchTimesLine } from '../../../../-shared/match/match-times'
import { dropFromMatch, reinforceMatch } from '../../../../-shared/match/reinforce'
import { Reinforcements, type ReinforcementScope } from '../../../../-shared/match/reinforcements'
import { Scoreboard, type TeamWrap } from '../../../../-shared/match/scoreboard'
import { Timeline } from '../../../../-shared/match/timeline'
import { useLineMedia, type AttachMedia } from '../../../../-shared/media/line-media'
import { MediaHighlights } from '../../../../-shared/media/media-highlights'
import { type MediaScope } from '../../../../-shared/media/scope'
import { championshipAbout } from '../../../../-shared/reviews/eligibility'
import { ReviewsCard } from '../../../../-shared/reviews/session-reviews-card'
import { useGroupSquad, type Squad } from '../../../../-shared/use-squad'
import { useCourts } from '../../-shared/championship-hub'
import { ChampionshipScreen } from '../../-shared/championship-screen'
import { useCompetitionSquad } from '../../-shared/competition-squad'
import { Decider } from '../../-shared/decider'
import { gameDeciders } from '../../-shared/game-deciders'
import { GameSheet } from '../../-shared/game-sheet'
import { scheduleLabel } from '../../-shared/game-menu'
import { ScheduleSheet } from '../../-shared/schedule-sheet'
import { useChampionshipMediaScope } from '../../-shared/media-scope'
import { EndQuestion } from './-index/end-question'
import { ScoreOnly, StartButton } from './-index/kick-off'
import { NotReady } from './-index/not-ready'
import { ResetQuestion } from './-index/reset-question'
import { Rosters } from './-index/rosters'
import { StillMissing } from './-index/still-missing'
import { MainAction, mainActionRoom, When } from './-index/when'

export const Route = createFileRoute('/app/campeonatos/$competitionId/jogos/$matchId/')({
  params: { parse: (raw) => ({ matchId: MatchId.parse(raw.matchId) }) },
  head: () => pageHead({ title: 'meta.competition.game.title' }),
  component: GameScreen,
})

const views = ['timeline', 'lineups', 'numbers'] as const
type View = (typeof views)[number]

type GameMedia = {
  scope: MediaScope
  items: readonly Media[]
  onAttach: AttachMedia | undefined
  sheet: ReactNode
}

type GameProps = {
  championship: Championship
  match: Match
  manages: boolean
  squad: Squad
  group: { id: GroupId; form: GroupForm; bonds: Bonds } | undefined
  candidates: readonly PlayerId[]
  /** The group's people: team pages and the group's numbers are theirs. */
  member: boolean
  media: GameMedia | undefined
}

/** architecture.md 11 "A championship game is played like a pelada's match". */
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
  /* Form and bonds travel together, not one after the other. */
  useAskGroupFormAndBonds(groupId)
  const form = useGroupForm(groupId)
  const squad = useGroupSquad(groupId, form)
  const bonds = useGroupBonds(groupId, false)
  const members = useMemberships(groupId)
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  const scope = useChampionshipMediaScope(championship)
  const candidates = useMemo(
    () => [...competitionPlayers(championship.competition), ...members.map((row) => row.playerId)],
    [championship.competition, members],
  )
  const props: GameProps = {
    championship,
    match,
    manages,
    squad,
    group: { id: groupId, form, bonds },
    candidates,
    member: standing !== 'outsider',
    media: undefined,
  }
  return scope === undefined ? <Game {...props} /> : <WithMedia {...props} scope={scope} />
}

/** Only where the media is shown is it read: it is the group's history, which the server opens to members alone. */
function WithMedia({ scope, ...props }: GameProps & { scope: MediaScope }) {
  const items = useMediaOfMatch(scope.groupId, props.match.id)
  const lineMedia = useLineMedia(scope)
  return <Game {...props} media={{ scope, items, ...lineMedia }} />
}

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
      member={false}
      media={undefined}
    />
  )
}

/** As they started, or as the game will start them: with its reforcos and a shared goalkeeper in each goal. */
function sidesOf(
  championship: Championship,
  match: Match,
  events: readonly MatchEvent[],
  squad: Squad,
) {
  const { competition } = championship
  function side(which: Side): { sheet: TeamSheet; started: boolean } | undefined {
    const start = sideStart(match, events, which)
    if (start) return { sheet: start, started: true }
    const id = which === 'home' ? match.homeTeamId : match.awayTeamId
    const team = competition.teams.find((row) => row.id === id)
    return team && { sheet: sideAtKickOff(team, askedReinforcements(match, which)), started: false }
  }
  const home = side('home')
  const away = side('away')
  if (!home || !away) return undefined
  const keepers = keepersOf(competition)
  if (home.started || away.started || keepers.length === 0) return { home, away }
  const seated = seatSharedKeepers({
    home: home.sheet,
    away: away.sheet,
    keepers,
    played: keeperHistoryOf(
      championship.matches,
      (id) => championship.events.get(id) ?? [],
      match.id,
    ),
    named: match.context.kind === 'competition' ? match.context.keepers : undefined,
    ownKeeper: (id) => squad.byId.get(id)?.position === 'goalkeeper',
  })
  return {
    home: { sheet: seated.home, started: false },
    away: { sheet: seated.away, started: false },
  }
}

const teamLinkClass =
  'rounded-lg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text'

/** A link for the group's people while the team is still in it; plain text otherwise. */
function teamWrap(competition: Competition, linked: boolean): TeamWrap {
  return function wrap(team, content, className) {
    if (!linked || !competition.teams.some((row) => row.id === team.id)) {
      return <span className={className}>{content}</span>
    }
    return (
      <Link
        to="/app/campeonatos/$competitionId/times/$teamId"
        params={{ competitionId: competition.id, teamId: team.id }}
        data-testid={`team-link-${team.id}`}
        className={cn(teamLinkClass, className)}
      >
        {content}
      </Link>
    )
  }
}

function Game({
  championship,
  match,
  manages,
  squad,
  group,
  candidates,
  member,
  media,
}: GameProps) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const courts = useCourts(championship.competition)
  const [view, setView] = useState<View>('timeline')
  const [colouring, setColouring] = useState(false)
  const [editing, setEditing] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [ending, setEnding] = useState(false)
  /* A bare score is a start, its goals and an end, each confirmed: no live board meanwhile. */
  const [recording, setRecording] = useState(false)
  /* Each ask from "Escalar" opens the lineup editor. */
  const [lineupAsks, setLineupAsks] = useState(0)
  /* Where the live board's bar sticks: the top of this page's column, under nothing of the hub. */
  const [barHost, setBarHost] = useState<HTMLElement | null>(null)
  const [lineupsSection, setLineupsSection] = useState<HTMLElement | null>(null)
  const { competition, view: table } = championship
  const events = championship.events.get(match.id) ?? []
  const sides = sidesOf(championship, match, events, squad)
  if (!sides) return <NotFound />
  const home = sides.home.sheet
  const away = sides.away.sheet
  const started = sides.home.started && sides.away.started

  const outcome = table.outcomes.get(match.id)
  const result = outcome === 'annulled' ? undefined : outcome
  const editable = manages && match.status !== 'discarded' && outcome !== 'annulled'
  const walkover = walkoverOf(events)
  const played = championship.played(match)
  const edits = matchEdits(competition, match, played)
  const counted = effectiveEvents(events).length > 0
  const offered = views.filter((value) => value !== 'numbers' || counted)
  const schedulable = manages && edits.has('schedule')
  const resettable = manages && mayResetGame(match, events)
  const readiness = gameReadiness(competition, match)
  /* Only this game's people are named for its lines. */
  const gameSquad: Squad = { ...squad, pool: [], poolIds: [] }
  const shown = offered.includes(view) ? view : 'timeline'
  const stage = stageOfMatch(competition, match)
  const plan = planOf(match)
  const court = courts.find((row) => row.id === plan.courtId)?.name
  const wrap = teamWrap(competition, member)
  const deciders = gameDeciders(championship, match)
  /* Played here as on Dia do jogo: only for whoever runs it, and not while a bare score is saved. */
  const playing = editable && match.status === 'live' && walkover === undefined && !recording
  const ahead = editable && match.status === 'scheduled' && !played && walkover === undefined
  /* With no date, scheduling is the next step; who cannot schedule it is never sent there. */
  const undated = schedulable && match.scheduledAt === undefined
  const finished = editable && match.status === 'finished' && walkover === undefined && !recording
  /* A W.O., an award or a stopped game scores apart from its lines; a game ahead has none yet. */
  const score =
    result && (result.absent !== undefined || !started)
      ? scoreText(result)
      : started
        ? undefined
        : versus
  /* The day under the score of a game ahead; its time is in the dates line below. */
  const when = match.scheduledAt === undefined ? undefined : format.shortDay(match.scheduledAt)
  const kicker = [stage?.name, gameRoundText(intl, table, match)].filter(Boolean).join(dot)
  const mediaByLine = media ? mediaOfMatch(media.items, events, match.id).byLine : noMedia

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
      })
    }
    /* Not asked for this game: the roster carries them, so the roster lets them go. */
    return editCompetitionTeams({
      competitionId: competition.id,
      before: competitionTeams(competition.id),
      after: competitionTeams(competition.id).map((row) =>
        row.id === sheet.id ? withoutReinforcement(row, playerId) : row,
      ),
    })
  }

  /* The championship's shared goalkeepers in this game's goals, before it starts (architecture.md 18). */
  const listed = keepersOf(competition)
  const inGoal = {
    home: listed.find((id) => id === home.lineup.slots[0]),
    away: listed.find((id) => id === away.lineup.slots[0]),
  }
  const swappable =
    schedulable && !started && (inGoal.home !== undefined || inGoal.away !== undefined)

  function swapKeepers(): void {
    void planGames({
      competitionId: competition.id,
      plans: [
        {
          matchId: match.id,
          after: {
            ...plan,
            keepers: {
              ...(inGoal.away === undefined ? {} : { home: inGoal.away }),
              ...(inGoal.home === undefined ? {} : { away: inGoal.home }),
            },
          },
        },
      ],
    })
  }

  function openLineups(): void {
    setView('lineups')
    setLineupAsks((count) => count + 1)
    /* After the render that shows it: on a phone the section is hidden until its tab is picked. */
    requestAnimationFrame(() => {
      lineupsSection?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    })
  }

  const reinforcements = (
    <Reinforcements
      home={home}
      away={away}
      squad={squad}
      candidates={candidates}
      editable={editable && walkover === undefined}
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
    <div
      className={cn(
        '@container/game flex flex-col gap-4',
        ahead && (undated || readiness.ready) && !recording && mainActionRoom,
      )}
      data-testid="game-page"
    >
      {/* Holds the live board's bar once its scoreboard has scrolled away; takes no room. */}
      <div ref={setBarHost} className="sticky top-0 z-30 -mb-4 h-0" />
      {/* Under the championship's header: no second header. */}
      <div className="flex min-h-11 items-center gap-1" data-testid="game-toolbar">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-text-muted">
          {kicker === '' ? <FormattedMessage id="game.page.back" /> : kicker}
        </p>
        {/* A game ahead moves by its scheduling sheet; one played has its real times. */}
        {editable && started ? <MatchTimesButton match={match} day={match.scheduledAt} /> : null}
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
        {swappable ? (
          <IconButton
            label={intl.formatMessage({ id: 'keepers.swap' })}
            data-testid="game-swap-keepers"
            onClick={swapKeepers}
          >
            <ArrowLeftRight aria-hidden="true" />
          </IconButton>
        ) : null}
        {manages ? (
          <IconButton
            label={intl.formatMessage({ id: 'game.edit' })}
            data-testid="game-edit"
            onClick={() => {
              setEditing(true)
            }}
          >
            <Pencil aria-hidden="true" />
          </IconButton>
        ) : null}
      </div>

      {/* One column on a phone, tabs picking a part; where there is room the lines go beside. */}
      <div className="flex flex-col gap-6 @4xl/game:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {playing ? (
            /* Capped and centred on a wide screen: two goal buttons half a monitor wide read as banners. */
            <div className="@container/play w-full max-w-3xl self-center">
              <LiveMatch
                key={match.id}
                match={match}
                events={events}
                squad={squad}
                length={competition}
                label={court ?? kicker}
                anyone={noOne}
                wrap={wrap}
                barHost={barHost}
                onEnd={() => {
                  setEnding(true)
                }}
                onAttach={media?.onAttach}
                deciders={{
                  rule: deciders.rule,
                  level: deciders.levelWith(scoreOf(match, events)),
                  defaults: deciders.defaults,
                  betterPlaced: deciders.rule.then === 'betterPlaced' ? teamName(home) : undefined,
                }}
              />
            </div>
          ) : (
            <>
              <Scoreboard
                match={match}
                events={events}
                home={home}
                away={away}
                squad={squad}
                wrap={wrap}
                score={score}
                tie={tieSettledBy(table, match.id)}
                status={
                  started || (ahead && schedulable) || (when === undefined && court === undefined)
                    ? undefined
                    : [when, court].filter(Boolean).join(dot)
                }
              />
              {started && court !== undefined ? (
                <p className="-mt-2 text-center text-sm text-text-muted">{court}</p>
              ) : null}
              {/* Ahead, the organizer's "when" line below already says the time. */}
              {ahead && schedulable ? null : (
                <MatchTimesLine
                  match={match}
                  day={match.scheduledAt}
                  editable={editable && started}
                  className="-mt-3 self-center"
                />
              )}
            </>
          )}

          {ahead && schedulable ? (
            <When
              match={match}
              court={court}
              onSchedule={() => {
                setScheduling(true)
              }}
            />
          ) : null}
          {ahead && !readiness.ready && !recording ? (
            <NotReady championship={championship} empty={readiness.empty} main={!undated} />
          ) : null}
          {ahead && (undated || readiness.ready) && !recording ? (
            <MainAction>
              {undated ? (
                <Button
                  fullWidth
                  data-testid="game-schedule-main"
                  className="md:w-auto"
                  onClick={() => {
                    setScheduling(true)
                  }}
                >
                  <CalendarClock aria-hidden="true" className="size-5" />
                  <FormattedMessage id={scheduleLabel(match)} />
                </Button>
              ) : (
                <StartButton match={match} main />
              )}
            </MainAction>
          ) : null}
          {(ahead && readiness.ready) || (editable && recording) ? (
            <div
              className="flex flex-wrap items-center justify-center gap-2 md:justify-start"
              data-testid="game-kickoff"
            >
              {undated && !recording ? <StartButton match={match} main={false} /> : null}
              <ScoreOnly
                match={match}
                home={home}
                away={away}
                onRecording={setRecording}
                deciders={deciders}
                squad={squad}
              />
            </div>
          ) : null}
          {editable && match.status === 'finished' ? (
            <Decider championship={championship} match={match} />
          ) : null}
          {finished ? (
            <StillMissing
              match={match}
              events={events}
              squad={gameSquad}
              length={competition}
              onLineups={openLineups}
              onAttach={media?.onAttach}
            />
          ) : null}

          {group && member && match.status === 'finished' && walkover === undefined ? (
            <GameReviews groupId={group.id} matchId={match.id} championship={championship} />
          ) : null}

          {media ? (
            <MediaHighlights
              scope={media.scope}
              media={media.items}
              title={intl.formatMessage({ id: 'media.match.title' })}
              all={{
                to: '/app/campeonatos/$competitionId/midia',
                params: { competitionId: competition.id },
              }}
              matchId={match.id}
              offerWhenEmpty={match.status !== 'scheduled'}
            />
          ) : null}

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
            ref={setLineupsSection}
            aria-labelledby="game-lineups-heading"
            className={cn(
              'scroll-mt-16 flex-col gap-3',
              shown === 'lineups' ? 'flex' : 'hidden @4xl/game:flex',
            )}
          >
            <Heading id="game-lineups-heading" view="lineups" />
            {started && group ? (
              <Lineups
                match={match}
                events={events}
                squad={squad}
                bonds={group.bonds}
                form={group.form}
                teams={competition.teams}
                onTeamEdit={(team, next) => {
                  void editCompetitionTeams({
                    competitionId: competition.id,
                    before: competitionTeams(competition.id),
                    after: competitionTeams(competition.id).map((row) =>
                      row.id === team.id ? next : row,
                    ),
                  })
                }}
                editable={editable}
                member={member}
                reinforcements={reinforcements}
                editRequest={lineupAsks}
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

          {/* Also in words at the end, where a page's delete is looked for, as on a pelada's match. */}
          {resettable || (manages && (edits.has('discard') || edits.has('restore'))) ? (
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {resettable ? (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="game-reset"
                  onClick={() => {
                    setResetting(true)
                  }}
                >
                  <History aria-hidden="true" className="size-4" />
                  <FormattedMessage id="game.reset" />
                </Button>
              ) : null}
              {edits.has('discard') ? (
                <Button
                  variant="danger"
                  size="sm"
                  data-testid="game-discard-bottom"
                  onClick={() => {
                    void discardMatch({ matchId: match.id })
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  <FormattedMessage id="game.discard" />
                </Button>
              ) : edits.has('restore') ? (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="game-restore-bottom"
                  onClick={() => {
                    void restoreGame({ matchId: match.id })
                  }}
                >
                  <RotateCcw aria-hidden="true" className="size-4" />
                  <FormattedMessage id="game.restore" />
                </Button>
              ) : null}
            </div>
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
              squad={gameSquad}
              session={competition}
              editable={editable}
              mediaByLine={mediaByLine}
              onAttach={media?.onAttach}
            />
          ) : (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-text-muted">
              <FormattedMessage id="game.page.timeline.ahead" />
            </p>
          )}
        </aside>
      </div>
      {media?.sheet}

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
      {playing ? (
        <EndQuestion
          open={ending}
          onOpenChange={setEnding}
          match={match}
          events={events}
          home={home}
          away={away}
        />
      ) : null}
      {schedulable ? (
        <WhileOpen open={scheduling}>
          <ScheduleSheet
            open={scheduling}
            onOpenChange={setScheduling}
            championship={championship}
            match={match}
            courts={courts}
          />
        </WhileOpen>
      ) : null}
      {manages ? (
        <ResetQuestion open={resetting} onOpenChange={setResetting} match={match} events={events} />
      ) : null}
      {manages ? (
        <GameSheet
          championship={championship}
          matchId={editing ? match.id : undefined}
          onClose={() => {
            setEditing(false)
          }}
        />
      ) : null}
    </div>
  )
}

/** Its own component: who played the game is read from the championship's own games. */
function GameReviews({
  groupId,
  matchId,
  championship,
}: {
  groupId: GroupId
  matchId: Match['id']
  championship: Championship
}) {
  const history = useMemo(() => championshipAbout(championship), [championship])
  const about = useMemo<ReviewAbout>(() => ({ kind: 'match', matchId }), [matchId])
  return (
    <ReviewsCard groupId={groupId} about={about} history={history} allDone="review.game.allDone" />
  )
}

/** A side with no lineup offers nobody to name: a championship game credits only its own people. */
const noOne: readonly PlayerId[] = []

const noMedia: ReadonlyMap<MatchEventId, readonly LineMedia[]> = new Map()

/** Before kick-off, or a game logged with no lineup. */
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
