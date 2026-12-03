import {
  computeRecords,
  dayKeepers,
  displayName,
  fominhas,
  leadersBy,
  outcomeOf,
  sameLeaders,
  scoreOf,
  sideStart,
  tallyPoll,
  type DayLeader,
  type Player,
  type PlayerId,
  type Poll,
  type Session,
  type TeamId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  castVote,
  useGroup,
  usePlayers,
  usePolls,
  useAttendances,
  useSession,
  useStanding,
  useViewer,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { NotFound } from '../../../-shared/not-found'
import { Screen, Section } from '../../../-shared/screen'
import { PlayerLink } from '../../../-shared/player-peek'
import { MatchRow } from '../-shared/match-row'
import { useTeamPages } from '../-shared/team-link'
import { useSessionPlay } from '../-shared/use-session-play'
import { BestOfCard } from './-index/best-of-card'
import { Claims } from './-index/claims'
import { useResenhaSide } from './-index/side-views'
import { dot } from '@/lib/punctuation'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/resenha/')({
  head: () => pageHead({ title: 'meta.session.recap.title' }),
  component: RecapScreen,
})

function RecapScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <Recap session={session} />
}

/** A long tie names its first few and counts the rest. */
const shownNames = 3

/** Who leads a fact, each name opening the player beside the resenha. */
function Names({ leader, players }: { leader: DayLeader; players: ReadonlyMap<PlayerId, Player> }) {
  const intl = useIntl()
  return (
    <>
      {intl.formatList(
        [
          ...leader.playerIds.slice(0, shownNames).flatMap((playerId) => {
            const player = players.get(playerId)
            return player
              ? [
                  <PlayerLink
                    key={playerId}
                    playerId={playerId}
                    className="underline-offset-4 hover:underline"
                  >
                    {displayName(player)}
                  </PlayerLink>,
                ]
              : []
          }),
          ...(leader.playerIds.length > shownNames
            ? [
                intl.formatMessage(
                  { id: 'recap.names.more' },
                  { count: leader.playerIds.length - shownNames },
                ),
              ]
            : []),
        ],
        { type: 'conjunction' },
      )}
    </>
  )
}

/** One line of the resenha's card: what it is, and who or how much. */
function Fact({
  label,
  testId,
  children,
}: {
  label: ReactNode
  testId: string
  children: ReactNode
}) {
  return (
    /* A long label and a long list share a line where they fit, else the list goes under. */
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2" data-testid={testId}>
      <dt className="text-sm text-on-stage-muted">{label}</dt>
      <dd className="ml-auto min-w-0 text-right font-semibold">{children}</dd>
    </div>
  )
}

/** A team or a match named on the card, shown beside the resenha when pressed. */
function Opener({
  onOpen,
  testId,
  children,
}: {
  onOpen: (() => void) | undefined
  testId: string
  children: ReactNode
}) {
  if (onOpen === undefined) return <>{children}</>
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      data-testid={testId}
      onClick={onOpen}
      className="text-right font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-volt"
    >
      {children}
    </button>
  )
}

