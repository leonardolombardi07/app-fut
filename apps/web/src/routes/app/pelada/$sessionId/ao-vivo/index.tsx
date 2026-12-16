import { type Session } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Moon, Sun, Tv, X } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import {
  coreSubject,
  daySubject,
  startSession,
  useAskDayLedger,
  useGroup,
  usePlayers,
  useSession,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { NotFound } from '../../../-shared/not-found'
import { QueueIndicatorHome } from '../../../-shared/queue/indicator-home'
import { useSessionDay } from '../-shared/use-session-day'
import { PlayStep } from './-index/play-step'
import { PresenceStep } from './-index/presence-step'
import { TeamsStep } from './-index/teams-step'
import { WrapStep } from './-index/wrap-step'
import { pageHead } from '@/lib/head'
import { SessionTeamNames } from '../-shared/session-team-names'

export const Route = createFileRoute('/app/pelada/$sessionId/ao-vivo/')({
  head: () => pageHead({ title: 'meta.session.board.title' }),
  component: BoardScreen,
})

type Step = 'presence' | 'teams' | 'play' | 'wrap'
const steps: readonly Step[] = ['presence', 'teams', 'play', 'wrap']
const stepLabel: Record<Step, MessageKey> = {
  presence: 'board.step.presence',
  teams: 'board.step.teams',
  play: 'board.step.play',
  wrap: 'board.step.wrap',
}

/** Used one-handed, in sunlight or under floodlights: high-contrast themes, no bottom navigation. */
function BoardScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return (
    <SessionTeamNames sessionId={session.id}>
      <Board session={session} />
    </SessionTeamNames>
  )
}

function Board({ session }: { session: Session }) {
  const { id: sessionId, status } = session
  const intl = useIntl()
  const navigate = useNavigate()
  const group = useGroup(session.groupId)
  const players = usePlayers([daySubject(sessionId), coreSubject(session.groupId)])
  const day = useSessionDay(session)
  const { can, roster, play } = day
  /* The wrap step checks the day's money: asked while the games are played, not when they end. */
  useAskDayLedger(session.groupId, sessionId, day.viewer.playerId)

  const [theme, setTheme] = useState<'court' | 'court-night'>('court')
  /* Derived on every render because the data arrives after mount; a step chosen by hand wins. */
  const [chosen, setChosen] = useState<Step>()
  const step: Step = chosen ?? (play.teams.length + play.matches.length > 0 ? 'play' : 'presence')

  const operates = group !== undefined && can('board.operate')
  useEffect(() => {
    if (!operates) return
    /* On the document, so what is drawn in a portal has it too. */
    const root = document.documentElement
    const before = root.dataset.theme ?? 'light'
    root.dataset.theme = theme
    return function leave() {
      root.dataset.theme = before
    }
  }, [operates, theme])

  if (!operates) return <NotFound />

  function go(next: Step) {
    /* Only a scheduled session goes live; a finished one stays finished. */
    if (next === 'play' && status === 'scheduled') void startSession({ sessionId })
    setChosen(next)
  }

  const exitLabel = intl.formatMessage({ id: 'board.exit' })

  return (
    <div data-theme={theme} className="flex min-h-dvh flex-col bg-surface text-text">
      <header className="flex min-h-16 items-center gap-2 px-3">
        <Tooltip label={exitLabel}>
          <Link
            to="/app/pelada/$sessionId"
            params={{ sessionId }}
            aria-label={exitLabel}
            data-testid="board-exit"
            className="inline-flex size-11 items-center justify-center rounded-full"
          >
            <X aria-hidden="true" />
          </Link>
        </Tooltip>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold tracking-wide uppercase">{group.name}</p>
          <h1 className="font-display text-2xl leading-tight uppercase">
            <FormattedMessage id="board.title" />
          </h1>
        </div>
        <QueueIndicatorHome />
        <Tooltip label={intl.formatMessage({ id: 'scoreboard.open' })}>
          <Link
            to="/app/pelada/$sessionId/placar"
            params={{ sessionId }}
            aria-label={intl.formatMessage({ id: 'scoreboard.open' })}
            data-testid="board-tv"
            className="inline-flex size-11 items-center justify-center rounded-full"
          >
            <Tv aria-hidden="true" />
          </Link>
        </Tooltip>
        <IconButton
          label={intl.formatMessage({
            id: theme === 'court' ? 'board.theme.night' : 'board.theme.day',
          })}
          data-testid="board-theme"
          onClick={() => {
            setTheme(theme === 'court' ? 'court-night' : 'court')
          }}
        >
          {theme === 'court' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
        </IconButton>
      </header>

      <nav
        aria-label={intl.formatMessage({ id: 'board.steps' })}
        className="mx-auto grid w-full max-w-5xl grid-cols-4 gap-1 px-3"
      >
        {steps.map((value, index) => (
          <button
            key={value}
            type="button"
            aria-current={step === value ? 'step' : undefined}
            data-testid={`board-step-${value}`}
            onClick={() => {
              go(value)
            }}
            className={cn(
              'flex min-h-12 flex-col items-center justify-center rounded-xl border-2 text-xs font-semibold',
              step === value ? 'border-text bg-action text-on-action' : 'border-border',
            )}
          >
            <span className="font-display text-lg leading-none">{index + 1}</span>
            <FormattedMessage id={stepLabel[value]} />
          </button>
        ))}
      </nav>

      <main
        className={cn(
          'pb-safe mx-auto w-full flex-1 px-3 pt-5 lg:px-6',
          /* The board needs the width; the rest reads better closer together. */
          step === 'teams' ? 'max-w-none' : 'max-w-5xl',
        )}
      >
        {step === 'presence' ? (
          <PresenceStep
            roster={roster}
            players={players}
            onNext={() => {
              go('teams')
            }}
          />
        ) : null}
        {step === 'teams' ? (
          <TeamsStep
            day={day}
            onDone={() => {
              go('play')
            }}
          />
        ) : null}
        {step === 'play' ? (
          <PlayStep
            day={day}
            onWrap={() => {
              go('wrap')
            }}
          />
        ) : null}
        {step === 'wrap' ? (
          /* Its own boundary: the day's money is asked from the start, so this rarely waits. */
          <Suspense fallback={null}>
            <WrapStep
              day={day}
              group={group}
              onPresence={() => {
                go('presence')
              }}
              onFinished={() => {
                /* Replaces the day in the history: Back from the recap leads out, not into a finished day. */
                void navigate({
                  to: '/app/pelada/$sessionId/resenha',
                  params: { sessionId },
                  replace: true,
                })
              }}
            />
          </Suspense>
        ) : null}
      </main>
    </div>
  )
}
