import {
  currentTallies,
  displayName,
  summarizeDay,
  type Player,
  type PlayerId,
  type Session,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { groupEventsByMatch, useMatchEvents, useMatches, usePolls, useTallies } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { PlayerLink } from '../../../-shared/player-peek'

/** Celebration register: the last session turned into bragging rights. */
export function RecapCard({
  session,
  players,
}: {
  session: Session
  players: Map<PlayerId, Player>
}) {
  const format = useFormat()
  const allMatches = useMatches()
  const matches = useMemo(
    () =>
      allMatches.filter(
        (match) =>
          match.context.kind === 'session' &&
          match.context.sessionId === session.id &&
          match.status === 'finished',
      ),
    [allMatches, session.id],
  )
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  const polls = usePolls(session.id)

  const sessionIds = useMemo(() => [session.id], [session.id])
  const tallies = useTallies(sessionIds)
  const { goals, scorer } = useMemo(() => {
    const day = summarizeDay(
      matches,
      groupEventsByMatch(events),
      currentTallies(tallies).get(session.id),
    )
    return { goals: day.goals, scorer: day.scorers[0] }
  }, [matches, events, tallies, session.id])

  const scorerPlayer = scorer ? players.get(scorer.playerId) : undefined
  const pollOpen = polls.some((poll) => poll.status === 'open')

  return (
    <StageCard className="-rotate-1" data-testid="recap-card">
      <p className="font-teletext text-lg tracking-widest text-volt uppercase">
        <FormattedMessage id="home.recap.kicker" values={{ date: format.date(session.startsAt) }} />
      </p>
      <h2 className="mt-1 font-stencil text-5xl leading-none uppercase">
        <FormattedMessage id="home.recap.title" />
      </h2>
      <p className="mt-2 text-on-stage-muted">
        {matches.length === 0 ? (
          <FormattedMessage id="common.goals" values={{ count: goals }} />
        ) : (
          <FormattedMessage id="home.recap.summary" values={{ matches: matches.length, goals }} />
        )}
      </p>
      {scorer && scorerPlayer ? (
        <p className="mt-3 flex items-baseline justify-between gap-4 border-t border-stage-line pt-3">
          <span className="text-sm text-on-stage-muted">
            <FormattedMessage id="home.recap.topScorer" />
          </span>
          <span className="font-semibold">
            <PlayerLink playerId={scorerPlayer.id} className="underline-offset-4 hover:underline">
              {displayName(scorerPlayer)}
            </PlayerLink>
            {dot}
            <FormattedMessage id="common.goals" values={{ count: scorer.goals }} />
          </span>
        </p>
      ) : null}
      <Link
        to="/app/pelada/$sessionId/resenha"
        params={{ sessionId: session.id }}
        data-testid="recap-open"
        className={buttonClass({ fullWidth: true }) + ' mt-4 bg-volt text-on-volt'}
      >
        {pollOpen ? (
          <FormattedMessage id="home.recap.vote" />
        ) : (
          <FormattedMessage id="home.recap.open" />
        )}
      </Link>
    </StageCard>
  )
}
