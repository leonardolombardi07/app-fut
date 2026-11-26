import { bondOf, squadOf, withoutAcquaintance, type Bonds, type Lineup } from '@repo/domain'
import { Ban, UserRoundX } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { nameOf, type Squad } from '../use-squad'

/** Who was asked to be apart and is together, and who knows nobody here. */
export function TeamWarnings({
  lineup,
  squad,
  bonds,
  editable,
}: {
  lineup: Lineup
  squad: Squad
  bonds: Bonds
  editable: boolean
}) {
  const intl = useIntl()
  const members = squadOf(lineup)
  const apart = members.flatMap((a, index) =>
    members
      .slice(index + 1)
      .flatMap((b) => (bondOf(bonds, a, b).tie === 'apart' ? [[a, b] as const] : [])),
  )
  /* For who builds the teams: shown to players it would only single someone out. */
  const alone = editable ? withoutAcquaintance(bonds, members) : []
  if (apart.length === 0 && alone.length === 0) return null
  return (
    <div className="flex flex-col gap-1 px-2 pb-2">
      {apart.map(([a, b]) => (
        <p
          key={`${a}:${b}`}
          className="flex items-start gap-1.5 text-xs font-semibold text-danger"
          data-testid="warning-apart"
        >
          <Ban aria-hidden="true" className="size-3.5 shrink-0" />
          <FormattedMessage
            id="board.warning.apart"
            values={{ a: nameOf(squad, a), b: nameOf(squad, b) }}
          />
        </p>
      ))}
      {alone.length === 0 ? null : (
        <p
          className="flex items-start gap-1.5 text-xs font-semibold text-warning"
          data-testid="warning-alone"
        >
          <UserRoundX aria-hidden="true" className="size-3.5 shrink-0" />
          <FormattedMessage
            id="board.warning.alone"
            values={{
              names: intl.formatList(
                alone.map((id) => nameOf(squad, id)),
                { type: 'conjunction' },
              ),
            }}
          />
        </p>
      )}
    </div>
  )
}
