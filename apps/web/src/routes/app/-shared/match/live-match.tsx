import {
  deciderOf,
  effectiveEvents,
  extraTimeOf,
  inExtraTime,
  scoreOf,
  scoringEvents,
  sideNow,
  squadOf,
  type DeciderRule,
  type Match,
  type MatchEvent,
  type MatchEventId,
  type PlayerId,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import {
  ArrowLeftRight,
  ChevronDown,
  Pause,
  Play,
  Plus,
  RectangleVertical,
  Shirt,
  Undo2,
} from 'lucide-react'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { StageCard } from '@/components/ui/card'
import { TeamBadge, teamSurface } from '@/components/ui/team-badge'
import { Menu, MenuItem } from '@/components/ui/menu'
import {
  amendGoal,
  cancelDecider,
  finishMatch,
  recordGoal,
  setClockRunning,
  startExtraTime,
  undoLastEvent,
  teamPicture,
} from '@/lib/data'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { scoreText, space } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type AttachMedia } from '../media/line-media'
import { nameOf, type Squad } from '../use-squad'
import { buzz } from './buzz'
import { CardSheet } from './card-sheet'
import { AskSheet } from './deciders/ask-sheet'
import { LevelPanel } from './deciders/level-panel'
import { ShootoutFlow, type ShootoutDefaults } from './deciders/shootout-flow'
import { useMatchEnd } from './deciders/use-match-end'
import { type MatchLength } from './event-sheet'
import { LineupSheet } from './lineup-sheet'
import { LogEvent, type LogDraft } from './log-event'
import { useMatchClock } from './match-clock'
import { type TeamWrap } from './scoreboard'
import { ScorerPicker } from './scorer-picker'

type Pending = { eventId: MatchEventId; team: TeamSheet } & (
  { step: 'scorer' } | { step: 'assist'; scorerId: TeamSheet['lineup']['bench'][number] }
)

/* The bar that follows the scroll is about this tall: the scoreboard counts as gone once it is that far up. */
const barRoom = '48px 0px 0px 0px'

/**
 * Whether the scoreboard has scrolled out of sight, and the way back to it.
 * The board scrolls the document, so the window is what it is measured against.
 */
function useScrolledAway(): [(element: HTMLElement | null) => () => void, boolean, () => void] {
  const [away, setAway] = useState(false)
  const target = useRef<HTMLElement | null>(null)
  const watch = useCallback((element: HTMLElement | null) => {
    target.current = element
    if (!element) return () => undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setAway(!entry.isIntersecting && entry.boundingClientRect.top < 0)
      },
      { rootMargin: barRoom },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      target.current = null
    }
  }, [])
  return [
    watch,
    away,
    () => {
      target.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    },
  ]
}

/* An action under the goal buttons: an icon and one word, so nothing has to be guessed. */
const action =
  'flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-text px-1 text-sm font-semibold active:bg-surface-muted disabled:opacity-40'

function plain(_team: TeamSheet, content: ReactNode, className: string): ReactNode {
  return <span className={className}>{content}</span>
}

/**
 * A match being played: huge clock and score, one tap per goal, optional
 * detail. The pelada's Dia do jogo and a championship's game page both play
 * their matches here; what differs comes in as props.
 */
