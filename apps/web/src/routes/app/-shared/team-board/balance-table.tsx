import { groupValue, fieldGroups, squadOf, type TeamSheet } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { type Squad } from '../use-squad'

/**
 * Each team's average by attribute group, outfield players only: equal
 * averages can still hide one team with all the pace.
 */
export function BalanceTable({ teams, squad }: { teams: readonly TeamSheet[]; squad: Squad }) {
  const format = useFormat()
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
  )
}
