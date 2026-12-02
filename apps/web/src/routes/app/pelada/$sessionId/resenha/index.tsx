import {
  computeRecords,
  displayName,
  outcomeOf,
  scoreOf,
  sideStart,
  tallyPoll,
  type PlayerId,
  type Poll,
  type SessionId,
  type TeamId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useMemo } from 'react'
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
import { MatchRow } from '../-shared/match-row'
import { useSessionPlay } from '../-shared/use-session-play'
import { BestOfCard } from './-index/best-of-card'
import { Claims } from './-index/claims'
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
  return <Recap sessionId={sessionId} groupId={session.groupId} />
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
            <li key={playerId}>
              <button
                type="button"
                disabled={poll.status !== 'open'}
                aria-pressed={voted}
                data-testid={`vote-${playerId}`}
                onClick={() => {
                  void castVote({ pollId: poll.id, choiceId: playerId })
                }}
                className={cn(
                  'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3 text-left font-semibold',
                  voted ? 'border-volt bg-volt text-on-volt' : 'border-stage-line bg-stage-raised',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {voted ? <Check aria-hidden="true" className="size-5 shrink-0" /> : null}
                  <span className="truncate">{displayName(player)}</span>
                </span>
                <span className="shrink-0 font-teletext text-xl">
                  <FormattedMessage
                    id="recap.poll.votes"
                    values={{ count: tally.get(playerId) ?? 0 }}
                  />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </StageCard>
  )
}

function Recap({
  sessionId,
  groupId,
}: {
  sessionId: SessionId
  groupId: NonNullable<ReturnType<typeof useSession>>['groupId']
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const session = useSession(sessionId)
  const group = useGroup(groupId)
  const players = usePlayers()
  const polls = usePolls(sessionId)
  const { can, standing } = useStanding(groupId, viewer.playerId)
  const { matches, eventsByMatch, day } = useSessionPlay(sessionId)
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
    const busiest = [...records.values()]
      .filter((record) => record.games > 0)
      .sort((a, b) => b.games - a.games)[0]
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
      bestWins: best?.[1] ?? 0,
      /* A single match has nobody who played more than the others. */
      busiest: finished.length > 1 ? busiest : undefined,
      /* Whoever was there: present, or on the pitch with no presence ticked. */
      candidates: [...new Set([...records.keys(), ...attendees])],
    }
  }, [matches, eventsByMatch, attendees])
  const scorer = day.scorers[0]

  if (!session || !group) return <NotFound />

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
  const scorerPlayer = scorer ? players.get(scorer.playerId) : undefined
  const busiestPlayer = summary.busiest ? players.get(summary.busiest.playerId) : undefined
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
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="text-sm text-on-stage-muted">
                    <FormattedMessage id="recap.bestRecord" />
                  </dt>
                  <dd className="font-semibold">
                    {summary.bestTeam}
                    {dot}
                    <FormattedMessage id="recap.wins" values={{ count: summary.bestWins }} />
                  </dd>
                </div>
              ) : null}
              {scorer && scorerPlayer ? (
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="text-sm text-on-stage-muted">
                    <FormattedMessage id="recap.topScorer" />
                  </dt>
                  <dd className="font-semibold">
                    {displayName(scorerPlayer)}
                    {dot}
                    <FormattedMessage id="recap.goals" values={{ count: scorer.goals }} />
                  </dd>
                </div>
              ) : null}
              {summary.busiest && busiestPlayer ? (
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="text-sm text-on-stage-muted">
                    <FormattedMessage id="recap.mostGames" />
                  </dt>
                  <dd className="font-semibold">
                    {displayName(busiestPlayer)}
                    {dot}
                    <FormattedMessage id="recap.games" values={{ count: summary.busiest.games }} />
                  </dd>
                </div>
              ) : null}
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
                  <li key={match.id}>
                    <MatchRow
                      match={match}
                      number={index + 1}
                      events={eventsByMatch.get(match.id) ?? []}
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
