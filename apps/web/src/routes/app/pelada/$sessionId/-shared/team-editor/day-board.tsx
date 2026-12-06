import {
  matchResultOf,
  sideNow,
  teamLine,
  type Match,
  type MatchEvent,
  type MatchLength,
  type PlayerId,
  type PreviewSide,
  type TeamId,
} from '@repo/domain'
import { useEffect, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useTeamName } from '@/lib/team-label'
import { type BoardStatus, type CardMark } from '../../../../-shared/team-board/board-status'
import { useLiveMatchUp } from '../match-up/use-live-match-up'
import { DayStrip, type StripSide } from '../next-match/day-strip'
import { NextStep } from '../next-match/next-step'
import { type SessionDay } from '../use-session-day'

/*
 * A pelada's board while its day is being played (design/dynamic-teams.md,
 * 4.1 and 4.2): the day strip above the board, which opens the next match's
 * full-screen step (design/day-teams.md section 2), and read-only marks on
 * columns and cards. Mounted only once the day has a
 * match, so a day whose teams are still being made is the plain board.
 */

/** What the board's owner adds to the board on a day being played. */
export type DaySlots = { above: ReactNode; status: BoardStatus }

function clockText(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

/**
 * The match's clock as the scoreboard reads it: time left when the match has
 * a length, time played when it is free. Silent: the horn is the pitch's.
 */
function StripClock({ startedAt, length }: { startedAt: string; length: MatchLength }) {
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return function stop() {
      window.clearInterval(timer)
    }
  }, [])
  const elapsed = Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000))
  const left = length === null ? elapsed : Math.max(0, length * 60 - elapsed)
  return (
    <span className="shrink-0 text-text-muted tabular-nums" data-testid="day-strip-clock">
      {clockText(left)}
    </span>
  )
}

function stripSide(side: PreviewSide): StripSide {
  if (side.kind === 'winner') return { kind: 'winner' }
  const { slots } = side.sheet.lineup
  const have = slots.filter((id) => id !== null).length
  /* A side with nobody named is only a shirt: nothing is missing from it. */
  return {
    kind: 'team',
    team: side.sheet,
    have: have === 0 ? slots.length : have,
    size: slots.length,
  }
}

/**
 * The slots a day being played fills on the board. `children` draws the board
 * with them.
 */
export function DayBoard({
  day,
  operates,
  onPlay,
  children,
}: {
  day: SessionDay
  operates: boolean
  /** Goes to where the match is played, after a start. Absent: no start from here. */
  onPlay: (() => void) | undefined
  children: (slots: DaySlots) => ReactNode
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { session, play, squad, bonds } = day
  const matchUp = useLiveMatchUp(day)
  const [step, setStep] = useState(false)

  const played: { match: Match; events: readonly MatchEvent[] }[] = []
  let live: { match: Match; events: readonly MatchEvent[] } | undefined
  for (const match of play.matches) {
    const row = { match, events: play.eventsByMatch.get(match.id) ?? [] }
    if (match.status === 'live') live = row
    else if (match.status === 'finished') played.push(row)
  }
  const home = live && sideNow(live.match, live.events, 'home')
  const away = live && sideNow(live.match, live.events, 'away')
  const playing = home && away ? { home, away } : undefined
  const now =
    live && playing ? { ...playing, result: matchResultOf(live.match, live.events) } : undefined

  const chosen = matchUp.selected?.choice
  const nextTeams = (['home', 'away'] as const).flatMap((side) => {
    const there = matchUp.shown[side]
    return there.kind === 'team' ? [there.sheet] : []
  })

  /* A column's mark: on the pitch, in the next match, or how long its shirt has been out. */
  const ofTeam = new Map<TeamId, ReactNode>()
  for (const row of teamLine({
    players: squad.pool,
    teams: play.teams,
    played,
    playersPerTeam: session.playersPerTeam,
    ...(live ? { live } : {}),
  })) {
    ofTeam.set(
      row.team.id,
      row.games === 0 && row.outsideFor > 0 ? (
        <FormattedMessage id="dayStrip.column.notYet" />
      ) : (
        <FormattedMessage id="dayStrip.column.outsideFor" values={{ count: row.outsideFor }} />
      ),
    )
  }
  /* Only when both sides have people: a shirt alone says nothing about a column. */
  if (chosen?.kind !== 'bare') {
    for (const sheet of nextTeams) {
      ofTeam.set(sheet.id, <FormattedMessage id="dayStrip.column.next" />)
    }
  }
  if (playing) {
    for (const sheet of [playing.home, playing.away]) {
      ofTeam.set(sheet.id, <FormattedMessage id="dayStrip.column.playing" />)
    }
  }
  /* A mark is for a team of the board: a side made for one match has no column. */
  const onBoard = new Set(play.teams.map((team) => team.id))
  for (const id of ofTeam.keys()) if (!onBoard.has(id)) ofTeam.delete(id)

  const ofPlayer = new Map<PlayerId, CardMark>()
  const waiting: PlayerId[] = []
  for (const row of matchUp.line) {
    const lender = row.lentTo
    if (row.standing.where === 'outside') waiting.push(row.playerId)
    ofPlayer.set(row.playerId, {
      games: <FormattedMessage id="dayStrip.card.games" values={{ count: row.games }} />,
      ...(lender === undefined
        ? {}
        : {
            lent: (
              <FormattedMessage
                id="dayStrip.card.lent"
                values={{
                  team: teamName(
                    play.teams.find((team) => team.id === lender) ??
                      [...(playing ? [playing.home, playing.away] : []), ...nextTeams].find(
                        (sheet) => sheet.id === lender,
                      ),
                  ),
                }}
              />
            ),
          }),
      ...(row.standing.where === 'outside' ? { turn: row.standing.turn } : {}),
    })
  }
  /* With no lineups nobody is known to have played: no line, no marks on cards. */
  const known = matchUp.line.length > 0
  const status: BoardStatus = {
    ofTeam,
    ofPlayer,
    ...(known
      ? {
          waiting: { order: waiting, label: 'dayStrip.waiting.order' },
          games: { label: intl.formatMessage({ id: 'dayStrip.cards.games' }) },
        }
      : {}),
  }

  const next =
    chosen === undefined
      ? undefined
      : {
          home: stripSide(matchUp.shown.home),
          away: stripSide(matchUp.shown.away),
          sameTeams: chosen.kind === 'plan' && chosen.plan.kind === 'rematch',
        }

  return (
    <>
      {children({
        above: (
          <DayStrip
            now={now}
            clock={
              live?.match.startedAt === undefined ? undefined : (
                <StripClock startedAt={live.match.startedAt} length={session.matchMinutes} />
              )
            }
            next={next}
            line={matchUp.line}
            squad={squad}
            onOpen={() => {
              setStep(true)
            }}
          />
        ),
        status,
      })}
      <NextStep
        open={step}
        onOpenChange={setStep}
        matchUp={matchUp}
        squad={squad}
        bonds={bonds}
        readOnly={!operates}
        start={onPlay === undefined ? undefined : { onStarted: onPlay }}
      />
    </>
  )
}