function PollCard({
  poll,
  candidates,
  viewerId,
}: {
  poll: Extract<Poll, { kind: 'bestGoal' }>
  candidates: readonly PlayerId[]
  viewerId: PlayerId
}) {
  const players = usePlayers()
  const tally = useMemo(
    () => new Map(tallyPoll(poll).map((row) => [row.choiceId, row.votes])),
    [poll],
  )
  const mine = poll.votes.find((vote) => vote.voterId === viewerId)?.choiceId
  const ordered = [...candidates].sort((a, b) => (tally.get(b) ?? 0) - (tally.get(a) ?? 0))

  return (
    <StageCard data-testid="poll">
      <h2 className="font-stencil text-4xl leading-none uppercase">
        <FormattedMessage id="recap.poll.bestGoal" />
      </h2>
      <p className="mt-1 text-sm text-on-stage-muted">
        {poll.status === 'open' ? (
          <FormattedMessage id="recap.poll.hint" />
        ) : (
          <FormattedMessage id="recap.poll.closed" />
        )}
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {ordered.map((playerId) => {
          const player = players.get(playerId)
          if (!player) return null
          const voted = mine === playerId
          return (
            /* The row votes; the name above it opens the player, the two never nested. */
            <li
              key={playerId}
              className={cn(
                'relative flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3 font-semibold',
                voted ? 'border-volt bg-volt text-on-volt' : 'border-stage-line bg-stage-raised',
              )}
            >
              <button
                type="button"
                disabled={poll.status !== 'open'}
                aria-pressed={voted}
                data-testid={`vote-${playerId}`}
                onClick={() => {
                  void castVote({ pollId: poll.id, choiceId: playerId })
                }}
                className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
              >
                <span className="sr-only">
                  {displayName(player)}
                  {dot}
                  <FormattedMessage
                    id="recap.poll.votes"
                    values={{ count: tally.get(playerId) ?? 0 }}
                  />
                </span>
              </button>
              <span className="pointer-events-none relative flex min-w-0 items-center gap-2">
                {voted ? <Check aria-hidden="true" className="size-5 shrink-0" /> : null}
                <PlayerLink
                  playerId={playerId}
                  className="pointer-events-auto truncate underline-offset-4 hover:underline"
                >
                  {displayName(player)}
                </PlayerLink>
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none relative shrink-0 font-teletext text-xl"
              >
                <FormattedMessage
                  id="recap.poll.votes"
                  values={{ count: tally.get(playerId) ?? 0 }}
                />
              </span>
            </li>
          )
        })}
      </ul>
    </StageCard>
  )
}

