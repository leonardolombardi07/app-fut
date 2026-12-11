import { courtSizesApart, type Venue, type VenueUse } from '@repo/domain'
import { type IntlShape } from 'react-intl'

/**
 * The discreet warning beside a day's players per team when the courts it is
 * played on are of another size (`courtSizesApart`), or `undefined`. Creating
 * a pelada and its settings say it the same way.
 */
export function sizeApartWarning(
  intl: IntlShape,
  playersPerTeam: number | undefined,
  uses: readonly VenueUse[],
  venues: readonly Pick<Venue, 'id' | 'courts'>[],
): string | undefined {
  const apart = courtSizesApart(playersPerTeam, uses, venues)
  if (apart.length === 0) return undefined
  return intl.formatMessage(
    { id: 'rules.size.apart' },
    { count: apart.length, sizes: intl.formatList(apart.map(String), { type: 'disjunction' }) },
  )
}
