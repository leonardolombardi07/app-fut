import { useIntl } from 'react-intl'
import { ItemClock } from '../../-shared/item-clock'
import { type CallLabels } from './world'
import { callWhere } from './words'

/** A call's when and where, on its group's clock (C25.16). */
export function CallWhere({ labels }: { labels: CallLabels }) {
  const intl = useIntl()
  return (
    <ItemClock timeZone={labels.timeZone}>
      {({ format, note }) => callWhere(intl, format, labels, note)}
    </ItemClock>
  )
}
