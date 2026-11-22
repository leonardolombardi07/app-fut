import {
  displayName,
  effectiveEvents,
  scoreOf,
  type Match,
  type MatchEvent,
  type MatchEventId,
  type Player,
  type PlayerId,
  type SessionId,
  type SessionTeam,
} from '@repo/domain'
import { RectangleVertical, Undo2 } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { KitBadge, kitClass } from '@/components/ui/kit-badge'
import { Segmented } from '@/components/ui/segmented'
import {
  attributeGoal,
  finishMatch,
  recordGoal,
  startSessionMatch,
  undoLastEvent,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { scoreText } from '@/lib/punctuation'
import {
  matchLengths,
  setMatchLength,
  useMatchClock,
  useMatchLength,
} from '../../-shared/match-clock'
import { buzz } from './buzz'
import { CardSheet } from './card-sheet'

const selectClass =
  'min-h-14 w-full rounded-xl border-2 border-text bg-surface px-4 text-lg font-semibold text-text'

function TeamPicker({
  teams,
  lastMatch,
  onStart,
}: {
  teams: SessionTeam[]
  lastMatch: Match | undefined
  onStart: (homeTeamId: SessionTeam['id'], awayTeamId: SessionTeam['id']) => void
}) {
  const intl = useIntl()
  const homeId = useId()
  const awayId = useId()
  const length = useMatchLength()
  /* Default to the team that did not just play, when there are more than two. */
  const resting = teams.filter(
    (team) => team.id !== lastMatch?.homeTeamId && team.id !== lastMatch?.awayTeamId,
  )
  const [home, setHome] = useState(lastMatch && resting[0] ? lastMatch.homeTeamId : teams[0]?.id)
  const [away, setAway] = useState(lastMatch && resting[0] ? resting[0].id : teams[1]?.id)
  const valid = home !== undefined && away !== undefined && home !== away

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="play.pick" />
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={homeId} className="text-sm font-semibold">
            <FormattedMessage id="play.home" />
          </label>
          <select
            id={homeId}
            className={selectClass}
            value={home ?? ''}
            onChange={(event) => {
              setHome(teams.find((team) => team.id === event.target.value)?.id)
            }}
          >
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={awayId} className="text-sm font-semibold">
            <FormattedMessage id="play.away" />
          </label>
          <select
            id={awayId}
            className={selectClass}
            value={away ?? ''}
            onChange={(event) => {
              setAway(teams.find((team) => team.id === event.target.value)?.id)
            }}
          >
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Segmented
        label={intl.formatMessage({ id: 'play.length' })}
        value={length}
        onValueChange={setMatchLength}
        options={matchLengths.map((value) => ({
          value,
          label:
            value === 'free'
              ? intl.formatMessage({ id: 'play.length.free' })
              : intl.formatMessage({ id: 'play.length.minutes' }, { minutes: Number(value) }),
        }))}
      />
      <Button
        size="court"
        fullWidth
        disabled={!valid}
        data-testid="play-start"
        onClick={() => {
          if (!valid) return
          buzz([30, 50, 30])
          onStart(home, away)
        }}
      >
        <FormattedMessage id="play.start" />
      </Button>
      {teams.length > 2 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="play.rotation" />
        </p>
      ) : null}
    </div>
  )
}

