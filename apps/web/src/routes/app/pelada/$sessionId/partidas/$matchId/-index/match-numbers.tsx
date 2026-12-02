import {
  cardColours,
  effectiveEvents,
  isAboutTheGame,
  isScoring,
  momentKinds,
  scoringTeamOf,
  sideStart,
  type Match,
  type MatchEvent,
  type PlayEvent,
  type TeamId,
} from '@repo/domain'
import { useIntl } from 'react-intl'
import { LookIcon, type Look } from '../../-shared/event-look'

type Row = {
  key: string
  label: string
  look?: Look
  /** Which team a line counts for in this row, if it counts at all. */
  countsFor: (event: PlayEvent) => TeamId | undefined
  /** Shown even at nil-nil: the numbers everyone expects. */
  always: boolean
}

export function MatchNumbers({ match, events }: { match: Match; events: readonly MatchEvent[] }) {
  const intl = useIntl()
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  const play = effectiveEvents(events)
  if (!home || !away) return null

  const rows: Row[] = [
    {
      key: 'goals',
      label: intl.formatMessage({ id: 'match.numbers.goals' }),
      look: { type: 'goal', penalty: false },
      countsFor: (event) => (isScoring(event) ? scoringTeamOf(match, event) : undefined),
      always: true,
    },
    {
      key: 'assists',
      label: intl.formatMessage({ id: 'match.numbers.assists' }),
      countsFor: (event) =>
        event.type === 'goal' && event.assistId !== undefined ? event.teamId : undefined,
      always: true,
    },
    {
      key: 'ownGoals',
      label: intl.formatMessage({ id: 'match.numbers.ownGoals' }),
      look: { type: 'ownGoal' },
      /* Counted against the side whose player put it in. */
      countsFor: (event) => (event.type === 'ownGoal' ? event.teamId : undefined),
      always: false,
    },
    ...cardColours.map((card) => ({
      key: `card-${card}`,
      label: intl.formatMessage({ id: 'match.numbers.cards' }, { card }),
      look: { type: 'card', card } as const,
      countsFor: (event: PlayEvent) =>
        event.type === 'card' && event.card === card ? event.teamId : undefined,
      always: card === 'yellow' || card === 'red',
    })),
    {
      key: 'subs',
      label: intl.formatMessage({ id: 'match.numbers.subs' }),
      look: { type: 'substitution', way: 'both' },
      countsFor: (event) =>
        event.type === 'substitution' && event.change.kind !== 'position'
          ? event.teamId
          : undefined,
      always: true,
    },
    ...momentKinds
      .filter((kind) => !isAboutTheGame(kind))
      .map((kind) => ({
        key: `moment-${kind}`,
        label: intl.formatMessage({ id: 'match.numbers.moments' }, { kind }),
        look: { type: 'moment', kind } as const,
        countsFor: (event: PlayEvent) =>
          event.type === 'moment' && event.kind === kind ? event.teamId : undefined,
        always: false,
      })),
  ]

  function count(teamId: TeamId, row: Row): number {
    return play.filter((event) => row.countsFor(event) === teamId).length
  }
  const shown = rows.filter((row) => row.always || count(home.id, row) + count(away.id, row) > 0)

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
        {shown.map((row) => (
          <tr key={row.key} className="border-t border-border">
            <td className="py-2 font-display text-3xl">{count(home.id, row)}</td>
            <th scope="row" className="py-2 text-sm font-normal text-text-muted">
              <span className="inline-flex items-center justify-center gap-1.5">
                {row.look === undefined ? null : <LookIcon look={row.look} size="sm" />}
                <span>{row.label}</span>
              </span>
            </th>
            <td className="py-2 font-display text-3xl">{count(away.id, row)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
