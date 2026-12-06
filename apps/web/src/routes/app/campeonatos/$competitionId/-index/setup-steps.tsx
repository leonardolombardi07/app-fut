import {
  competitionPlayers,
  gameReadiness,
  teamRoster,
  type Competition,
  type CompetitionId,
  type GroupId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { CalendarClock, Check, Play, UserPlus, Users } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { type Championship } from '@/lib/competition/use-championship'
import { changeCompetitionPlayers, useCompetition } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { useOpenSide } from '../../../-shared/player-peek'
import { SideView } from '../../../-shared/side-view'
import { PlayersField } from '../../-shared/entrants'

/*
 * A championship just made has teams by number and games without dates: the
 * overview says what to do next, in order, each step naming what is missing
 * and leading to where it is done. It goes once the first game is played.
 */

type Status = 'done' | 'now' | 'later'

/** Whether the steps are still worth showing: nothing has been played yet. */
export function settingUp(championship: Championship): boolean {
  return (
    championship.competition.status === 'running' &&
    !championship.matches.some((match) => championship.played(match))
  )
}

export function SetupSteps({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { competition, matches, teams } = championship
  const competitionId = competition.id
  const openSignUp = useOpenSignUp(competition)

  const size = competition.playersPerTeam
  const signed = competitionPlayers(competition).length
  const need = competition.teams.length * size
  const full = competition.teams.filter((team) => teamRoster(team).length >= size).length
  const open = matches.filter(
    (match) => match.status !== 'discarded' && !championship.played(match),
  )
  const undated = open.filter((match) => match.scheduledAt === undefined).length
  const first =
    open
      .filter((match) => match.scheduledAt !== undefined)
      .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))[0] ?? open[0]
  const home = first === undefined ? undefined : teams.get(first.homeTeamId)
  const away = first === undefined ? undefined : teams.get(first.awayTeamId)

  /*
   * Fewer people than the teams take is an ordinary championship: once
   * everyone signed up has a team and no team is empty, the teams are made,
   * and the dates and the first game are next.
   */
  const rosters = competition.teams.map((team) => teamRoster(team).length)
  const onTeams = rosters.reduce((sum, count) => sum + count, 0)
  const placed = signed > 0 && onTeams >= signed && rosters.every((count) => count > 0)
  const allFull = competition.teams.length > 0 && full === competition.teams.length
  const playersStatus: Status = (need > 0 && signed >= need) || placed ? 'done' : 'now'
  const teamsStatus: Status = allFull || placed ? 'done' : signed > 0 ? 'now' : 'later'
  const datesStatus: Status =
    open.length > 0 && undated === 0 ? 'done' : teamsStatus === 'done' ? 'now' : 'later'
  /* A game starts only once its two teams have people (C13.11): the teams come before it. */
  const firstPlayable =
    teamsStatus === 'done' && first !== undefined && gameReadiness(competition, first).ready
  const firstStatus: Status = datesStatus === 'done' && firstPlayable ? 'now' : 'later'
  /* A dated first game can be opened before every game has a date. */
  const firstReady = firstStatus === 'now' || (firstPlayable && first.scheduledAt !== undefined)

  return (
    <ol className="@container flex flex-col" data-testid="championship-setup">
      <Step
        number={1}
        status={playersStatus}
        titleId="championship.setup.players"
        detail={
          signed === 0
            ? intl.formatMessage(
                { id: 'championship.setup.players.none' },
                { need, teams: competition.teams.length },
              )
            : signed < need
              ? intl.formatMessage(
                  { id: 'championship.setup.players.some' },
                  { count: signed, missing: need - signed },
                )
              : intl.formatMessage({ id: 'championship.setup.players.enough' }, { count: signed })
        }
        action={
          openSignUp === undefined ? null : (
            <Button
              size="sm"
              variant={playersStatus === 'now' ? 'primary' : 'secondary'}
              data-testid="setup-sign-up"
              onClick={openSignUp}
            >
              <UserPlus aria-hidden="true" className="size-4 shrink-0" />
              <FormattedMessage id="championship.signUp.open" />
            </Button>
          )
        }
      />
      <Step
        number={2}
        status={teamsStatus}
        titleId="championship.setup.teams"
        detail={
          teamsStatus === 'later'
            ? intl.formatMessage({ id: 'championship.setup.teams.waiting' })
            : allFull
              ? intl.formatMessage(
                  { id: 'championship.setup.teams.done' },
                  { total: competition.teams.length },
                )
              : teamsStatus === 'done'
                ? intl.formatMessage(
                    { id: 'championship.setup.teams.short' },
                    { short: competition.teams.length - full },
                  )
                : intl.formatMessage(
                    { id: 'championship.setup.teams.some' },
                    { full, total: competition.teams.length },
                  )
        }
        action={
          <Link
            to="/app/campeonatos/$competitionId/times"
            params={{ competitionId }}
            className={buttonClass({
              size: 'sm',
              variant: teamsStatus === 'now' ? 'primary' : 'secondary',
            })}
            data-testid="setup-teams"
          >
            <Users aria-hidden="true" className="size-4 shrink-0" />
            <FormattedMessage id="championship.setup.teams.open" />
          </Link>
        }
      />
      <Step
        number={3}
        status={datesStatus}
        titleId="championship.setup.dates"
        detail={
          open.length === 0
            ? intl.formatMessage({ id: 'championship.setup.dates.none' })
            : undated > 0
              ? intl.formatMessage({ id: 'championship.setup.dates.some' }, { count: undated })
              : intl.formatMessage({ id: 'championship.setup.dates.done' })
        }
        action={
          open.length === 0 ? (
            <Link
              to="/app/campeonatos/$competitionId/jogos"
              params={{ competitionId }}
              className={buttonClass({ size: 'sm', variant: 'secondary' })}
              data-testid="setup-games"
            >
              <FormattedMessage id="championship.setup.games.open" />
            </Link>
          ) : (
            <Link
              to="/app/campeonatos/$competitionId/agenda"
              params={{ competitionId }}
              className={buttonClass({
                size: 'sm',
                variant: datesStatus === 'now' ? 'primary' : 'secondary',
              })}
              data-testid="setup-dates"
            >
              <CalendarClock aria-hidden="true" className="size-4 shrink-0" />
              <FormattedMessage id="championship.setup.dates.open" />
            </Link>
          )
        }
      />
      <Step
        number={4}
        status={firstStatus}
        titleId="championship.setup.first"
        detail={
          first?.scheduledAt !== undefined && home !== undefined && away !== undefined
            ? intl.formatMessage(
                { id: 'championship.setup.first.next' },
                {
                  home: teamName(home),
                  away: teamName(away),
                  when: intl.formatDate(first.scheduledAt, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: competition.timeZone,
                  }),
                },
              )
            : intl.formatMessage({ id: 'championship.setup.first.waiting' })
        }
        action={
          first === undefined ? null : (
            <Link
              to="/app/campeonatos/$competitionId/jogos/$matchId"
              params={{ competitionId, matchId: first.id }}
              className={buttonClass({ size: 'sm', variant: firstReady ? 'primary' : 'secondary' })}
              data-testid="setup-first"
            >
              {/* Starting is offered in its own words only once the game can start (C14.14). */}
              {firstReady ? <Play aria-hidden="true" className="size-4 shrink-0" /> : null}
              <FormattedMessage
                id={firstReady ? 'game.page.start' : 'championship.setup.first.open'}
              />
            </Link>
          )
        }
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
      className="flex flex-col gap-2 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0 @md:flex-row @md:items-center"
      data-testid={`championship-setup-${String(number)}`}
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
                <FormattedMessage id="championship.setup.done" />
              </span>
            </>
          ) : (
            <>
              <span className="sr-only">
                <FormattedMessage id="championship.setup.step" values={{ number }} />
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
        <div className="flex flex-wrap items-center gap-2 pl-11 @md:pl-0">{action}</div>
      )}
    </li>
  )
}

