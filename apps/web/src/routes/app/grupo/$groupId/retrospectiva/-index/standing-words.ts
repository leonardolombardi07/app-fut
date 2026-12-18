import { useIntl } from 'react-intl'
import { toldByPlace, type Standing, type StandingId } from './places'

/** How a place reads: alone at the top, shared, by its number, or by how many it is ahead of. */
function toldOf(standing: Standing): 'first' | 'sharedFirst' | 'shared' | 'place' | 'ahead' {
  if (!toldByPlace(standing)) return 'ahead'
  if (standing.place === 1) return standing.sharing > 1 ? 'sharedFirst' : 'first'
  return standing.sharing > 1 ? 'shared' : 'place'
}

/**
 * A figure's place in words: the long line beside the figure, and the short
 * note a tile or a fact has room for (only a place, never "ahead of").
 */
export function useStandingWords(): {
  long: (id: StandingId, standing: Standing | undefined) => string | undefined
  short: (standing: Standing | undefined) => string
} {
  const intl = useIntl()
  return {
    long(id, standing) {
      if (standing === undefined) return undefined
      return intl.formatMessage(
        { id: 'retrospective.standing' },
        {
          told: toldOf(standing),
          place: standing.place,
          ahead: standing.ahead,
          metric: intl.formatMessage({ id: `retrospective.standing.metric.${id}` }),
        },
      )
    },
    short(standing) {
      if (standing === undefined || !toldByPlace(standing)) return ''
      return intl.formatMessage(
        { id: 'retrospective.standing.short' },
        { shared: standing.sharing > 1 ? 'yes' : 'no', place: standing.place },
      )
    },
  }
}
