import {
  effectiveEvents,
  scoreOf,
  sideNow,
  squadOf,
  type Match,
  type MatchEvent,
  type MatchEventId,
  type Session,
  type TeamSheet,
} from '@repo/domain'
import { ArrowLeftRight, RectangleVertical, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { TeamBadge, teamSurface } from '@/components/ui/team-badge'
import { amendGoal, finishMatch, recordGoal, undoLastEvent, teamPicture } from '@/lib/data'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { scoreText } from '@/lib/punctuation'
import { useMatchClock } from '../../-shared/match-clock'
import { SubstitutionSheet } from '../../../../-shared/match/substitution-sheet'
import { TeamLink, useTeamPages } from '../../-shared/team-link'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { buzz } from './buzz'
import { CardSheet } from './card-sheet'
import { ScorerPicker } from './scorer-picker'
import { useTeamName } from '@/lib/team-label'

type Pending = { eventId: MatchEventId; team: TeamSheet } & (
  { step: 'scorer' } | { step: 'assist'; scorerId: TeamSheet['lineup']['bench'][number] }
)

/** A match being played: huge clock and score, one tap per goal, optional detail. */
export function LiveMatch({
  session,
  match,
  number,
  events,
  squad,
  after,
}: {
  session: Session
  match: Match
  number: number
  events: readonly MatchEvent[]
  squad: Squad
  /** Right under "Encerrar jogo", in the thumb zone: the next match's row. */
  after?: ReactNode
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const clock = useMatchClock(match.startedAt, session.matchMinutes)
  const teamPages = useTeamPages(session)
  const score = scoreOf(match, events)
  /* The goal just logged, waiting for optional detail. */
  const [pending, setPending] = useState<Pending>()
  const [notice, setNotice] = useState('')
  const [carding, setCarding] = useState(false)
  const [substituting, setSubstituting] = useState(false)
  const canUndo = effectiveEvents(events).length > 0

  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  if (!home || !away) return null

  function peopleOf(team: TeamSheet) {
    const members = squadOf(team.lineup)
    /* Score only, no lineup: anyone who is here. */
    return members.length > 0 ? members : squad.poolIds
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
          <TeamLink
            sessionId={session.id}
            teamId={home.id}
            pages={teamPages}
            className="flex min-w-0 items-center gap-2"
          >
            <TeamBadge colours={home.colours} picture={teamPicture(home)} name={teamName(home)} />
            <span className="truncate font-semibold">{teamName(home)}</span>
          </TeamLink>
          <span className="shrink-0 font-display text-7xl leading-none" data-testid="score">
            {scoreText(score)}
          </span>
          <TeamLink
            sessionId={session.id}
            teamId={away.id}
            pages={teamPages}
            className="flex min-w-0 items-center gap-2"
          >
            <span className="truncate font-semibold">{teamName(away)}</span>
            <TeamBadge colours={away.colours} picture={teamPicture(away)} name={teamName(away)} />
          </TeamLink>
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

      <div className="flex items-center justify-center gap-3">
        <IconButton
          label={intl.formatMessage({ id: 'play.undo' })}
          disabled={!canUndo}
          data-testid="play-undo"
          className="size-16 border-2 border-text"
          onClick={() => {
            buzz()
            if (!undoLastEvent({ matchId: match.id })) return
            setPending(undefined)
            setNotice(intl.formatMessage({ id: 'play.undone' }))
          }}
        >
          <Undo2 aria-hidden="true" className="size-7" />
        </IconButton>
        <IconButton
          label={intl.formatMessage({ id: 'sub.title' })}
          data-testid="play-sub"
          className="size-16 border-2 border-text"
          onClick={() => {
            setSubstituting(true)
          }}
        >
          <ArrowLeftRight aria-hidden="true" className="size-7" />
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
      </div>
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
      {after}

      <CardSheet
        open={carding}
        onOpenChange={setCarding}
        match={match}
        home={home}
        away={away}
        squad={squad}
        onLogged={(name, card) => {
          setPending(undefined)
          setNotice(intl.formatMessage({ id: `play.card.done.${card}` }, { name }))
        }}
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
