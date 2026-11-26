import { groupValue, fieldGroups, squadOf, type TeamSheet } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage } from 'react-intl'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { type Squad } from '../use-squad'
import { spreadOf } from './board-state'

function qualityOf(spread: number): { tone: BadgeTone; label: MessageKey } {
  if (spread <= 1.5) return { tone: 'positive', label: 'teams.balance.good' }
  if (spread <= 3.5) return { tone: 'warning', label: 'teams.balance.fair' }
  return { tone: 'danger', label: 'teams.balance.poor' }
}

/**
 * How balanced the teams are, live. One control, which opens into the groups:
 * equal averages can still hide one team with all the pace.
 */
export function BalanceSummary({ teams, squad }: { teams: readonly TeamSheet[]; squad: Squad }) {
  const format = useFormat()
  const spread = spreadOf(teams, squad)
  if (spread === null) return null
  const quality = qualityOf(spread)

  const playing = teams.filter((team) => squadOf(team.lineup).length > 0)
  const rows = fieldGroups.map((group) => {
    const values = playing.map((team) => {
      const scores = squadOf(team.lineup).flatMap((id) => {
        const person = squad.byId.get(id)
        if (!person || person.position === 'goalkeeper') return []
        return groupValue(person.attributes, group) ?? []
      })
      return scores.length === 0
        ? null
        : Math.round(scores.reduce<number>((sum, score) => sum + score, 0) / scores.length)
    })
    return { group, values, best: Math.max(...values.map((value) => value ?? 0)) }
  })

  return (
    <Popover
      title={<FormattedMessage id="teams.compare" />}
      trigger={
        <button
          type="button"
          data-testid="teams-balance"
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold hover:bg-surface-muted"
        >
          <span role="status">
            <FormattedMessage id="teams.balance" values={{ spread: format.average(spread) }} />
          </span>
          <Badge tone={quality.tone}>
            <FormattedMessage id={quality.label} />
          </Badge>
        </button>
      }
    >
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr>
            <th scope="col" className="text-left">
              <span className="sr-only">
                <FormattedMessage id="teams.compare.group" />
              </span>
            </th>
            {playing.map((team) => (
              <th key={team.id} scope="col" className="truncate px-1 text-xs">
                {team.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ group, values, best }) => (
            <tr key={group} className="border-t border-border">
              <th scope="row" className="truncate py-1 text-left font-normal">
                <FormattedMessage id={`attribute.group.${group}`} />
              </th>
              {playing.map((team, index) => {
                const value = values[index] ?? null
                return (
                  <td
                    key={team.id}
                    className={cn(
                      'text-center',
                      value === best ? 'font-semibold' : 'text-text-muted',
                    )}
                  >
                    {format.score(value)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Popover>
  )
}
