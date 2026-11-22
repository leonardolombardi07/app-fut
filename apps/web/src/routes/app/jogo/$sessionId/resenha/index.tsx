import {
  computeRecords,
  displayName,
  outcomeOf,
  scoreOf,
  tallyPoll,
  topScorers,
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
import { KitBadge } from '@/components/ui/kit-badge'
import {
  castVote,
  useGroup,
  usePlayers,
  usePolls,
  useSession,
  useStanding,
  useViewer,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { NotFound } from '../../../-shared/not-found'
import { Screen, Section } from '../../../-shared/screen'
import { useSessionPlay } from '../-shared/use-session-play'
import { Claims } from './-index/claims'
import { dot, scoreText } from '@/lib/punctuation'

export const Route = createFileRoute('/app/jogo/$sessionId/resenha/')({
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
  poll: Poll
  candidates: PlayerId[]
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
        <FormattedMessage id="recap.poll.title" />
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
  const { can } = useStanding(groupId, viewer.playerId)
  const { teams, matches, events, eventsByMatch } = useSessionPlay(sessionId)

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
    const records = computeRecords(
      finished,
      new Map(teams.map((team) => [team.id, team.playerIds])),
      eventsByMatch,
    )
    const busiest = [...records.values()].sort((a, b) => b.games - a.games)[0]
    return {
      finished,
      bestTeam: best ? teams.find((team) => team.id === best[0]) : undefined,
      bestWins: best?.[1] ?? 0,
      scorer: topScorers(events)[0],
      busiest,
      played: [...records.keys()],
    }
  }, [matches, eventsByMatch, teams, events])

  if (!session || !group) return <NotFound />

  if (session.status !== 'finished') {
    return (
      <Screen
        kicker={group.name}
        title={intl.formatMessage({ id: 'recap.title' })}
        back={{ to: '/app/jogo/$sessionId', params: { sessionId } }}
      >
        <EmptyState title={intl.formatMessage({ id: 'recap.notFinished' })} />
      </Screen>
    )
  }

  const headline = summary.bestTeam
    ? intl.formatMessage({ id: 'recap.headline.winner' }, { team: summary.bestTeam.name })
    : summary.finished.length > 0
      ? intl.formatMessage({ id: 'recap.headline.even' })
      : intl.formatMessage({ id: 'recap.headline.none' })
  const scorerPlayer = summary.scorer ? players.get(summary.scorer.playerId) : undefined
  const busiestPlayer = summary.busiest ? players.get(summary.busiest.playerId) : undefined
  const poll = polls.find((row) => row.kind === 'bestPlayer')

  return (
    <Screen
      kicker={group.name}
      title={intl.formatMessage({ id: 'recap.title' })}
      back={{ to: '/app/jogo/$sessionId', params: { sessionId } }}
    >
      <div className="px-1 pt-2 pb-3">
        <StageCard className="-rotate-1" data-testid="recap">
          <p className="font-teletext text-lg tracking-widest text-volt uppercase">
            <FormattedMessage id="recap.kicker" values={{ date: format.date(session.startsAt) }} />
          </p>
          <h2 className="mt-1 font-stencil text-6xl leading-none uppercase">{headline}</h2>
          <dl className="mt-4 divide-y divide-stage-line border-t border-stage-line">
            {summary.bestTeam ? (
              <div className="flex items-baseline justify-between gap-4 py-2">
                <dt className="text-sm text-on-stage-muted">
                  <FormattedMessage id="recap.bestRecord" />
                </dt>
                <dd className="font-semibold">
                  {summary.bestTeam.name}
                  {dot}
                  <FormattedMessage id="recap.wins" values={{ count: summary.bestWins }} />
                </dd>
              </div>
            ) : null}
            {summary.scorer && scorerPlayer ? (
              <div className="flex items-baseline justify-between gap-4 py-2">
                <dt className="text-sm text-on-stage-muted">
                  <FormattedMessage id="recap.topScorer" />
                </dt>
                <dd className="font-semibold">
                  {displayName(scorerPlayer)}
                  {dot}
                  <FormattedMessage id="recap.goals" values={{ count: summary.scorer.goals }} />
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
                url: absoluteUrl(`/app/jogo/${sessionId}/resenha`),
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

      {poll ? (
        <PollCard poll={poll} candidates={summary.played} viewerId={viewer.playerId} />
      ) : null}

      <Section title={intl.formatMessage({ id: 'recap.matches' })}>
        <ol className="divide-y divide-border">
          {summary.finished.map((match) => {
            const home = teams.find((team) => team.id === match.homeTeamId)
            const away = teams.find((team) => team.id === match.awayTeamId)
            if (!home || !away) return null
            const score = scoreOf(match, eventsByMatch.get(match.id) ?? [])
            return (
              <li key={match.id} className="flex min-h-12 items-center justify-between gap-2 py-2">
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <KitBadge kit={home.kit} name={home.name} size="sm" />
                  <span className="truncate">{home.name}</span>
                </span>
                <span className="font-display text-3xl">{scoreText(score)}</span>
                <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  <span className="truncate">{away.name}</span>
                  <KitBadge kit={away.kit} name={away.name} size="sm" />
                </span>
              </li>
            )
          })}
        </ol>
      </Section>

      <Claims
        viewerId={viewer.playerId}
        operatesBoard={can('board.operate')}
        teams={teams}
        matches={summary.finished}
        eventsByMatch={eventsByMatch}
        players={players}
      />
    </Screen>
  )
}