function Recap({ session }: { session: Session }) {
  const { id: sessionId, groupId } = session
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const side = useResenhaSide(session)
  const teamPages = useTeamPages(session)
  const players = usePlayers()
  const polls = usePolls(sessionId)
  const { can, standing } = useStanding(groupId, viewer.playerId)
  const { matches, eventsByMatch, day, leaders, numbers, table } = useSessionPlay(sessionId)
  const attendances = useAttendances(sessionId)
  const attendees = useMemo(
    () =>
      attendances
        .filter((row) => row.answer === 'in' && row.present !== false)
        .map((row) => row.playerId),
    [attendances],
  )

  const summary = useMemo(() => {
    const finished = matches.filter((match) => match.status === 'finished')
    const wins = new Map<TeamId, number>()
    for (const match of finished) {
      const outcome = outcomeOf(scoreOf(match, eventsByMatch.get(match.id) ?? []))
      if (outcome === 'draw') continue
      const winner = outcome === 'home' ? match.homeTeamId : match.awayTeamId
      wins.set(winner, (wins.get(winner) ?? 0) + 1)
    }
    const ranked = [...wins].sort(([, a], [, b]) => b - a)
    const [first, second] = ranked
    /* A clear winner only when one team won more matches than any other. */
    const best = first && (!second || first[1] > second[1]) ? first : undefined
    const records = computeRecords(finished, eventsByMatch)
    const keepers = dayKeepers(
      finished,
      eventsByMatch,
      records,
      (playerId) => players.get(playerId)?.position,
    )
    /* The name that team wore in its first match of the day. */
    let bestTeam: string | undefined
    for (const match of finished) {
      if (best === undefined || bestTeam !== undefined) break
      const events = eventsByMatch.get(match.id) ?? []
      if (match.homeTeamId === best[0]) bestTeam = sideStart(match, events, 'home')?.name
      else if (match.awayTeamId === best[0]) bestTeam = sideStart(match, events, 'away')?.name
    }
    return {
      finished,
      bestTeam,
      bestTeamId: best?.[0],
      bestWins: best?.[1] ?? 0,
      /* A single match has nobody who played more than the others. */
      busiest: finished.length > 1 ? fominhas(records, keepers) : undefined,
      /* Whoever was there: present, or on the pitch with no presence ticked. */
      candidates: [...new Set([...records.keys(), ...attendees])],
    }
  }, [matches, eventsByMatch, attendees, players])
  const scorers = useMemo(() => leadersBy(day.scorers, (row) => row.goals), [day.scorers])
  const assisters = useMemo(() => leadersBy(leaders.rows, (row) => row.assists), [leaders.rows])

  if (!group) return <NotFound />

  if (session.status !== 'finished') {
    return (
      <Screen
        group={group}
        title={intl.formatMessage({ id: 'recap.title' })}
        back={{ to: '/app/pelada/$sessionId', params: { sessionId } }}
      >
        <EmptyState title={intl.formatMessage({ id: 'recap.notFinished' })} />
      </Screen>
    )
  }

  const headline = summary.bestTeam
    ? intl.formatMessage({ id: 'recap.headline.winner' }, { team: summary.bestTeam })
    : summary.finished.length > 0
      ? intl.formatMessage({ id: 'recap.headline.even' })
      : day.goals > 0
        ? intl.formatMessage({ id: 'recap.headline.goals' }, { count: day.goals })
        : intl.formatMessage({ id: 'recap.headline.none' })
  const busiest = summary.busiest
  const biggest = numbers.biggestWin
  const biggestTeam = biggest ? table.teams.get(biggest.winner)?.name : undefined
  const headCount = numbers.players ?? (attendees.length > 0 ? attendees.length : undefined)
  const best = polls.find((row) => row.kind === 'bestPlayer')
  const bestGoal = polls.find((row) => row.kind === 'bestGoal')
  const mayVote = standing === 'admin' || summary.candidates.includes(viewer.playerId)

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'recap.title' })}
      back={{ to: '/app/pelada/$sessionId', params: { sessionId } }}
    >
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-10">
        <div className="px-1 pt-2 pb-3">
          <StageCard className="-rotate-1" data-testid="recap">
            <p className="font-teletext text-lg tracking-widest text-volt uppercase">
              <FormattedMessage
                id="recap.kicker"
                values={{ date: format.date(session.startsAt) }}
              />
            </p>
            <h2 className="mt-1 font-stencil text-6xl leading-none uppercase">{headline}</h2>
            <dl className="mt-4 divide-y divide-stage-line border-t border-stage-line">
              {summary.bestTeam ? (
                <Fact label={<FormattedMessage id="recap.bestRecord" />} testId="recap-best-team">
                  <Opener
                    testId="recap-best-team-open"
                    onOpen={
                      side === undefined || summary.bestTeamId === undefined
                        ? undefined
                        : () => {
                            if (summary.bestTeamId !== undefined) side.team(summary.bestTeamId)
                          }
                    }
                  >
                    {summary.bestTeam}
                  </Opener>
                  {dot}
                  <FormattedMessage id="recap.wins" values={{ count: summary.bestWins }} />
                </Fact>
              ) : null}
              {scorers ? (
                <Fact label={<FormattedMessage id="recap.topScorer" />} testId="recap-top-scorer">
                  <Names leader={scorers} players={players} />
                  {dot}
                  <FormattedMessage id="recap.goals" values={{ count: scorers.value }} />
                </Fact>
              ) : null}
              {assisters ? (
                <Fact label={<FormattedMessage id="recap.topAssists" />} testId="recap-top-assists">
                  <Names leader={assisters} players={players} />
                  {dot}
                  <FormattedMessage id="recap.assists" values={{ count: assisters.value }} />
                </Fact>
              ) : null}
              {busiest?.all === undefined ? null : sameLeaders(busiest.all, busiest.outfield) ? (
                <Fact label={<FormattedMessage id="recap.mostGames" />} testId="recap-most-games">
                  <Names leader={busiest.all} players={players} />
                  {dot}
                  <FormattedMessage id="recap.games" values={{ count: busiest.all.value }} />
                </Fact>
              ) : (
                <>
                  <Fact
                    label={<FormattedMessage id="recap.mostGames.all" />}
                    testId="recap-most-games"
                  >
                    <Names leader={busiest.all} players={players} />
                    {dot}
                    <FormattedMessage id="recap.games" values={{ count: busiest.all.value }} />
                  </Fact>
                  {busiest.outfield ? (
                    <Fact
                      label={<FormattedMessage id="recap.mostGames.outfield" />}
                      testId="recap-most-games-outfield"
                    >
                      <Names leader={busiest.outfield} players={players} />
                      {dot}
                      <FormattedMessage
                        id="recap.games"
                        values={{ count: busiest.outfield.value }}
                      />
                    </Fact>
                  ) : null}
                </>
              )}
              {biggest && biggestTeam !== undefined && summary.finished.length > 1 ? (
                <Fact label={<FormattedMessage id="recap.biggestWin" />} testId="recap-biggest-win">
                  <Opener
                    testId="recap-biggest-win-open"
                    onOpen={
                      side === undefined
                        ? undefined
                        : () => {
                            side.match(biggest.matchId)
                          }
                    }
                  >
                    <FormattedMessage
                      id="recap.biggestWin.value"
                      values={{
                        team: biggestTeam,
                        goalsFor: biggest.goalsFor,
                        goalsAgainst: biggest.goalsAgainst,
                      }}
                    />
                  </Opener>
                </Fact>
              ) : null}
              {numbers.goalsPerMatch !== undefined && summary.finished.length > 1 ? (
                <Fact
                  label={<FormattedMessage id="recap.goalsPerMatch" />}
                  testId="recap-goals-per-match"
                >
                  {intl.formatNumber(numbers.goalsPerMatch, { maximumFractionDigits: 1 })}
                </Fact>
              ) : null}
              {headCount === undefined ? null : (
                <Fact label={<FormattedMessage id="recap.players" />} testId="recap-players">
                  <FormattedMessage id="recap.players.count" values={{ count: headCount }} />
                </Fact>
              )}
            </dl>
            <Button
              fullWidth
              className="mt-4 bg-volt text-on-volt"
              data-testid="recap-share"
              onClick={() => {
                void shareOrCopy({
                  url: absoluteUrl(`/app/pelada/${sessionId}/resenha`),
                  text: intl.formatMessage(
                    { id: 'recap.shareText' },
                    { group: group.name, headline },
                  ),
                })
              }}
            >
              <FormattedMessage id="recap.share" />
            </Button>
          </StageCard>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <BestOfCard
            sessionId={sessionId}
            poll={best?.kind === 'bestPlayer' ? best : undefined}
            candidates={summary.candidates}
            players={players}
            viewerId={viewer.playerId}
            mayVote={mayVote}
          />
          {bestGoal?.kind === 'bestGoal' ? (
            <PollCard poll={bestGoal} candidates={summary.candidates} viewerId={viewer.playerId} />
          ) : null}

          {summary.finished.length === 0 ? null : (
            <Section title={intl.formatMessage({ id: 'recap.matches' })}>
              <ol className="divide-y divide-border">
                {summary.finished.map((match, index) => (
                  <li key={match.id} className="flex">
                    <MatchRow
                      match={match}
                      number={index + 1}
                      events={eventsByMatch.get(match.id) ?? []}
                      open={{
                        sessionId,
                        testId: `recap-match-${String(index + 1)}`,
                        ...(side === undefined
                          ? {}
                          : {
                              onOpen: () => {
                                side.match(match.id)
                              },
                            }),
                      }}
                      pages={teamPages}
                      onOpenTeam={side?.team}
                    />
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <Claims
            viewerId={viewer.playerId}
            operatesBoard={can('board.operate')}
            attendees={attendees}
            matches={summary.finished}
            eventsByMatch={eventsByMatch}
            players={players}
          />
        </div>
      </div>
    </Screen>
  )
}
