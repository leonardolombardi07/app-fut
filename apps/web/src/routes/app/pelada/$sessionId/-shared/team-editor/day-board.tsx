import {
  matchResultOf,
  sideNow,
  teamLine,
  type Bonds,
  type Match,
  type MatchEvent,
  type MatchLength,
  type PlayerId,
  type PreviewSide,
  type Session,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { startSessionMatch } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { useOpenSide } from '../../../../-shared/player-peek'
import { SideView } from '../../../../-shared/side-view'
import { type BoardStatus, type CardMark } from '../../../../-shared/team-board/board-status'
import { type Squad } from '../../../../-shared/use-squad'
import { useLiveMatchUp } from '../match-up/use-live-match-up'
import { type MatchUp } from '../match-up/use-match-up'
import { DayStrip, type StripSide } from '../next-match/day-strip'
import { FillPlace, type FillTarget } from '../next-match/fill-place'
import { NextMatchPanel } from '../next-match/next-match-panel'
import { OutsideLine } from '../next-match/outside-line'
import { StartLabel } from '../next-match/start-label'
import { type SessionDay } from '../use-session-day'

/*
 * A pelada's board while its day is being played (design/dynamic-teams.md,
 * 4.1 and 4.2): the day strip above the board, the next match beside it and
 * read-only marks on columns and cards. Mounted only once the day has a
 * match, so a day whose teams are still being made is the plain board.
 */

/** What the board's owner adds to the board on a day being played. */
export type DaySlots = { above: ReactNode; status: BoardStatus }

/** What the panel shows, as it is now. */
type Panel = {
  session: Session
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  /** May run the board: change the next match and start it. */
  operates: boolean
  /** The sides of the match being played. */
  playing: { home: TeamSheet; away: TeamSheet } | undefined
  /** Goes to where the match is played. Absent: nowhere to go from here. */
  onPlay: (() => void) | undefined
}

/*
 * The panel is drawn by the shell, beside the board, and keeps what it was
 * opened with: what it shows reaches it through this store, so it follows the
 * next match as it changes. `undefined` once the board that opened it is gone.
 */
type PanelStore = {
  get: () => Panel | undefined
  set: (panel: Panel | undefined) => void
  subscribe: (listener: () => void) => () => void
}

function panelStore(): PanelStore {
  let current: Panel | undefined
  const listeners = new Set<() => void>()
  return {
    get() {
      return current
    },
    set(panel) {
      current = panel
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return function unsubscribe() {
        listeners.delete(listener)
      }
    },
  }
}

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

/** The next match, both sides and who is outside: the panel's body wherever it opens. */
function PanelBody({ panel }: { panel: Panel }) {
  const { matchUp, squad, bonds, operates } = panel
  const [asked, setAsked] = useState<FillTarget>()
  return (
    <div className="flex flex-col gap-4">
      <NextMatchPanel matchUp={matchUp} squad={squad} bonds={bonds} readOnly={!operates} />
      <OutsideLine
        line={matchUp.line}
        squad={squad}
        resting={matchUp.resting}
        onPick={
          operates
            ? (playerId) => {
                setAsked({ kind: 'outside', playerId })
              }
            : undefined
        }
      />
      <FillPlace
        target={asked}
        onClose={() => {
          setAsked(undefined)
        }}
        matchUp={matchUp}
        squad={squad}
      />
    </div>
  )
}

/**
 * The panel's one action, in sight while its body scrolls: the way to the
 * match while one is played, the whistle between matches.
 */
function PanelFooter({ panel, onClose }: { panel: Panel; onClose: () => void }) {
  const teamName = useTeamName()
  const [starting, setStarting] = useState(false)
  const { session, matchUp, playing, onPlay } = panel
  if (onPlay === undefined) return null

  function leave(): void {
    onClose()
    onPlay?.()
  }

  if (playing) {
    return (
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-sm text-text-muted">
          <FormattedMessage
            id="dayStrip.playing"
            values={{ home: teamName(playing.home), away: teamName(playing.away) }}
          />
        </p>
        <Button data-testid="next-to-match" onClick={leave}>
          <FormattedMessage id="dayStrip.toMatch" />
        </Button>
      </div>
    )
  }
  return (
    <Button
      fullWidth
      pending={starting}
      disabled={!matchUp.startable}
      data-testid="next-start"
      onClick={() => {
        setStarting(true)
        void startSessionMatch({ sessionId: session.id, ...matchUp.pair }).then((started) => {
          setStarting(false)
          if (started !== undefined) leave()
        })
      }}
    >
      <StartLabel matchUp={matchUp} start="dayStrip.start" />
    </Button>
  )
}

function PanelSide({ store, onClose }: { store: PanelStore; onClose: () => void }) {
  const intl = useIntl()
  const panel = useSyncExternalStore(store.subscribe, store.get, store.get)
  /* The board left, or the day has no match any more (it was discarded): nothing to show. */
  useEffect(() => {
    if (panel === undefined) onClose()
  }, [panel, onClose])
  if (panel === undefined) return null
  return (
    <SideView
      title={intl.formatMessage({ id: 'nextMatch.title' })}
      onClose={onClose}
      testId="next-match-side"
      column
      {...(panel.operates && panel.onPlay !== undefined
        ? { footer: <PanelFooter panel={panel} onClose={onClose} /> }
        : {})}
    >
      <PanelBody panel={panel} />
    </SideView>
  )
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
  /** Goes to where the match is played, after a start and from "Ir pro jogo". */
  onPlay: (() => void) | undefined
  children: (slots: DaySlots) => ReactNode
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const openSide = useOpenSide()
  const { session, play, squad, bonds } = day
  const matchUp = useLiveMatchUp(day)
  const [store] = useState(panelStore)
  /* Where the shell has no column to open (outside the signed-in app): a sheet. */
  const [sheetOpen, setSheetOpen] = useState(false)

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

  const panel: Panel = { session, matchUp, squad, bonds, operates, playing, onPlay }
  useEffect(() => {
    store.set(panel)
  })
  useEffect(() => {
    return function gone() {
      store.set(undefined)
    }
  }, [store])

  function open(): void {
    if (openSide === undefined) {
      setSheetOpen(true)
      return
    }
    openSide('next-match', (close) => <PanelSide store={store} onClose={close} />)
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
            onOpen={open}
          />
        ),
        status,
      })}
      {openSide === undefined ? (
        <Sheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          title={intl.formatMessage({ id: 'nextMatch.title' })}
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          testId="next-match-sheet"
          {...(operates && onPlay !== undefined
            ? {
                footer: (
                  <PanelFooter
                    panel={panel}
                    onClose={() => {
                      setSheetOpen(false)
                    }}
                  />
                ),
              }
            : {})}
        >
          <PanelBody panel={panel} />
        </Sheet>
      ) : null}
    </>
  )
}
