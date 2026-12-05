import { squadOf, type TeamSheet } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { useTeamName } from '@/lib/team-label'

/**
 * The teams for someone from outside the group who plays this session: who is
 * in which team, and nothing of the group's ratings, attributes or history.
 */
export function TeamLists({ teams, squad }: { teams: readonly TeamSheet[]; squad: Squad }) {
  const teamName = useTeamName()
  const intl = useIntl()
  if (teams.length === 0) return <EmptyState title={intl.formatMessage({ id: 'teams.none' })} />
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4" data-testid="team-lists">
      {teams.map((team) => (
        <section key={team.id} className="min-w-0 rounded-2xl border border-border p-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <TeamBadge
              colours={team.colours}
              picture={teamPicture(team)}
              name={teamName(team)}
              size="sm"
            />
            <span className="truncate">{teamName(team)}</span>
          </h3>
          <ul className="mt-2 text-sm">
            {squadOf(team.lineup).map((id) => (
              <li key={id} className="truncate">
                {nameOf(squad, id)}
              </li>
            ))}
          </ul>
          <p className="sr-only">
            <FormattedMessage
              id="board.team.count"
              values={{ count: squadOf(team.lineup).length }}
            />
          </p>
        </section>
      ))}
    </div>
  )
}