export function LiveMatch({
  match,
  events,
  squad,
  length,
  label,
  anyone,
  waiting,
  wrap = plain,
  onEnd,
  barHost = 'window',
  after,
  place,
  onAttach,
  deciders,
}: {
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  /** How long it is meant to last: the pelada's or the championship's. */
  length: MatchLength
  /** Which match, in the scoreboard's corner: "Jogo 3", a round. */
  label: ReactNode
  /** Who may be named for a side logged with no lineup: whoever is here, or the rosters. */
  anyone: readonly PlayerId[]
  /** A pelada's people outside, in the order of the line: who the lineup sheet offers first. */
  waiting?: readonly PlayerId[] | undefined
  /** A side's badge and name, as a link to its team's page where it has one. */
  wrap?: TeamWrap
  /** "Fim de jogo": ends it at once unless the screen asks first. */
  onEnd?: (() => void) | undefined
  /**
   * Where the bar that follows the scroll goes: over the window, where the
   * screen owns it, or into an element the screen keeps stuck at the top of
   * its own column (`null` until it is mounted).
   */
  barHost?: HTMLElement | null | 'window'
  /** Right under "Encerrar jogo", in the thumb zone: the next match's row. */
  after?: ReactNode
  /** Where it is played, as a small control in the scoreboard's corner. */
  place?: ReactNode
  /** Offers photos and videos with a line logged from "Lance". */
  onAttach?: AttachMedia | undefined
  /** What may settle a level score here: the day's draw rule or the stage's (design section 3.1). */
  deciders: {
    rule: DeciderRule
    /** Whether what the game settles is level now. Absent: its own score is. */
    level?: boolean | undefined
    defaults: ShootoutDefaults
    /** Under "passa o melhor colocado": who goes through when it ends level. */
    betterPlaced?: string | undefined
    /** A pelada's match: every level score is asked about, with every way to settle it. */
    asksAlways?: boolean | undefined
    /** What ending level does, said on the card: who leaves by the day's rule. */
    note?: ReactNode
  }
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  /* Extra time counts up from its own start, with no horn: it has no set length. */
  const period = extraTimeOf(events)
  const clock = useMatchClock(
    period?.at ?? match.startedAt,
    period === undefined ? length.matchMinutes : null,
    events,
  )
  const score = scoreOf(match, events)
  const standing = deciderOf(match, events)
  const shootout = standing?.kind === 'shootout' ? standing : undefined
  /* "Pênaltis" picked at the whistle: the set-up shows until its first team is tapped. */
  const [choosing, setChoosing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const matchEnd = useMatchEnd({
    match,
    events,
    rule: deciders.rule,
    level: deciders.level ?? score.home === score.away,
    asksAlways: deciders.asksAlways,
    onEnd,
  })
  const extraGoals = scoringEvents(events).filter((event) => inExtraTime(event, events))
  const goldenScored = period?.goldenGoal === true && extraGoals.length > 0
  const shootoutScore = shootout?.score ?? shootout?.state?.scored
  /* The goal just logged, waiting for optional detail. */
  const [pending, setPending] = useState<Pending>()
  const [notice, setNotice] = useState('')
  const [carding, setCarding] = useState(false)
  /* The lineup sheet, open on a side: "Troca" opens the home one, a team's own button its own. */
  const [lineupOf, setLineupOf] = useState<Side>()
  const [logging, setLogging] = useState<LogDraft>()
  const [scoreboard, scrolledAway, backToScore] = useScrolledAway()
  const canUndo = effectiveEvents(events).length > 0

  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  if (!home || !away) return null

  function peopleOf(team: TeamSheet): readonly PlayerId[] {
    const members = squadOf(team.lineup)
    /* Score only, no lineup: anyone who may have played. */
    return members.length > 0 ? members : anyone
  }

  function goal(team: TeamSheet) {
    buzz(40)
    setNotice('')
    void recordGoal({ matchId: match.id, teamId: team.id }).then((eventId) => {
      setPending({ step: 'scorer', eventId, team })
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 @2xl/play:max-w-none">
      {/*
       * Follows the scroll once the scoreboard is out of sight: score, clock and
       * sides in one thin bar, which leads back to the scoreboard. Its name
       * is the sides and the score it shows; the ticking clock stays out of it.
       * On the body: a named container may hold what is fixed inside it, and
       * the board's theme is on the document.
       */}
      {scrolledAway && barHost !== null
        ? createPortal(
            <button
              type="button"
              data-testid="live-bar"
              onClick={backToScore}
              className={cn(
                'pt-safe border-b border-stage-line bg-stage text-on-stage',
                barHost === 'window' ? 'fixed inset-x-0 top-0 z-30' : 'w-full',
              )}
            >
              <span className="mx-auto flex min-h-12 w-full max-w-5xl items-center gap-2 px-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex w-16 shrink-0 items-center gap-0.5 text-left font-teletext text-xl text-volt tabular-nums',
                    clock.paused && 'text-on-stage-muted',
                    clock.over && !clock.paused && 'animate-pulse',
                  )}
                >
                  {shootout && shootoutScore ? (
                    <FormattedMessage
                      id="result.note.shootout.live"
                      values={{ style: shootout.style, score: scoreText(shootoutScore) }}
                    />
                  ) : (
                    <>
                      {clock.paused ? <Pause className="size-4 shrink-0" /> : null}
                      {clock.label}
                    </>
                  )}
                </span>
                <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold">{teamName(home)}</span>
                  <TeamBadge
                    colours={home.colours}
                    picture={teamPicture(home)}
                    name={teamName(home)}
                    size="sm"
                  />
                </span>
                <span className="shrink-0 font-display text-3xl leading-none">
                  {scoreText(score)}
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <TeamBadge
                    colours={away.colours}
                    picture={teamPicture(away)}
                    name={teamName(away)}
                    size="sm"
                  />
                  <span className="min-w-0 truncate text-sm font-semibold">{teamName(away)}</span>
                </span>
                {/* As wide as the clock, so the score stays in the middle. */}
                <span aria-hidden="true" className="w-16 shrink-0 max-md:hidden" />
              </span>
              <span className="sr-only">
                {clock.paused && !shootout ? (
                  <>
                    <FormattedMessage id="play.paused" />
                    {space}
                  </>
                ) : null}
                <FormattedMessage id="play.sticky.back" />
              </span>
            </button>,
            barHost === 'window' ? document.body : barHost,
          )
        : null}
      <StageCard
        ref={scoreboard}
        className="flex scroll-mt-4 flex-col gap-3"
        data-testid="scoreboard"
      >
        <div className="flex min-h-11 items-center justify-between gap-2 font-teletext text-xl tracking-widest uppercase">
          {shootout ? (
            <span className="text-volt">
              <FormattedMessage id="decider.phase.shootout" values={{ style: shootout.style }} />
            </span>
          ) : period ? (
            /* The label is the way back from extra time started by mistake. */
            <Menu
              align="start"
              trigger={
                <button
                  type="button"
                  className="-mx-1 flex min-h-11 items-center gap-1 rounded-lg px-1 text-volt uppercase"
                  data-testid="phase-label"
                >
                  <FormattedMessage
                    id={
                      period.goldenGoal === true
                        ? 'decider.phase.goldenGoal'
                        : 'decider.phase.extraTime'
                    }
                  />
                  <ChevronDown aria-hidden="true" className="size-4" />
                  <span className="sr-only">
                    <FormattedMessage id="decider.phase.menu" />
                  </span>
                </button>
              }
            >
              <MenuItem
                testId="extra-time-cancel"
                onSelect={() => {
                  if (extraGoals.length > 0) setCancelling(true)
                  else void cancelDecider({ matchId: match.id, eventId: period.id })
                }}
              >
                <FormattedMessage id="decider.extraTime.cancel" />
              </MenuItem>
            </Menu>
          ) : (
            <span className="shrink-0 whitespace-nowrap text-volt">
              {clock.paused ? (
                <FormattedMessage id="play.paused" />
              ) : clock.over ? (
                <FormattedMessage id="play.timeUp" />
              ) : (
                <FormattedMessage id="play.live" />
              )}
            </span>
          )}
          <span className="flex min-w-0 items-center gap-1 text-on-stage-muted">
            <span className="min-w-0 truncate">{label}</span>
            {place}
          </span>
        </div>
        {shootout && shootoutScore ? (
          /* In a shoot-out its count takes the clock's place; the game's score stays below. */
          <p
            className="text-center font-teletext text-8xl leading-none text-volt tabular-nums"
            data-testid="shootout-score"
          >
            {scoreText(shootoutScore)}
          </p>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <p
              role="timer"
              aria-label={intl.formatMessage({ id: 'play.timer' })}
              data-testid="clock"
              data-paused={clock.paused}
              className={cn(
                'text-center font-teletext text-8xl leading-none text-volt',
                clock.paused && 'text-on-stage-muted',
                clock.over && !clock.paused && 'animate-pulse',
              )}
            >
              {clock.label}
            </p>
            {/*
             * Stopped is said in words beside the dimmed digits, and the
             * button turns into the volt "Continuar": three signs, not a colour.
             */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {clock.paused ? (
                <span
                  className="inline-flex min-h-12 items-center gap-1.5 rounded-full border-2 border-dashed border-on-stage-muted px-4 font-teletext text-lg tracking-widest text-on-stage uppercase"
                  data-testid="clock-paused"
                >
                  <Pause aria-hidden="true" className="size-5" />
                  <FormattedMessage id="play.paused" />
                </span>
              ) : null}
              <button
                type="button"
                data-testid="clock-toggle"
                className={cn(
                  'inline-flex min-h-12 items-center gap-2 rounded-full border-2 px-5 text-lg font-semibold transition-transform active:scale-95',
                  clock.paused
                    ? 'border-volt bg-volt text-on-volt'
                    : 'border-on-stage text-on-stage',
                )}
                onClick={() => {
                  buzz()
                  void setClockRunning({ matchId: match.id, running: clock.paused })
                }}
              >
                {clock.paused ? (
                  <Play aria-hidden="true" className="size-5" />
                ) : (
                  <Pause aria-hidden="true" className="size-5" />
                )}
                <FormattedMessage id={clock.paused ? 'play.clock.resume' : 'play.clock.pause'} />
              </button>
            </div>
          </div>
        )}
        {/* Narrow, a team's lineup button sits under its name, so the name keeps the width. */}
        <div className="@container">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1 @md:flex-row @md:items-center @md:gap-2">
              {wrap(
                home,
                <>
                  <TeamBadge
                    colours={home.colours}
                    picture={teamPicture(home)}
                    name={teamName(home)}
                  />
                  <span className="truncate font-semibold">{teamName(home)}</span>
                </>,
                'flex max-w-full min-w-0 items-center gap-2',
              )}
              <IconButton
                label={intl.formatMessage({ id: 'lineupSheet.open' }, { team: teamName(home) })}
                tone="onStage"
                data-testid="lineup-open-home"
                onClick={() => {
                  setLineupOf('home')
                }}
              >
                <Shirt aria-hidden="true" />
              </IconButton>
            </div>
            <span
              className="shrink-0 font-display text-6xl leading-none sm:text-7xl"
              data-testid="score"
            >
              {scoreText(score)}
            </span>
            <div className="flex min-w-0 flex-1 flex-col-reverse items-end gap-1 @md:flex-row @md:items-center @md:justify-end @md:gap-2">
              <IconButton
                label={intl.formatMessage({ id: 'lineupSheet.open' }, { team: teamName(away) })}
                tone="onStage"
                data-testid="lineup-open-away"
                onClick={() => {
                  setLineupOf('away')
                }}
              >
                <Shirt aria-hidden="true" />
              </IconButton>
              {wrap(
                away,
                <>
                  <span className="truncate font-semibold">{teamName(away)}</span>
                  <TeamBadge
                    colours={away.colours}
                    picture={teamPicture(away)}
                    name={teamName(away)}
                  />
                </>,
                'flex max-w-full min-w-0 items-center gap-2',
              )}
            </div>
          </div>
        </div>
        {/* Screen readers hear the score change; the big digits are for the eyes. */}
        <p className="sr-only" role="status" aria-live="polite">
          <FormattedMessage
            id="play.score"
            values={{
              home: teamName(home),
              homeScore: score.home,
              away: teamName(away),
              awayScore: score.away,
            }}
          />
        </p>
      </StageCard>

      {shootout || choosing ? (
        <ShootoutFlow
          match={match}
          events={events}
          teams={{ home, away }}
          people={{ home: peopleOf(home), away: peopleOf(away) }}
          squad={squad}
          defaults={deciders.defaults}
          ownHeader={false}
          finish={{
            label: 'end',
            onFinish: () => {
              void finishMatch({ matchId: match.id })
            },
          }}
          onBack={() => {
            setChoosing(false)
          }}
        />
      ) : matchEnd.asking ? (
        <LevelPanel
          options={matchEnd.options}
          extraTimePlayed={period !== undefined}
          kickStyle={deciders.defaults.style}
          betterPlaced={deciders.betterPlaced}
          note={deciders.note}
          onBack={matchEnd.close}
          onPick={(option) => {
            buzz([30, 50, 30])
            matchEnd.close()
            switch (option) {
              case 'extraTime':
              case 'goldenGoal':
                void startExtraTime({
                  matchId: match.id,
                  ...(option === 'goldenGoal' ? { goldenGoal: true } : {}),
                })
                return
              case 'shootout':
                setChoosing(true)
                return
              case 'end':
                void finishMatch({ matchId: match.id })
            }
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {[home, away].map((team) => (
              <TeamPaint key={team.id} colours={team.colours}>
                <button
                  type="button"
                  data-testid={`goal-${team.id}`}
                  onClick={() => {
                    goal(team)
                  }}
                  className={cn(
                    'flex min-h-28 items-center justify-center rounded-3xl border-2 border-text px-2 font-display text-4xl break-words uppercase transition-transform active:scale-95',
                    teamSurface,
                  )}
                >
                  <FormattedMessage id="play.goal" values={{ team: teamName(team) }} />
                </button>
              </TeamPaint>
            ))}
          </div>

          {pending?.step === 'scorer' ? (
            <ScorerPicker
              step="scorer"
              squad={squad}
              people={peopleOf(pending.team)}
              onSkip={() => {
                setPending(undefined)
              }}
              onPick={(scorerId) => {
                buzz()
                setNotice(
                  intl.formatMessage({ id: 'play.scorer.done' }, { name: nameOf(squad, scorerId) }),
                )
                setPending(undefined)
                const { team } = pending
                void amendGoal({ eventId: pending.eventId, scorerId }).then((eventId) => {
                  if (eventId === undefined) return
                  /* Unless another goal was tapped meanwhile. */
                  setPending((current) => current ?? { step: 'assist', eventId, team, scorerId })
                })
              }}
            />
          ) : null}
          {pending?.step === 'assist' ? (
            <ScorerPicker
              step="assist"
              squad={squad}
              people={peopleOf(pending.team).filter((id) => id !== pending.scorerId)}
              onSkip={() => {
                setPending(undefined)
              }}
              onPick={(assistId) => {
                buzz()
                setNotice(
                  intl.formatMessage({ id: 'play.assist.done' }, { name: nameOf(squad, assistId) }),
                )
                setPending(undefined)
                void amendGoal({ eventId: pending.eventId, assistId })
              }}
            />
          ) : null}

          <p role="status" className="min-h-6 text-center font-semibold" data-testid="play-notice">
            {notice === '' && goldenScored ? (
              <FormattedMessage id="decider.golden.scored" />
            ) : (
              notice
            )}
          </p>

          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              disabled={!canUndo}
              data-testid="play-undo"
              title={intl.formatMessage({ id: 'play.undo' })}
              className={action}
              onClick={() => {
                buzz()
                if (!undoLastEvent({ matchId: match.id })) return
                setPending(undefined)
                setNotice(intl.formatMessage({ id: 'play.undone' }))
              }}
            >
              <Undo2 aria-hidden="true" className="size-7" />
              <FormattedMessage id="play.action.undo" />
            </button>
            <button
              type="button"
              data-testid="play-sub"
              className={action}
              onClick={() => {
                setLineupOf('home')
              }}
            >
              <ArrowLeftRight aria-hidden="true" className="size-7" />
              <FormattedMessage id="play.action.sub" />
            </button>
            <button
              type="button"
              data-testid="play-card"
              className={action}
              onClick={() => {
                setCarding(true)
              }}
            >
              <RectangleVertical aria-hidden="true" className="size-7" />
              <FormattedMessage id="play.action.card" />
            </button>
            {/* Anything else that happened: a save, a missed penalty, an own goal, a moment. */}
            <button
              type="button"
              data-testid="play-event"
              title={intl.formatMessage({ id: 'play.action.eventHint' })}
              className={action}
              onClick={() => {
                setLogging({ step: 'pick' })
              }}
            >
              <Plus aria-hidden="true" className="size-7" />
              <FormattedMessage id="play.action.event" />
            </button>
          </div>
          <Button
            size="court"
            fullWidth
            data-testid="play-end"
            className={cn(goldenScored && 'animate-pulse')}
            onClick={() => {
              buzz([60, 40, 60])
              matchEnd.end()
            }}
          >
            <FormattedMessage id="play.end" />
          </Button>
        </>
      )}
      {after}
      {period ? (
        <AskSheet
          open={cancelling}
          onOpenChange={setCancelling}
          question={intl.formatMessage({ id: 'decider.extraTime.cancel.ask' })}
          confirm={intl.formatMessage({ id: 'decider.extraTime.cancel' })}
          testId="extra-time-ask"
          onConfirm={() => {
            void cancelDecider({ matchId: match.id, eventId: period.id })
          }}
        />
      ) : null}

      <CardSheet
        open={carding}
        onOpenChange={setCarding}
        match={match}
        home={home}
        away={away}
        squad={squad}
        anyone={anyone}
        onLogged={(name, card) => {
          setPending(undefined)
          setNotice(intl.formatMessage({ id: `play.card.done.${card}` }, { name }))
        }}
      />
      <LogEvent
        draft={logging}
        onDraftChange={(draft) => {
          /* Whatever is logged here is not the goal waiting for its scorer. */
          if (draft === undefined) setPending(undefined)
          setLogging(draft)
        }}
        match={match}
        events={events}
        squad={squad}
        session={length}
        onAttach={onAttach}
      />
      <LineupSheet
        open={lineupOf !== undefined}
        onOpenChange={(open) => {
          if (!open) setLineupOf(undefined)
        }}
        match={match}
        events={events}
        squad={squad}
        side={lineupOf}
        waiting={waiting}
        onLogged={() => {
          setPending(undefined)
          setNotice(intl.formatMessage({ id: 'sub.done' }))
        }}
      />
    </div>
  )
}
