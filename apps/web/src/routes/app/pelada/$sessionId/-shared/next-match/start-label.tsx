import { type MessageKey } from '@repo/i18n'
import { FormattedMessage } from 'react-intl'
import { type MatchUp } from '../match-up/use-match-up'

/** Every host disables its start button with `matchUp.startable` and puts this inside it. */
export function StartLabel({
  matchUp,
  start,
}: {
  matchUp: Pick<MatchUp, 'needs'>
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