function Scoreboard({
  match,
  number,
  home,
  away,
  events,
  players,
}: {
  match: Match
  number: number
  home: SessionTeam
  away: SessionTeam
  events: readonly MatchEvent[]
  players: Map<PlayerId, Player>
}) {
  const intl = useIntl()
  const clock = useMatchClock(match.startedAt, useMatchLength())
  const score = scoreOf(match, events)
  /* The goal just logged, waiting for an optional scorer. */
  const [pending, setPending] = useState<{ eventId: MatchEventId; team: SessionTeam }>()
  const [notice, setNotice] = useState('')
  const [carding, setCarding] = useState(false)
  const canUndo = effectiveEvents(events).length > 0

  function goal(team: SessionTeam) {
    buzz(40)
    setNotice('')
    void recordGoal({ matchId: match.id, teamId: team.id }).then((eventId) => {
      setPending({ eventId, team })
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <StageCard className="flex flex-col gap-3" data-testid="scoreboard">
        <div className="flex items-center justify-between font-teletext text-xl tracking-widest uppercase">
          <span className="text-volt">
            {clock.over ? (
              <FormattedMessage id="play.timeUp" />
            ) : (
              <FormattedMessage id="play.live" />
            )}
          </span>
          <span className="text-on-stage-muted">
            <FormattedMessage id="play.match" values={{ number }} />
          </span>
        </div>
        <p
          role="timer"
          aria-label={intl.formatMessage({ id: 'play.timer' })}
          data-testid="clock"
          className={cn(
            'text-center font-teletext text-8xl leading-none text-volt',
            clock.over && 'animate-pulse',
          )}
        >
          {clock.label}
        </p>
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <KitBadge kit={home.kit} name={home.name} />
            <span className="truncate font-semibold">{home.name}</span>
          </span>
          <span className="shrink-0 font-display text-7xl leading-none" data-testid="score">
            {scoreText(score)}
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold">{away.name}</span>
            <KitBadge kit={away.kit} name={away.name} />
          </span>
        </div>
        {/* Screen readers hear the score change; the big digits are for the eyes. */}
        <p className="sr-only" role="status" aria-live="polite">
          <FormattedMessage
            id="play.score"
            values={{
              home: home.name,
              homeScore: score.home,
              away: away.name,
              awayScore: score.away,
            }}
          />
        </p>
      </StageCard>

      <div className="grid grid-cols-2 gap-3">
        {[home, away].map((team) => (
          <button
            key={team.id}
            type="button"
            data-testid={`goal-${team.kit}`}
            onClick={() => {
              goal(team)
            }}
            className={cn(
              'flex min-h-28 items-center justify-center rounded-3xl border-2 border-text px-2 font-display text-4xl uppercase transition-transform active:scale-95',
              kitClass(team.kit),
            )}
          >
            <FormattedMessage id="play.goal" values={{ team: team.name }} />
          </button>
        ))}
      </div>

      {pending ? (
        <section className="rounded-2xl border-2 border-text p-3" data-testid="scorer-picker">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-lg font-semibold">
              <FormattedMessage id="play.scorer.title" />
            </h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPending(undefined)
              }}
            >
              <FormattedMessage id="play.scorer.skip" />
            </Button>
          </div>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="play.scorer.hint" />
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {pending.team.playerIds.map((playerId) => {
              const player = players.get(playerId)
              if (!player) return null
              return (
                <li key={playerId}>
                  <Button
                    variant="secondary"
                    data-testid={`scorer-${playerId}`}
                    onClick={() => {
                      buzz()
                      void attributeGoal({ eventId: pending.eventId, scorerId: playerId })
                      setNotice(
                        intl.formatMessage(
                          { id: 'play.scorer.done' },
                          { name: displayName(player) },
                        ),
                      )
                      setPending(undefined)
                    }}
                  >
                    {displayName(player)}
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      <p role="status" className="min-h-6 text-center font-semibold" data-testid="play-notice">
        {notice}
      </p>

      <div className="flex items-center gap-3">
        <IconButton
          label={intl.formatMessage({ id: 'play.undo' })}
          disabled={!canUndo}
          data-testid="play-undo"
          className="size-16 border-2 border-text"
          onClick={() => {
            buzz()
            void undoLastEvent({ matchId: match.id }).then((undone) => {
              if (!undone) return
              setPending(undefined)
              setNotice(intl.formatMessage({ id: 'play.undone' }))
            })
          }}
        >
          <Undo2 aria-hidden="true" className="size-7" />
        </IconButton>
        <IconButton
          label={intl.formatMessage({ id: 'play.card.title' })}
          data-testid="play-card"
          className="size-16 border-2 border-text"
          onClick={() => {
            setCarding(true)
          }}
        >
          <RectangleVertical aria-hidden="true" className="size-7" />
        </IconButton>
        <Button
          size="court"
          fullWidth
          data-testid="play-end"
          onClick={() => {
            buzz([60, 40, 60])
            void finishMatch({ matchId: match.id })
          }}
        >
          <FormattedMessage id="play.end" />
        </Button>
      </div>

      <CardSheet
        open={carding}
        onOpenChange={setCarding}
        match={match}
        home={home}
        away={away}
        players={players}
        onLogged={(name, card) => {
          setNotice(intl.formatMessage({ id: `play.card.done.${card}` }, { name }))
        }}
      />
    </div>
  )
}

/**
 * Step 3. Huge timer and score, one tap per goal, optional detail, undo instead
 * of confirmations. Live rotation rules are deliberately not automated yet.
 */
export function PlayStep({
  sessionId,
  teams,
  matches,
  eventsByMatch,
  players,
  onWrap,
}: {
  sessionId: SessionId
  teams: SessionTeam[]
  matches: Match[]
  eventsByMatch: ReadonlyMap<Match['id'], readonly MatchEvent[]>
  players: Map<PlayerId, Player>
  onWrap: () => void
}) {
  const intl = useIntl()
  const playing = teams.filter((team) => team.playerIds.length > 0)
  const live = matches.find((match) => match.status === 'live')
  const finished = matches.filter((match) => match.status === 'finished')
  const last = finished.at(-1)

  if (playing.length < 2) {
    return <EmptyState title={intl.formatMessage({ id: 'play.needTeams' })} />
  }

  if (live) {
    const home = teams.find((team) => team.id === live.homeTeamId)
    const away = teams.find((team) => team.id === live.awayTeamId)
    if (!home || !away) return null
    return (
      <Scoreboard
        match={live}
        number={finished.length + 1}
        home={home}
        away={away}
        events={eventsByMatch.get(live.id) ?? []}
        players={players}
      />
    )
  }

  const lastHome = last ? teams.find((team) => team.id === last.homeTeamId) : undefined
  const lastAway = last ? teams.find((team) => team.id === last.awayTeamId) : undefined
  const lastScore = last ? scoreOf(last, eventsByMatch.get(last.id) ?? []) : undefined

  return (
    <div className="flex flex-col gap-6">
      {last && lastHome && lastAway && lastScore ? (
        <p
          role="status"
          className="rounded-2xl border-2 border-text p-4 text-center text-xl font-semibold"
          data-testid="last-result"
        >
          <FormattedMessage
            id="play.ended"
            values={{
              home: lastHome.name,
              homeScore: lastScore.home,
              awayScore: lastScore.away,
              away: lastAway.name,
            }}
          />
        </p>
      ) : null}
      <TeamPicker
        key={last?.id ?? 'first'}
        teams={playing}
        lastMatch={last}
        onStart={(homeTeamId, awayTeamId) => {
          void startSessionMatch({ sessionId, homeTeamId, awayTeamId })
        }}
      />
      {last ? (
        <Button variant="secondary" size="court" fullWidth onClick={onWrap} data-testid="play-wrap">
          <FormattedMessage id="play.finishSession" />
        </Button>
      ) : null}
    </div>
  )
}
