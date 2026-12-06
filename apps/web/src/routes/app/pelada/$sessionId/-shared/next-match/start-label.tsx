import { type MessageKey } from '@repo/i18n'
import { FormattedMessage } from 'react-intl'
import { type MatchUp } from '../match-up/use-match-up'

/**
 * What the button that starts the next match says: its own words when nothing
 * holds the start, else the one thing the organizer still has to answer (a
 * draw nobody decided, people who must leave). Every host disables the button
 * with `matchUp.startable` and puts this inside it.
 */
export function StartLabel({
  matchUp,
  start,
}: {
  matchUp: Pick<MatchUp, 'needs'>
  /** The host's own label, e.g. "Começar jogo". */
  start: MessageKey
}) {
  const { needs } = matchUp
  if (needs.some((need) => need.kind === 'stays')) {
    return <FormattedMessage id="nextMatch.start.stays" />
  }
  const owed = needs.reduce((sum, need) => sum + (need.kind === 'leaves' ? need.count : 0), 0)
  if (owed > 0) return <FormattedMessage id="nextMatch.start.leaves" values={{ count: owed }} />
  return <FormattedMessage id={start} />
}
