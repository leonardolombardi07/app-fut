import {
  displayName,
  recordRate,
  resultPoints,
  type DayLeaders,
  type DayPlayerRow,
  type DayTable,
  type SessionId,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { usePlayers } from '@/lib/data'
import { StandingsTable } from '@/lib/competition/standings-table'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { PlayerLink } from '../../../-shared/player-peek'
import { TeamLink, type TeamPages } from './team-link'

/** With one match the score already says who won: a table starts at two. */
const fewestGames = 2

type View = 'players' | 'teams'

function pointsOf(row: DayPlayerRow): number {
  return row.won * resultPoints.won + row.drawn * resultPoints.drawn
}

/** More points first; between equal points, the shorter run that made them, then more goals. */
function byPoints(a: DayPlayerRow, b: DayPlayerRow): number {
  return (
    pointsOf(b) - pointsOf(a) ||
    a.games - b.games ||
    b.goals - a.goals ||
    a.playerId.localeCompare(b.playerId)
  )
}

/**
 * The day per person: games, wins, draws, losses and aproveitamento. Who
 * played what comes from the matches' sides, so a reforco's games are theirs.
 */
function PlayersTable({ leaders, caption }: { leaders: DayLeaders; caption: string }) {
  const intl = useIntl()
  const players = usePlayers()
  const rows = useMemo(
    () => leaders.rows.filter((row) => row.games > 0).sort(byPoints),
    [leaders.rows],
  )
  const columns = ['played', 'won', 'drawn', 'lost', 'rate'] as const
  function value(row: DayPlayerRow, column: (typeof columns)[number]): string | number {
    switch (column) {
      case 'played':
        return row.games
      case 'won':
        return row.won
      case 'drawn':
        return row.drawn
      case 'lost':
        return row.games - row.won - row.drawn
      case 'rate':
        return intl.formatNumber(recordRate({ games: row.games, points: pointsOf(row) }) / 100, {
          style: 'percent',
          maximumFractionDigits: 0,
        })
    }
  }
  return (
    /* Focusable, so a keyboard can scroll what a phone cannot show. */
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="scroll-thin overflow-x-auto rounded-2xl border border-border"
    >
      <table className="w-full text-left tabular-nums" data-testid="day-players-table">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-xs text-text-muted uppercase">
          <tr className="border-b border-border">
            <th scope="col" className="w-8 py-2 pl-3 font-semibold">
              <span className="sr-only">
                <FormattedMessage id="competition.table.position" />
              </span>
            </th>
            <th scope="col" className="py-2 font-semibold">
              <FormattedMessage id="dayLine.table.player" />
            </th>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-1.5 py-2 text-right font-semibold last:pr-3 @md:px-2"
              >
                <abbr
                  title={intl.formatMessage({ id: `competition.table.${column}` })}
                  className="no-underline"
                >
                  <FormattedMessage id={`competition.table.${column}Short`} />
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const player = players.get(row.playerId)
            if (!player) return null
            const above = rows[index - 1]
            /* A shared place shows its number once: the rows under it say nothing. */
            const shared =
              above !== undefined && pointsOf(above) === pointsOf(row) && above.games === row.games
            return (
              <tr
                key={row.playerId}
                className="border-b border-border last:border-b-0"
                data-testid={`day-player-${row.playerId}`}
              >
                <td className="py-1.5 pr-2 pl-3 font-display text-xl text-text-muted">
                  {shared ? null : index + 1}
                </td>
                <th scope="row" className="w-full max-w-0 py-1 pr-2 font-semibold">
                  <span className="flex min-h-11 min-w-24 items-center gap-2">
                    <PlayerAvatar player={player} size="sm" zoomable={false} />
                    <PlayerLink
                      playerId={row.playerId}
                      className="truncate underline-offset-4 hover:underline"
                    >
                      {displayName(player)}
                    </PlayerLink>
                  </span>
                </th>
                {columns.map((column) => (
                  <td
                    key={column}
                    className="px-1.5 py-1.5 text-right last:pr-3 last:font-semibold @md:px-2"
                  >
                    {value(row, column)}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The day's teams as a league table, like a championship's, each leading to
 * its page where it has one. When the teams did not keep their people
 * (`table.stable` is false: a redraw, people rotating one by one) a shirt no
 * longer means a team, so the players' table leads and the teams' sits
 * behind "Por time". Derived from the day, never chosen; it needs the
 * leaders and known lineups, else the teams' table stays as it always was.
 */
export function DayTableCard({
  table,
  sessionId,
  pages,
  leaders,
}: {
  table: DayTable
  sessionId: SessionId
  pages: TeamPages
  /** The day per player. Without it the card is only the teams' table. */
  leaders?: DayLeaders | undefined
}) {
  const intl = useIntl()
  const [view, setView] = useState<View>('players')
  if (table.games < fewestGames) return null
  const byPlayer = !table.stable && leaders?.lineupsKnown === true ? leaders : undefined
  const title = intl.formatMessage({ id: 'day.table.title' })
  const teams = (
    <StandingsTable
      rows={table.rows}
      teams={table.teams}
      caption={title}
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
  )
  return (
    <Card className="@container flex flex-col gap-3" data-testid="day-table">
      {/* How it counts is behind the "?": the table itself is what people came for. */}
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="day.table.title" />
        </h2>
        <FieldHelp
          label={title}
          help={intl.formatMessage(
            { id: byPlayer ? 'dayLine.table.hint' : 'day.table.hint' },
            { games: table.games },
          )}
        />
      </div>
      {byPlayer ? (
        <Tabs
          label={intl.formatMessage({ id: 'dayLine.table.by' })}
          value={view}
          onValueChange={setView}
          items={[
            {
              value: 'players',
              label: intl.formatMessage({ id: 'dayLine.table.players' }),
              testId: 'day-table-players',
            },
            {
              value: 'teams',
              label: intl.formatMessage({ id: 'dayLine.table.teams' }),
              testId: 'day-table-teams',
            },
          ]}
        >
          <TabPanel value="players" className="pt-3">
            <PlayersTable leaders={byPlayer} caption={title} />
          </TabPanel>
          <TabPanel value="teams" className="pt-3">
            {teams}
          </TabPanel>
        </Tabs>
      ) : (
        teams
      )}
    </Card>
  )
}
