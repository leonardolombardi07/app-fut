import { bondOf, knowEachOther, type Bonds, type PlayerId } from '@repo/domain'
import { FormattedMessage } from 'react-intl'

/** What the two have between them. */
export function BetweenThem({ bonds, a, b }: { bonds: Bonds; a: PlayerId; b: PlayerId }) {
  const bond = bondOf(bonds, a, b)
  return (
    <div className="rounded-2xl bg-surface-muted p-3 text-sm" data-testid="compare-bond">
      <p className="font-semibold">
        <FormattedMessage id={knowEachOther(bond) ? 'compare.know' : 'compare.dontKnow'} />
      </p>
      <p className="text-text-muted">
        <FormattedMessage id="compare.together" values={{ count: bond.teammateMatches }} />
      </p>
      <p className="text-text-muted">
        <FormattedMessage id="compare.days" values={{ count: bond.sessionsTogether }} />
      </p>
    </div>
  )
}
