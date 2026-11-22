import { type SessionId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Moon, Sun, Tv, X } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import {
  startSession,
  useGroup,
  usePlayers,
  useRoster,
  useSession,
  useStanding,
  useViewer,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { NotFound } from '../../../-shared/not-found'
import { useSessionPlay } from '../-shared/use-session-play'
import { PlayStep } from './-index/play-step'
import { PresenceStep } from './-index/presence-step'
import { TeamsStep } from './-index/teams-step'
import { WrapStep } from './-index/wrap-step'

export const Route = createFileRoute('/app/jogo/$sessionId/quadra/')({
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

/*
 * The session-day board: the most important screen in the product. Used
 * one-handed, in sunlight or under floodlights, so it has its own high-contrast
 * themes, 64pt+ targets and no bottom navigation.
 */
function BoardScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return (
    <Board
      sessionId={sessionId}
      groupId={session.groupId}
      capacity={session.capacity}
      status={session.status}
    />
  )
}

function Board({
  sessionId,
  groupId,
  capacity,
  status,
}: {
  status: NonNullable<ReturnType<typeof useSession>>['status']
  sessionId: SessionId
  groupId: NonNullable<ReturnType<typeof useSession>>['groupId']
  capacity: number
}) {
  const intl = useIntl()
  const navigate = useNavigate()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const session = useSession(sessionId)
  const roster = useRoster(sessionId, capacity)
  const players = usePlayers()
  const play = useSessionPlay(sessionId)
  const { can } = useStanding(groupId, viewer.playerId)

  const [theme, setTheme] = useState<'court' | 'court-night'>('court')
  /*
   * Resume where the session is: mid-game goes straight to the scoreboard. The
   * default is derived on every render because the data arrives after mount;
   * an explicit choice by the admin wins over it.
   */
  const [chosen, setChosen] = useState<Step>()
  const step: Step = chosen ?? (play.teams.length > 0 ? 'play' : 'presence')

  if (!group || !session || !can('board.operate')) return <NotFound />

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
            to="/app/jogo/$sessionId"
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
        <Tooltip label={intl.formatMessage({ id: 'scoreboard.open' })}>
          <Link
            to="/app/jogo/$sessionId/placar"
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
        className="grid grid-cols-4 gap-1 px-3"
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

      <main className="pb-safe flex-1 px-3 pt-5">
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
            sessionId={sessionId}
            groupId={groupId}
            roster={roster}
            players={players}
            onDone={() => {
              go('play')
            }}
          />
        ) : null}
        {step === 'play' ? (
          <PlayStep
            sessionId={sessionId}
            teams={play.teams}
            matches={play.matches}
            eventsByMatch={play.eventsByMatch}
            players={players}
            onWrap={() => {
              go('wrap')
            }}
          />
        ) : null}
        {step === 'wrap' ? (
          <WrapStep
            sessionId={sessionId}
            session={session}
            group={group}
            roster={roster}
            teams={play.teams}
            matches={play.matches}
            events={play.events}
            eventsByMatch={play.eventsByMatch}
            players={players}
            onFinished={() => {
              void navigate({ to: '/app/jogo/$sessionId/resenha', params: { sessionId } })
            }}
          />
        ) : null}
      </main>
    </div>
  )
}
