import { type SessionId } from '@repo/domain'
import { ListChecks } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useOpenParticipants } from './participants-side'

/**
 * A pelada with nobody confirmed: instead of a dead end, the way to the list
 * of participants, where the group's people are put in with one tap each.
 */
export function NobodyYet({ sessionId }: { sessionId: SessionId }) {
  const intl = useIntl()
  const open = useOpenParticipants(sessionId)
  return (
    <EmptyState
      title={intl.formatMessage({ id: 'presence.empty' })}
      {...(open === undefined
        ? {}
        : {
            action: (
              <Button aria-haspopup="dialog" data-testid="nobody-yet-open" onClick={open}>
                <ListChecks aria-hidden="true" className="size-4 shrink-0" />
                <FormattedMessage id="presence.empty.open" />
              </Button>
            ),
          })}
    />
  )
}
