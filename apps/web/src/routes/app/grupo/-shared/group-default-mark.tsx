import { FormattedMessage } from 'react-intl'
import { Badge } from '@/components/ui/badge'

/**
 * Beside the title of a group setting that is only where each pelada starts
 * (its days, its rotation): a pelada may change it for itself. The why is in
 * the section's "?". Never on what is the group's alone (organizers, fees,
 * look, access).
 */
export function GroupDefaultMark() {
  return (
    <Badge tone="neutral">
      <FormattedMessage id="group.default" />
    </Badge>
  )
}
