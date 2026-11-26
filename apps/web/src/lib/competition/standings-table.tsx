import { type TableRow, type TeamId, type TeamSheet } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { KitBadge } from '@/components/ui/kit-badge'
import { cn } from '@/lib/cn'
import { sharedPlace, space } from '@/lib/punctuation'

/** Where places of a table lead: a later stage, named. Shown as a rule and in words, never colour alone. */
export type Zone = { from: number; to: number; label: string; tone: 'first' | 'second' | 'down' }

const zoneRule = {
  first: 'border-l-positive',
  second: 'border-l-warning',
  down: 'border-l-danger',
} as const

const columns = ['points', 'played', 'won', 'drawn', 'lost', 'goalDifference', 'goalsFor'] as const
type Column = (typeof columns)[number]

/* What a fitted table keeps on a phone: what ranks a team, and how many games it took. */
const phoneColumns: ReadonlySet<Column> = new Set(['points', 'played', 'won', 'goalDifference'])

/**
 * A table of a league or a group. Teams nothing separates share their place
 * and say so; withdrawn teams stay, struck through, at the bottom. It scrolls
 * inside its own box on a phone, unless `fit` asks it to drop columns instead.
 */
export function StandingsTable({
  rows,
  teams,
  zones = [],
  caption,
  complete = false,
  fit = false,
  testId = 'standings',
}: {
  rows: readonly TableRow[]
  /** Only how a team looks is read, so a pelada's match sides fit as well as a championship's teams. */
  teams: ReadonlyMap<TeamId, Pick<TeamSheet, 'name' | 'kit' | 'colours'>>
  zones?: readonly Zone[]
  caption: string
  /** Every game is in: only then is a tie a tie, and not just a moment of the season. */
  complete?: boolean
  /**
   * On a phone, show only the columns that rank instead of scrolling: for a
   * short table read at a glance, where the full one hides the points' context.
   */
  fit?: boolean
  testId?: string
}) {
  const intl = useIntl()
  function columnClass(column: Column): string {
    return cn(
      fit ? 'px-1.5 sm:px-2' : 'px-2',
      fit && !phoneColumns.has(column) && 'hidden sm:table-cell',
    )
  }
  function zoneOf(place: number): Zone | undefined {
    return zones.find((zone) => place >= zone.from && place <= zone.to)
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* Focusable, so a keyboard can scroll the columns a phone cannot show. */}
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className="scroll-thin overflow-x-auto rounded-2xl border border-border"
      >
        <table
          className={cn('w-full text-left tabular-nums', !fit && 'min-w-120')}
          data-testid={testId}
        >
          <caption className="sr-only">{caption}</caption>
          <thead className="text-xs text-text-muted uppercase">
            <tr className="border-b border-border">
              <th scope="col" className="w-10 py-2 pl-3 font-semibold">
                <span className="sr-only">
                  <FormattedMessage id="competition.table.position" />
                </span>
              </th>
              <th scope="col" className="sticky left-0 bg-surface py-2 font-semibold">
                <FormattedMessage id="competition.table.team" />
              </th>
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className={cn(columnClass(column), 'py-2 text-right font-semibold')}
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
              const team = teams.get(row.teamId)
              if (!team) return null
              const place = index + 1
              const zone = row.withdrawn ? undefined : zoneOf(place)
              return (
                <tr
                  key={row.teamId}
                  data-testid={`standing-${row.teamId}`}
                  className={cn(
                    'border-b border-border border-l-4 last:border-b-0',
                    zone ? zoneRule[zone.tone] : 'border-l-transparent',
                    row.withdrawn && 'text-text-muted',
                  )}
                >
                  <td className="py-2.5 pl-3 font-display text-xl text-text-muted">
                    {row.withdrawn ? null : row.rank}
                    {row.tied && complete ? (
                      <span className="ml-0.5 text-sm" aria-hidden="true">
                        {sharedPlace}
                      </span>
                    ) : null}
                  </td>
                  <th scope="row" className="sticky left-0 bg-surface py-2.5 pr-3 font-semibold">
                    <span className="flex min-w-0 items-center gap-2">
                      <KitBadge kit={team.kit} colours={team.colours} name={team.name} size="sm" />
                      <span className={cn('truncate', row.withdrawn && 'line-through')}>
                        {team.name}
                      </span>
                      {row.withdrawn ? (
                        <Badge tone="neutral">
                          <FormattedMessage id="competition.withdrawn" />
                        </Badge>
                      ) : null}
                      {row.tied && complete && !row.withdrawn ? (
                        <span className="sr-only">
                          {space}
                          <FormattedMessage id="competition.table.tied" />
                        </span>
                      ) : null}
                      {zone ? (
                        <span className="sr-only">
                          {space}
                          <FormattedMessage
                            id="competition.table.zone"
                            values={{ stage: zone.label }}
                          />
                        </span>
                      ) : null}
                    </span>
                  </th>
                  <td
                    className={cn(columnClass('points'), 'py-2.5 text-right font-display text-2xl')}
                  >
                    {row.points}
                    {row.adjustment === 0 ? null : (
                      <span className="ml-1 align-top text-xs font-normal text-danger">
                        <FormattedMessage
                          id="competition.table.adjustment"
                          values={{ points: row.adjustment }}
                        />
                      </span>
                    )}
                  </td>
                  <td className={cn(columnClass('played'), 'py-2.5 text-right')}>{row.played}</td>
                  <td className={cn(columnClass('won'), 'py-2.5 text-right')}>{row.won}</td>
                  <td className={cn(columnClass('drawn'), 'py-2.5 text-right')}>{row.drawn}</td>
                  <td className={cn(columnClass('lost'), 'py-2.5 text-right')}>{row.lost}</td>
                  <td className={cn(columnClass('goalDifference'), 'py-2.5 text-right')}>
                    {row.goalDifference}
                  </td>
                  <td className={cn(columnClass('goalsFor'), 'py-2.5 text-right')}>
                    {row.goalsFor}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {zones.length === 0 && !(complete && rows.some((row) => row.tied)) ? null : (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
          {zones.map((zone) => (
            <li key={zone.label} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn('h-3 border-l-4', zoneRule[zone.tone])} />
              <FormattedMessage
                id="competition.table.zoneLegend"
                values={{ from: zone.from, to: zone.to, stage: zone.label }}
              />
            </li>
          ))}
          {complete && rows.some((row) => row.tied && !row.withdrawn) ? (
            <li>
              <FormattedMessage id="competition.table.tiedLegend" />
            </li>
          ) : null}
        </ul>
      )}
    </div>
  )
}
