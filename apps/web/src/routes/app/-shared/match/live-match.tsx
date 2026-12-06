import {
  effectiveEvents,
  scoreOf,
  sideNow,
  squadOf,
  type Match,
  type MatchEvent,
  type MatchEventId,
  type PlayerId,
  type TeamSheet,
} from '@repo/domain'
import { ArrowLeftRight, Plus, RectangleVertical, Undo2 } from 'lucide-react'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { TeamBadge, teamSurface } from '@/components/ui/team-badge'
import { amendGoal, finishMatch, recordGoal, undoLastEvent, teamPicture } from '@/lib/data'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { scoreText } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type AttachMedia } from '../media/line-media'
import { nameOf, type Squad } from '../use-squad'
import { buzz } from './buzz'
import { CardSheet } from './card-sheet'
import { type MatchLength } from './event-sheet'
import { LogEvent, type LogDraft } from './log-event'
import { useMatchClock } from './match-clock'
import { type TeamWrap } from './scoreboard'
import { ScorerPicker } from './scorer-picker'
import { SubstitutionSheet } from './substitution-sheet'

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
  wrap = plain,
  onEnd,
  barHost = 'window',
  after,
  place,
  onAttach,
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
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const clock = useMatchClock(match.startedAt, length.matchMinutes)
  const score = scoreOf(match, events)
  /* The goal just logged, waiting for optional detail. */
  const [pending, setPending] = useState<Pending>()
  const [notice, setNotice] = useState('')
  const [carding, setCarding] = useState(false)
  const [substituting, setSubstituting] = useState(false)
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
                'border-b border-stage-line bg-stage text-on-stage',
                barHost === 'window' ? 'pt-safe fixed inset-x-0 top-0 z-30' : 'w-full',
              )}
            >
              <span className="mx-auto flex min-h-12 w-full max-w-5xl items-center gap-2 px-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    'w-16 shrink-0 text-left font-teletext text-xl text-volt tabular-nums',
                    clock.over && 'animate-pulse',
                  )}
                >
                  {clock.label}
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
          <span className="text-volt">
            {clock.over ? (
              <FormattedMessage id="play.timeUp" />
            ) : (
              <FormattedMessage id="play.live" />
            )}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-on-stage-muted">
            <span className="min-w-0 truncate">{label}</span>
            {place}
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
            'flex min-w-0 items-center gap-2',
          )}
          <span className="shrink-0 font-display text-7xl leading-none" data-testid="score">
            {scoreText(score)}
          </span>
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
            'flex min-w-0 items-center gap-2',
          )}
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
        {notice}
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
            setSubstituting(true)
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
        onClick={() => {
          buzz([60, 40, 60])
          if (onEnd) onEnd()
          else void finishMatch({ matchId: match.id })
        }}
      >
        <FormattedMessage id="play.end" />
      </Button>
      {after}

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
      <SubstitutionSheet
        open={substituting}
        onOpenChange={setSubstituting}
        match={match}
        events={events}
        squad={squad}
        onLogged={() => {
          setPending(undefined)
          setNotice(intl.formatMessage({ id: 'sub.done' }))
        }}
      />
    </div>
  )
}
