import {
  deciderOf,
  extraTimeOf,
  matchResultOf,
  sideStart,
  type PreviewSide,
  type Session,
  type Shootout,
  type Side,
} from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Goal, Pause, X } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { useGroup, useSession } from '@/lib/data'
import { cn } from '@/lib/cn'
import { ResultNote } from '@/lib/match-result'
import { scoreText, space, versus } from '@/lib/punctuation'
import { NotFound } from '../../../-shared/not-found'
import { useMatchClock } from '../../../-shared/match/match-clock'
import { useGoalLimit } from '../../../-shared/match/goal-limit'
import { useLiveMatchUp } from '../-shared/match-up/use-live-match-up'
import { useSessionDay } from '../-shared/use-session-day'
import { TeamLink, useTeamPages } from '../-shared/team-link'
import { useSessionPlay } from '../-shared/use-session-play'
import { pageHead } from '@/lib/head'
import { useTeamName } from '@/lib/team-label'
import { SessionTeamNames } from '../-shared/session-team-names'
import { TeamMark } from '@/lib/team-mark'

/* For a TV at the side of the court. Read-only; the board drives it. Celebration register. */
export const Route = createFileRoute('/app/pelada/$sessionId/placar/')({
  head: () => pageHead({ title: 'meta.session.scoreboard.title' }),
  component: ScoreboardScreen,
})

function ScoreboardScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return (
    <SessionTeamNames sessionId={session.id}>
      <Scoreboard session={session} />
    </SessionTeamNames>
  )
}

function NextSide({ side }: { side: PreviewSide }) {
  const teamName = useTeamName()
  if (side.kind === 'winner') {
    return (
      <span className="text-on-stage-muted">
        <FormattedMessage id="nextMatch.winner" />
      </span>
    )
  }
  return (
    <span className="flex min-w-0 items-center gap-2">
      <TeamMark team={side.sheet} name={teamName(side.sheet)} size="sm" />
      <span className="truncate">{teamName(side.sheet)}</span>
    </span>
  )
}

/** So who waits at the side of the court knows without asking (design/dynamic-teams.md 4.5). */
function NextLine({ session }: { session: Session }) {
  const day = useSessionDay(session)
  const matchUp = useLiveMatchUp(day)
  const { home, away } = matchUp.shown
  return (
    <p
      className="flex max-w-full min-w-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 font-stencil text-2xl uppercase md:text-3xl"
      data-testid="tv-next"
    >
      <span className="font-teletext tracking-widest text-volt">
        <FormattedMessage id="dayLine.tv.next" />
      </span>
      <NextSide side={home} />
      <span className="text-on-stage-muted">{versus}</span>
      <NextSide side={away} />
    </p>
  )
}

function TvShootout({ shootout, names }: { shootout: Shootout; names: Record<Side, string> }) {
  const scored = shootout.score ?? shootout.state?.scored ?? { home: 0, away: 0 }
  const next = shootout.state?.next
  return (
    <div className="flex flex-col items-center gap-3" data-testid="tv-shootout">
      <p role="status" className="font-display text-7xl leading-none tabular-nums">
        <span className="sr-only">
          <FormattedMessage
            id="shootout.status"
            values={{
              style: shootout.style,
              home: names.home,
              homeScore: scored.home,
              away: names.away,
              awayScore: scored.away,
            }}
          />
        </span>
        <span aria-hidden="true">
          {scored.home}
          {space}
          <span className="text-on-stage-muted">{versus}</span>
          {space}
          {scored.away}
        </span>
      </p>
      {(['home', 'away'] as const).map((side) => {
        const kicks = shootout.kicks.filter((kick) => kick.side === side)
        const slots = Math.max(shootout.bestOf, kicks.length + (next === side ? 1 : 0))
        return (
          <p key={side} aria-hidden="true" className="flex items-center gap-2">
            {Array.from({ length: slots }, (_, index) => {
              const kick = kicks[index]
              return (
                <span
                  key={index}
                  className={cn(
                    'size-6 rounded-full border-2',
                    kick === undefined
                      ? cn(
                          'border-stage-line',
                          next === side && index === kicks.length && 'animate-pulse border-volt',
                        )
                      : kick.outcome === 'scored'
                        ? 'border-volt bg-volt'
                        : 'border-on-stage',
                  )}
                />
              )
            })}
          </p>
        )
      })}
    </div>
  )
}

