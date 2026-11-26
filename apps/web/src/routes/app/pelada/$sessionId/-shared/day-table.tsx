import { type DayTable } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { StandingsTable } from '@/lib/competition/standings-table'

/** With one match the score already says who won: a table starts at two. */
const fewestGames = 2

/** The day's teams as a league table, like a championship's. */
export function DayTableCard({ table }: { table: DayTable }) {
  const intl = useIntl()
  if (table.games < fewestGames) return null
  return (
    <Card className="flex flex-col gap-3" data-testid="day-table">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="day.table.title" />
        </h2>
        <p className="text-xs text-text-muted">
          <FormattedMessage id="day.table.hint" values={{ games: table.games }} />
        </p>
      </div>
      <StandingsTable
        rows={table.rows}
        teams={table.teams}
        caption={intl.formatMessage({ id: 'day.table.title' })}
        complete
        fit
        testId="day-standings"
      />
    </Card>
  )
}
