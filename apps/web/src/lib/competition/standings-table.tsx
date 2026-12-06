import { type FormGame, type TableRow, type TeamId, type TeamSheet } from '@repo/domain'
import { Check, Columns3, Minus, RotateCcw, X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { IconButton } from '@/components/ui/icon-button'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { Menu, MenuCheckboxItem, MenuGroup, MenuItem } from '@/components/ui/menu'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { colon, sharedPlace, space, unknownValue } from '@/lib/punctuation'
import {
  standingsColumns,
  useColumnSettings,
  type ColumnSettings,
  type StandingsColumn,
} from './standings-columns'
import { type TeamNamer, useTeamName } from '@/lib/team-label'

/** Where places of a table lead: a later stage, named. Shown as a rule and in words, never colour alone. */
export type Zone = { from: number; to: number; label: string; tone: 'first' | 'second' | 'down' }

const zoneRule = {
  first: 'border-l-positive',
  second: 'border-l-warning',
  down: 'border-l-danger',
} as const

/** The columns of numbers, between the team and its form. */
type NumberColumn = Exclude<StandingsColumn, 'form'>
const numberColumns = standingsColumns.filter((column): column is NumberColumn => column !== 'form')

const formTone = {
  win: 'bg-positive',
  draw: 'bg-text-muted',
  loss: 'bg-danger',
} as const

const formIcon = { win: Check, draw: Minus, loss: X } as const

/**
 * How a team in the table looks: a championship's team, or a pelada's match
 * side, which remembers the place it had when it had no name.
 */
type Shown = Pick<TeamSheet, 'name' | 'colours' | 'avatar'> & { ordinal?: number | undefined }

function nameIn(teamName: TeamNamer, teams: ReadonlyMap<TeamId, Shown>, teamId: TeamId): string {
  const team = teams.get(teamId)
  return team === undefined ? '' : teamName({ ...team, id: teamId })
}

/** The last games of a team, oldest first, the newest ringed. Icon and words, never colour alone. */
function Form({ form, teams }: { form: readonly FormGame[]; teams: ReadonlyMap<TeamId, Shown> }) {
  const intl = useIntl()
  const teamName = useTeamName()
  if (form.length === 0) {
    return (
      <span className="text-xs text-text-muted">
        <FormattedMessage id="competition.table.form.none" />
      </span>
    )
  }
  return (
    <ol className="flex items-center justify-end gap-0.5 @md:gap-1">
      {form.map((game, index) => {
        const Icon = formIcon[game.outcome]
        const latest = index === form.length - 1
        const label = intl.formatMessage(
          { id: 'competition.table.form.game' },
          {
            outcome: game.outcome,
            goalsFor: game.goalsFor,
            goalsAgainst: game.goalsAgainst,
            opponent: nameIn(teamName, teams, game.opponentId),
            shootout: game.shootout ?? 'none',
          },
        )
        return (
          /* A narrow box keeps the last three, so the team's name still reads. */
          <li
            key={game.matchId}
            className={cn('flex', index < form.length - 3 && 'hidden @sm:flex')}
          >
            <Tooltip label={label}>
              <span
                className={cn(
                  'flex items-center justify-center rounded-full text-surface',
                  formTone[game.outcome],
                  latest ? 'size-5 ring-2 ring-text ring-offset-1 ring-offset-surface' : 'size-4',
                )}
              >
                <Icon aria-hidden="true" className="size-3" strokeWidth={3} />
                <span className="sr-only">
                  {latest ? (
                    <>
                      <FormattedMessage id="competition.table.form.latest" />
                      {colon}
                    </>
                  ) : null}
                  {label}
                </span>
              </span>
            </Tooltip>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * A table of a league or a group, read like any Brazilian league table. Teams
 * nothing separates share their place and say so; withdrawn teams stay, struck
 * through, at the bottom. Which columns show follows the table's own width
 * until someone picks them from its heading; columns picked beyond what fits
 * scroll inside the table's box.
 */
export function StandingsTable({
  rows,
  teams,
  zones = [],
  caption,
  complete = false,
  testId = 'standings',
  teamLink,
  shootouts = false,
}: {
  rows: readonly TableRow[]
  /** Only how a team looks is read, so a pelada's match sides fit as well as a championship's teams. */
  teams: ReadonlyMap<TeamId, Shown>
  zones?: readonly Zone[]
  caption: string
  /** Every game is in: only then is a tie a tie, and not just a moment of the season. */
  complete?: boolean
  testId?: string
  /** Wraps a team's badge and name, to lead to its page where it has one. */
  teamLink?: (teamId: TeamId, content: ReactNode) => ReactNode
  /** The stage gives points for a shoot-out after a draw: "VP" is offered. */
  shootouts?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const box = useRef<HTMLDivElement>(null)
  const settings = useColumnSettings(box)
  /* Cards are offered only where someone saw one: a pelada's table has none to count. */
  const offered = standingsColumns.filter(
    (column) =>
      ((column !== 'yellows' && column !== 'reds') ||
        rows.some((row) => row.yellows + row.reds > 0)) &&
      (column !== 'shootoutWon' || shootouts || rows.some((row) => row.shootoutWon > 0)),
  )
  const shown = numberColumns.filter((column) => offered.includes(column))
  function columnClass(column: StandingsColumn): string {
    return cn('px-1.5 @md:px-2', settings.className(column))
  }
  function cell(row: TableRow, column: NumberColumn): ReactNode {
    switch (column) {
      case 'points':
        return (
          <>
            {row.points}
            {row.adjustment === 0 ? null : (
              <span className="ml-1 align-top text-xs font-normal text-danger">
                <FormattedMessage
                  id="competition.table.adjustment"
                  values={{ points: row.adjustment }}
                />
              </span>
            )}
          </>
        )
      case 'rate':
        return row.rate === null
          ? unknownValue
          : intl.formatNumber(row.rate, { style: 'percent', maximumFractionDigits: 0 })
      case 'played':
      case 'won':
      case 'drawn':
      case 'shootoutWon':
      case 'lost':
      case 'goalsFor':
      case 'goalsAgainst':
      case 'goalDifference':
      case 'yellows':
      case 'reds':
        return row[column]
    }
  }
  function wrap(teamId: TeamId, content: ReactNode): ReactNode {
    return teamLink ? (
      teamLink(teamId, content)
    ) : (
      <span className="flex min-h-11 min-w-0 items-center gap-2">{content}</span>
    )
  }
  function zoneOf(place: number): Zone | undefined {
    return zones.find((zone) => place >= zone.from && place <= zone.to)
  }
  return (
    <div ref={box} className="@container flex min-w-0 flex-col gap-2">
      {/* Focusable, so a keyboard can scroll the columns a phone cannot show. */}
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className="scroll-thin overflow-x-auto rounded-2xl border border-border"
      >
        <table className="w-full text-left tabular-nums" data-testid={testId}>
          <caption className="sr-only">{caption}</caption>
          <thead className="text-xs text-text-muted uppercase">
            <tr className="border-b border-border">
              <th scope="col" className="w-8 py-2 pl-3 font-semibold">
                <span className="sr-only">
                  <FormattedMessage id="competition.table.position" />
                </span>
              </th>
              <th scope="col" className="sticky left-0 bg-surface py-0.5 font-semibold">
                {/* The table's settings ride on the one column that stretches, so they cost no width. */}
                <span className="flex items-center justify-between gap-1">
                  <FormattedMessage id="competition.table.team" />
                  <ColumnsMenu settings={settings} offered={offered} />
                </span>
              </th>
              {shown.map((column) => (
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
              <th
                scope="col"
                className={cn('py-2 pr-3 pl-2 text-right font-semibold', columnClass('form'))}
              >
                <abbr
                  title={intl.formatMessage({ id: 'competition.table.form' })}
                  className="whitespace-nowrap no-underline"
                >
                  <span className="@sm:hidden">
                    <FormattedMessage id="competition.table.formShort" values={{ count: 3 }} />
                  </span>
                  <span className="hidden @sm:inline">
                    <FormattedMessage id="competition.table.formShort" values={{ count: 5 }} />
                  </span>
                </abbr>
              </th>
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
                  <td className="py-2.5 pr-2 pl-3 font-display text-xl whitespace-nowrap text-text-muted">
                    {row.withdrawn ? null : row.rank}
                    {row.tied && complete ? (
                      <span className="ml-0.5 text-sm" aria-hidden="true">
                        {sharedPlace}
                      </span>
                    ) : null}
                  </td>
                  <th
                    scope="row"
                    className="sticky left-0 w-full max-w-0 bg-surface py-1 pr-3 font-semibold"
                  >
                    {/* The name keeps some room: columns picked past the width scroll instead. */}
                    <span className="flex min-w-24 items-center gap-2">
                      {wrap(
                        row.teamId,
                        <>
                          <TeamBadge
                            colours={team.colours}
                            picture={teamPicture(team)}
                            name={teamName({ ...team, id: row.teamId })}
                            size="sm"
                          />
                          <span className={cn('truncate', row.withdrawn && 'line-through')}>
                            {teamName({ ...team, id: row.teamId })}
                          </span>
                        </>,
                      )}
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
                  {shown.map((column) => (
                    <td
                      key={column}
                      className={cn(
                        columnClass(column),
                        'py-2.5 text-right',
                        column === 'points' && 'font-display text-2xl',
                      )}
                    >
                      {cell(row, column)}
                    </td>
                  ))}
                  <td className={cn('py-2.5 pr-3 pl-2', columnClass('form'))}>
                    <Form form={row.form} teams={teams} />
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

/**
 * The table's columns, at the end of the team's heading: out of the way of
 * the numbers and costing no width. Each column turns on or off and the menu
 * stays open; going back to the defaults appears once something was chosen.
 */
function ColumnsMenu({
  settings,
  offered,
}: {
  settings: ColumnSettings
  offered: readonly StandingsColumn[]
}) {
  const intl = useIntl()
  return (
    <Menu
      align="end"
      trigger={
        <IconButton
          label={intl.formatMessage({ id: 'competition.table.columns' })}
          data-testid="standings-columns"
          className="normal-case"
        >
          <Columns3 aria-hidden="true" className="size-4 text-text-muted" />
        </IconButton>
      }
    >
      <MenuGroup heading={intl.formatMessage({ id: 'competition.table.columns.show' })}>
        {offered.map((column) => (
          <MenuCheckboxItem
            key={column}
            checked={settings.shows(column)}
            onCheckedChange={(checked) => {
              settings.choose(column, checked)
            }}
            testId={`standings-column-${column}`}
          >
            <FormattedMessage id={`competition.table.${column}`} />
          </MenuCheckboxItem>
        ))}
      </MenuGroup>
      {settings.customized ? (
        <MenuItem
          icon={<RotateCcw aria-hidden="true" className="size-4" />}
          onSelect={settings.reset}
          testId="standings-columns-reset"
        >
          <FormattedMessage id="competition.table.columns.reset" />
        </MenuItem>
      ) : null}
    </Menu>
  )
}
