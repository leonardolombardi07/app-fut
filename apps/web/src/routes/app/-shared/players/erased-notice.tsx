import { type GroupId } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { useErasedRecently } from '@/lib/data'

/**
 * Told to the organizers for 30 days after an account linked to one of the
 * group's Players was erased (C27.14, answer (f)): why a Player became a
 * guest's. It never says which, nor who.
 */
export function ErasedNotice({ groupId }: { groupId: GroupId }) {
  if (!useErasedRecently(groupId)) return null
  return (
    <p
      role="status"
      className="rounded-xl bg-surface-muted px-3 py-2 text-sm"
      data-testid="roster-erased-notice"
    >
      <FormattedMessage id="link.erased.notice" />
    </p>
  )
}
