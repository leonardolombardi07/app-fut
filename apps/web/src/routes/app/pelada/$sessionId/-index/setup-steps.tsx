import { squadOf } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { Check, UserPlus, Users } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { type SessionDay } from '../-shared/use-session-day'

/** Where a new pelada stands: who plays, then the teams. The day opens with both. */
export function setupOf({ roster, play }: SessionDay): { players: number; teams: number } {
  return {
    players: roster.confirmed.length,
    teams: play.teams.filter((team) => squadOf(team.lineup).length > 0).length,
  }
}

/** Whether the pelada is ready for its day: someone coming and teams with people in them. */
export function isSetUp(day: SessionDay): boolean {
  const { players, teams } = setupOf(day)
  return players > 0 && teams > 0
}

type Status = 'done' | 'now' | 'later'

/**
 * A pelada just made has nobody and no teams: the overview says what to do
 * next, in order, each step with its own action. Opening the day comes last,
 * once there is something to run it with.
 */
export function SetupSteps({
  day,
  onAddPlayer,
  onOpenList,
}: {
  day: SessionDay
  onAddPlayer: () => void
  onOpenList: () => void
}) {
  const intl = useIntl()
  const { players, teams } = setupOf(day)
  const sessionId = day.session.id
  const playersStatus: Status = players > 0 ? 'done' : 'now'
  const teamsStatus: Status = teams > 0 ? 'done' : players > 0 ? 'now' : 'later'

  return (
    <ol className="flex flex-col" data-testid="session-setup">
      <Step
        number={1}
        status={playersStatus}
        titleId="session.setup.players"
        detail={
          players === 0
            ? intl.formatMessage({ id: 'session.setup.players.none' })
            : intl.formatMessage({ id: 'session.setup.players.some' }, { count: players })
        }
        action={
          <>
            <Button
              size="sm"
              variant={playersStatus === 'now' ? 'primary' : 'secondary'}
              data-testid="add-guest"
              onClick={onAddPlayer}
            >
              <UserPlus aria-hidden="true" className="size-4 shrink-0" />
              <FormattedMessage id="session.manage.addGuest" />
            </Button>
            <Button size="sm" variant="ghost" data-testid="setup-list" onClick={onOpenList}>
              <FormattedMessage id="session.setup.players.list" />
            </Button>
          </>
        }
      />
      <Step
        number={2}
        status={teamsStatus}
        titleId="session.setup.teams"
        detail={
          teamsStatus === 'later'
            ? intl.formatMessage({ id: 'session.setup.teams.waiting' })
            : teams === 0
              ? intl.formatMessage({ id: 'session.setup.teams.none' })
              : intl.formatMessage({ id: 'session.setup.teams.some' }, { count: teams })
        }
        action={
          teamsStatus === 'later' ? null : (
            <Link
              to="/app/pelada/$sessionId/times"
              params={{ sessionId }}
              className={buttonClass({
                size: 'sm',
                variant: teamsStatus === 'now' ? 'primary' : 'secondary',
              })}
              data-testid="quick-teams"
            >
              <Users aria-hidden="true" className="size-4 shrink-0" />
              <FormattedMessage id="session.quick.teams" />
            </Link>
          )
        }
      />
      <Step
        number={3}
        status="later"
        titleId="session.setup.day"
        detail={intl.formatMessage({ id: 'session.setup.day.waiting' })}
        action={null}
      />
    </ol>
  )
}

function Step({
  number,
  status,
  titleId,
  detail,
  action,
}: {
  number: number
  status: Status
  titleId: MessageKey
  detail: string
  action: ReactNode
}) {
  return (
    <li
      className="flex flex-col gap-2 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0 @sm:flex-row @sm:items-center"
      data-testid={`session-setup-${String(number)}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
            status === 'done' && 'border-2 border-positive text-positive',
            status === 'now' && 'bg-action text-on-action',
            status === 'later' && 'border border-border text-text-muted',
          )}
        >
          {status === 'done' ? (
            <>
              <Check aria-hidden="true" className="size-4" />
              <span className="sr-only">
                <FormattedMessage id="session.setup.done" />
              </span>
            </>
          ) : (
            <>
              <span className="sr-only">
                <FormattedMessage id="session.setup.step" values={{ number }} />
              </span>
              <span aria-hidden="true">{number}</span>
            </>
          )}
        </span>
        <div className="flex min-w-0 flex-col">
          <span className={cn('font-semibold', status === 'later' && 'text-text-muted')}>
            <FormattedMessage id={titleId} />
          </span>
          <span className="text-sm text-text-muted">{detail}</span>
        </div>
      </div>
      {action === null ? null : (
        <div className="flex flex-wrap items-center gap-2 pl-11 @sm:pl-0">{action}</div>
      )}
    </li>
  )
}
