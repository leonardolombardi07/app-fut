import { Meter } from '@base-ui/react/meter'
import { squadOf, type AttributeGroup, type TeamSheet } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { TeamPaint } from '@/components/ui/team-paint'
import { teamPicture } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { type Squad } from '../use-squad'
import { levelOf, strengthOf } from './board-state'
import { useTeamName } from '@/lib/team-label'

/*
 * How the teams compare, for the board's Sugestoes (C7.2.3): their averages
 * first, as that is what balance is about, then who is better at what. Each
 * team in its shirt, and the better one marked as a match's numbers mark it
 * (ringed in its colour, architecture.md section 18). Reusable by any board:
 * it reads teams and a squad only.
 */

/** The one team ahead, or none on a tie or when nothing is known. */
function leaderOf(values: readonly (number | null)[]): number | undefined {
  const known = values.flatMap((value) => (value === null ? [] : [value]))
  if (known.length < 2) return undefined
  const best = Math.max(...known)
  const at = values.indexOf(best)
  return values.includes(best, at + 1) ? undefined : at
}

/**
 * Every team's average, strongest first, with a bar and how far it is behind
 * the strongest. The bars start a little under the weakest, so a gap of one
 * point is seen; the numbers beside them say the rest.
 */
export function TeamAverages({ teams, squad }: { teams: readonly TeamSheet[]; squad: Squad }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const rows = teams
    .flatMap((team) => {
      const { average } = levelOf(team.lineup, squad)
      return average === null ? [] : [{ team, average }]
    })
    .sort((a, b) => b.average - a.average)
  const top = rows[0]?.average
  const bottom = rows.at(-1)?.average
  if (top === undefined || bottom === undefined) return null
  const spread = top - bottom
  /* Half the bar for the spread, at least two points of it, so equal teams do not look empty. */
  const floor = Math.max(0, bottom - Math.max(2, spread))
  const room = top - floor

  return (
    <ol className="flex flex-col gap-2" data-testid="tips-averages">
      {rows.map(({ team, average }, index) => {
        const behind = top - average
        const first = index === 0 && rows.length > 1 && behind === 0 && rows[1]?.average !== top
        return (
          <li key={team.id} className="flex flex-col gap-1" data-testid={`tips-average-${team.id}`}>
            <span className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <TeamBadge
                  colours={team.colours}
                  picture={teamPicture(team)}
                  name={teamName(team)}
                  size="sm"
                />
                <span className="truncate text-sm font-semibold">{teamName(team)}</span>
              </span>
              <span className="flex items-baseline justify-end gap-2 tabular-nums">
                <span className="text-xs text-text-muted">
                  {first ? (
                    <FormattedMessage id="teams.averages.top" />
                  ) : behind === 0 ? (
                    <FormattedMessage id="teams.averages.even" />
                  ) : (
                    <FormattedMessage
                      id="teams.averages.behind"
                      values={{ gap: format.average(behind) }}
                    />
                  )}
                </span>
                <span className="font-display text-xl leading-none">{format.average(average)}</span>
              </span>
            </span>
            <TeamPaint colours={team.colours}>
              <Meter.Root value={average - floor} max={room === 0 ? 1 : room} aria-hidden="true">
                <Meter.Track className="h-2 overflow-hidden rounded-full bg-border">
                  <Meter.Indicator
                    className={cn(
                      'h-full rounded-full bg-text-muted painted:bg-team',
                      /* A light shirt still needs an edge on a light track. */
                      'painted:ring-1 painted:ring-border painted:ring-inset',
                    )}
                  />
                </Meter.Track>
              </Meter.Root>
            </TeamPaint>
            <span className="sr-only">
              {intl.formatMessage(
                { id: 'teams.averages.spoken' },
                { team: teamName(team), average: format.average(average) },
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Each team's strength by attribute group, outfield players only (equal
 * averages can still hide one team with all the pace), the better one ringed
 * in its shirt, and under it, in words, what each team is better at.
 */
export function BalanceTable({ teams, squad }: { teams: readonly TeamSheet[]; squad: Squad }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const playing = teams.filter((team) => squadOf(team.lineup).length > 0)
  const strengths = playing.map((team) => strengthOf(squadOf(team.lineup), squad))
  const rows = (strengths[0] ?? []).map(({ group }, row) => {
    const values = strengths.map((strength) => strength[row]?.value ?? null)
    return { group, values, leader: leaderOf(values) }
  })
  const leads = playing.map((team, index) => ({
    team,
    groups: rows.flatMap((row): AttributeGroup[] => (row.leader === index ? [row.group] : [])),
  }))

  return (
    <div className="flex flex-col gap-3">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">
          <FormattedMessage id="teams.compare" />
        </caption>
        <thead>
          <tr>
            <th scope="col" className="w-2/5 text-left">
              <span className="sr-only">
                <FormattedMessage id="teams.compare.group" />
              </span>
            </th>
            {playing.map((team) => (
              <th key={team.id} scope="col" className="px-0.5 pb-1">
                <span className="flex min-w-0 flex-col items-center gap-0.5">
                  <TeamBadge
                    colours={team.colours}
                    picture={teamPicture(team)}
                    name={teamName(team)}
                    size="sm"
                  />
                  <span className="w-full truncate text-xs font-normal text-text-muted">
                    {teamName(team)}
                  </span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ group, values, leader }) => (
            <tr key={group} className="border-t border-border">
              <th scope="row" className="truncate py-1.5 text-left font-normal">
                <FormattedMessage id={`attribute.group.${group}`} />
              </th>
              {playing.map((team, index) => {
                const ahead = leader === index
                return (
                  <td key={team.id} className="py-1 text-center tabular-nums">
                    <TeamPaint colours={ahead ? team.colours : undefined}>
                      <span
                        className={cn(
                          'inline-flex min-w-8 justify-center rounded-full px-1.5 py-0.5',
                          ahead
                            ? 'font-bold ring-2 ring-text outline-1 outline-offset-2 outline-border painted:ring-team'
                            : 'text-text-muted',
                        )}
                      >
                        {format.score(values[index] ?? null)}
                        {ahead ? (
                          <span className="sr-only">
                            {space}
                            <FormattedMessage id="team.compare.leads" />
                          </span>
                        ) : null}
                      </span>
                    </TeamPaint>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="flex flex-col gap-1.5" data-testid="tips-leads">
        {leads.map(({ team, groups }) => (
          <li key={team.id} className="flex items-start gap-2 text-sm">
            <TeamBadge
              colours={team.colours}
              picture={teamPicture(team)}
              name={teamName(team)}
              size="sm"
            />
            <span className="min-w-0 pt-0.5">
              {groups.length === 0 ? (
                <FormattedMessage id="teams.leads.none" values={{ team: teamName(team) }} />
              ) : (
                <FormattedMessage
                  id="teams.leads"
                  values={{
                    team: teamName(team),
                    groups: intl.formatList(
                      groups.map((group) =>
                        intl.formatMessage({ id: `attribute.group.${group}` }).toLowerCase(),
                      ),
                      { type: 'conjunction' },
                    ),
                  }}
                />
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
