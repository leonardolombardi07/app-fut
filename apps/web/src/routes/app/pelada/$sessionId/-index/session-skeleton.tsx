import { type Session } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { useFormat } from '@/lib/format'
import { GroupMark, type GroupLook } from '../../../-shared/group-mark'
import { HubSkeleton } from '../../../-shared/screen-skeleton'

/** A pelada's page while its reads arrive: the hub's frame, already titled. */
export function SessionSkeleton({
  session,
  group,
}: {
  session: Session
  group: GroupLook | undefined
}) {
  const format = useFormat()
  return (
    <HubSkeleton
      mark={group && <GroupMark group={group} zoomable={false} className="@max-lg/hub:hidden" />}
      title={
        session.name ?? (
          <FormattedMessage
            id="hub.title"
            values={{
              date: format.date(session.startsAt),
              time: format.time(session.startsAt),
            }}
          />
        )
      }
    />
  )
}
