import { type DayTable, type SessionId } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { StandingsTable } from '@/lib/competition/standings-table'
import { TeamLink, type TeamPages } from './team-link'

/** With one match the score already says who won: a table starts at two. */
const fewestGames = 2

/** The day's teams as a league table, like a championship's, each leading to its page where it has one. */
export function DayTableCard({
  table,
  sessionId,
  pages,
}: {
  table: DayTable
  sessionId: SessionId
  pages: TeamPages
}) {
  const intl = useIntl()
  if (table.games < fewestGames) return null
  return (
    <Card className="flex flex-col gap-3" data-testid="day-table">
      {/* How it counts is behind the "?": the table itself is what people came for. */}
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="day.table.title" />
        </h2>
        <FieldHelp
          label={intl.formatMessage({ id: 'day.table.title' })}
          help={intl.formatMessage({ id: 'day.table.hint' }, { games: table.games })}
        />
      </div>
      <StandingsTable
        rows={table.rows}
        teams={table.teams}
        caption={intl.formatMessage({ id: 'day.table.title' })}
        complete
        testId="day-standings"
        teamLink={(teamId, content) => (
          <TeamLink
            sessionId={sessionId}
            teamId={teamId}
            pages={pages}
            className="flex min-h-11 min-w-0 items-center gap-2"
          >
            {content}
          </TeamLink>
        )}
      />
    </Card>
  )
}