function Scoreboard({ session }: { session: Session }) {
  const teamName = useTeamName()
  const { id: sessionId, groupId } = session
  const intl = useIntl()
  const group = useGroup(groupId)
  const { matches, eventsByMatch } = useSessionPlay(sessionId)
  const live = matches.find((match) => match.status === 'live')
  const shown = live ?? matches.filter((match) => match.status === 'finished').at(-1)
  const events = shown ? (eventsByMatch.get(shown.id) ?? []) : []
  /* Extra time counts up from its own start, as on the board. */
  const period = live ? extraTimeOf(events) : undefined
  const clock = useMatchClock(
    period?.at ?? live?.startedAt,
    period === undefined ? session.matchMinutes : null,
    events,
  )
  const standing = live ? deciderOf(live, events) : undefined
  const shootout = standing?.kind === 'shootout' ? standing : undefined
  const limit = useGoalLimit(live, events)
  /* As on the board: extra time and a shoot-out are past the goal limit. */
  const reached = period === undefined && !shootout ? limit.reached : undefined
  const result = shown ? matchResultOf(shown, events) : undefined
  const home = shown && sideStart(shown, events, 'home')
  const away = shown && sideStart(shown, events, 'away')
  const exitLabel = intl.formatMessage({ id: 'scoreboard.exit' })
  const teamPages = useTeamPages(session)

  return (
    <main className="scanlines flex min-h-dvh flex-col bg-stage p-6 text-on-stage" data-testid="tv">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-teletext text-2xl tracking-widest text-volt uppercase">
          {shootout ? (
            <FormattedMessage id="decider.phase.shootout" values={{ style: shootout.style }} />
          ) : period ? (
            <FormattedMessage
              id={
                period.goldenGoal === true ? 'decider.phase.goldenGoal' : 'decider.phase.extraTime'
              }
            />
          ) : live && reached !== undefined && limit.target !== undefined ? (
            <FormattedMessage id="play.goalLimit.reached.short" values={{ goals: limit.target }} />
          ) : live ? (
            <FormattedMessage id={clock.paused ? 'play.paused' : 'play.live'} />
          ) : (
            <FormattedMessage id="scoreboard.waiting" />
          )}
          {group ? <span className="ml-4 text-on-stage-muted">{group.name}</span> : null}
        </h1>
        <Tooltip label={exitLabel}>
          <Link
            to="/app/pelada/$sessionId/campo"
            params={{ sessionId }}
            aria-label={exitLabel}
            className="inline-flex size-11 items-center justify-center rounded-full"
          >
            <X aria-hidden="true" />
          </Link>
        </Tooltip>
      </header>

      {shown && home && away ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6">
          {shootout ? (
            <p className="font-teletext text-8xl leading-none tracking-widest text-volt uppercase">
              <FormattedMessage id="decider.phase.shootout" values={{ style: shootout.style }} />
            </p>
          ) : live ? (
            <div className="flex flex-col items-center gap-3">
              <p
                role="timer"
                data-paused={clock.paused}
                className={cn(
                  'font-teletext text-8xl leading-none text-volt',
                  clock.paused && 'text-on-stage-muted',
                )}
              >
                {clock.label}
              </p>
              {clock.paused ? (
                <p
                  className="inline-flex items-center gap-3 rounded-full border-2 border-dashed border-on-stage-muted px-6 py-2 font-teletext text-4xl tracking-widest uppercase"
                  data-testid="tv-paused"
                >
                  <Pause aria-hidden="true" className="size-8" />
                  <FormattedMessage id="play.paused" />
                </p>
              ) : null}
              {limit.target === undefined || period !== undefined ? null : (
                <p
                  className={cn(
                    'inline-flex items-center gap-3 rounded-full border-2 px-6 py-2 font-teletext text-4xl tracking-widest uppercase',
                    reached === undefined
                      ? 'border-on-stage-muted text-on-stage'
                      : 'animate-pulse border-volt bg-volt text-on-volt',
                  )}
                  data-testid="tv-goal-limit"
                >
                  <Goal aria-hidden="true" className="size-8" />
                  <FormattedMessage id="play.goalLimit" values={{ goals: limit.target }} />
                </p>
              )}
            </div>
          ) : null}
          <p className="font-display text-9xl leading-none" data-testid="tv-score">
            {scoreText(result?.score ?? { home: 0, away: 0 })}
          </p>
          {shootout ? (
            <TvShootout
              shootout={shootout}
              names={{ home: teamName(home), away: teamName(away) }}
            />
          ) : !live && result ? (
            <ResultNote
              result={result}
              names={{ home: teamName(home), away: teamName(away) }}
              className="text-3xl text-on-stage-muted"
            />
          ) : null}
          <div className="flex w-full max-w-3xl flex-col items-center gap-4 md:flex-row md:justify-between md:gap-6">
            <TeamLink
              sessionId={sessionId}
              teamId={home.id}
              pages={teamPages}
              className="flex max-w-full min-w-0 items-center gap-3"
            >
              {/* Inside the team's link when it has a page. */}
              <TeamMark
                team={home}
                name={teamName(home)}
                size="lg"
                zoomable={!teamPages(home.id)}
              />
              <span className="truncate font-stencil text-4xl uppercase md:text-5xl">
                {teamName(home)}
              </span>
            </TeamLink>
            <TeamLink
              sessionId={sessionId}
              teamId={away.id}
              pages={teamPages}
              className="flex max-w-full min-w-0 items-center gap-3"
            >
              <span className="truncate font-stencil text-4xl uppercase md:text-5xl">
                {teamName(away)}
              </span>
              <TeamMark
                team={away}
                name={teamName(away)}
                size="lg"
                zoomable={!teamPages(away.id)}
              />
            </TeamLink>
          </div>
          {session.status === 'live' ? <NextLine session={session} /> : null}
        </div>
      ) : (
        <p className="flex flex-1 items-center justify-center font-stencil text-5xl uppercase">
          <FormattedMessage id="scoreboard.empty" />
        </p>
      )}
    </main>
  )
}
