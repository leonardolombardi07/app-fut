import { type Competition, type TeamId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Users } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { type Championship } from '@/lib/competition/use-championship'

/**
 * In place of the start, while a team of the game has nobody (C13.11): which
 * teams are missing people and the way to make them. One empty team leads to
 * its own page; both, to the teams.
 */
export function NotReady({
  championship,
  empty,
  main,
}: {
  championship: Championship
  empty: readonly TeamId[]
  /** The page's main action; a game with no date has "Agendar" as its main one (C14.14). */
  main: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const competition: Competition = championship.competition
  const names = empty.map((id) => teamNameById(teamName, championship.teams, id))
  const title = intl.formatMessage({ id: 'game.page.notReady.title' })
  const [only] = empty
  const one =
    empty.length === 1 && only !== undefined && competition.teams.some((row) => row.id === only)
  const linkClass = cn(
    buttonClass({ fullWidth: true, variant: main ? 'primary' : 'secondary' }),
    '@2xl/game:w-auto @2xl/game:self-start',
  )
  return (
    <Card className="flex flex-col gap-3" data-testid="game-not-ready">
      <div className="flex items-center gap-1">
        <h2 className="font-semibold">{title}</h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'game.page.notReady.help' })} />
      </div>
      <p className="text-sm text-text-muted">
        <FormattedMessage
          id="game.page.notReady"
          values={{
            teams: intl.formatList(names, { type: 'conjunction' }),
            count: empty.length,
          }}
        />
      </p>
      {one ? (
        <Link
          to="/app/campeonatos/$competitionId/times/$teamId"
          params={{ competitionId: competition.id, teamId: only }}
          className={linkClass}
          data-testid="game-not-ready-team"
        >
          <Users aria-hidden="true" className="size-5" />
          <FormattedMessage id="game.page.notReady.action" />
        </Link>
      ) : (
        <Link
          to="/app/campeonatos/$competitionId/times"
          params={{ competitionId: competition.id }}
          className={linkClass}
          data-testid="game-not-ready-teams"
        >
          <Users aria-hidden="true" className="size-5" />
          <FormattedMessage id="game.page.notReady.action" />
        </Link>
      )}
    </Card>
  )
}
