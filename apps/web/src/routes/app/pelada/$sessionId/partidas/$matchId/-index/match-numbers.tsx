import { effectiveEvents, sideStart, type Match, type MatchEvent, type TeamId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage } from 'react-intl'

const rows: readonly { label: MessageKey; counts: (event: MatchEvent) => boolean }[] = [
  { label: 'match.numbers.goals', counts: (event) => event.type === 'goal' },
  {
    label: 'match.numbers.assists',
    counts: (event) => event.type === 'goal' && event.assistId !== undefined,
  },
  {
    label: 'match.numbers.yellow',
    counts: (event) => event.type === 'card' && event.card === 'yellow',
  },
  { label: 'match.numbers.red', counts: (event) => event.type === 'card' && event.card === 'red' },
  {
    label: 'match.numbers.subs',
    counts: (event) => event.type === 'substitution' && event.change.kind !== 'position',
  },
]

export function MatchNumbers({ match, events }: { match: Match; events: readonly MatchEvent[] }) {
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  const play = effectiveEvents(events)
  if (!home || !away) return null
  function count(teamId: TeamId, counts: (event: MatchEvent) => boolean): number {
    return play.filter((event) => event.teamId === teamId && counts(event)).length
  }
  return (
    <table className="w-full table-fixed text-center" data-testid="match-numbers">
      <thead>
        <tr>
          <th scope="col" className="truncate py-2">
            {home.name}
          </th>
          <td />
          <th scope="col" className="truncate py-2">
            {away.name}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-t border-border">
            <td className="py-2 font-display text-3xl">{count(home.id, row.counts)}</td>
            <th scope="row" className="py-2 text-sm font-normal text-text-muted">
              <FormattedMessage id={row.label} />
            </th>
            <td className="py-2 font-display text-3xl">{count(away.id, row.counts)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