/**
 * Opens who is signed up beside the overview, as the Times page's panel does:
 * picked one by one from the group, each pick saved at once. `undefined`
 * outside the signed-in shell, or for a championship with no group to pick from.
 */
function useOpenSignUp(competition: Competition): (() => void) | undefined {
  const openSide = useOpenSide()
  const { groupId } = competition
  if (openSide === undefined || groupId === undefined) return undefined
  return function open() {
    openSide(`setup-sign-up:${competition.id}`, (close) => (
      <SignUpSide competitionId={competition.id} groupId={groupId} onClose={close} />
    ))
  }
}

/** Reads the championship itself: what the panel opened with is kept while it is open. */
function SignUpSide({
  competitionId,
  groupId,
  onClose,
}: {
  competitionId: CompetitionId
  groupId: GroupId
  onClose: () => void
}) {
  const intl = useIntl()
  const competition = useCompetition(competitionId)
  if (competition === undefined) return null
  const rostered = new Set(competition.teams.flatMap(teamRoster))
  const waiting = competitionPlayers(competition).filter((id) => !rostered.has(id))
  return (
    <SideView
      title={intl.formatMessage({ id: 'board.participants' })}
      kicker={competition.name}
      onClose={onClose}
      testId="championship-setup-sign-up"
      column
    >
      <div className="@container">
        <PlayersField
          groupId={groupId}
          players={waiting}
          taken={rostered}
          hintId="championship.signUp.hint"
          onChange={(next) => {
            const now = new Set(next)
            const before = new Set(waiting)
            void changeCompetitionPlayers({
              competitionId: competition.id,
              add: next.filter((id) => !before.has(id)),
              remove: waiting.filter((id) => !now.has(id)),
            })
          }}
        />
      </div>
    </SideView>
  )
}
