import { Link, createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useGroup } from '@/lib/data'
import { Screen } from '../../../-shared/screen'

export const Route = createFileRoute('/app/grupo/$groupId/admin/')({
  component: AdminScreen,
})

/** Placeholder for the group's admin area; until it exists it points to the group settings. */
function AdminScreen() {
  const intl = useIntl()
  const { groupId } = Route.useParams()
  const group = useGroup(groupId)
  return (
    <Screen group={group} title={intl.formatMessage({ id: 'admin.title' })}>
      <EmptyState
        title={intl.formatMessage({ id: 'admin.soon' })}
        description={intl.formatMessage({ id: 'admin.soon.hint' })}
        action={
          <Link
            to="/app/grupo/$groupId/ajustes"
            params={{ groupId }}
            data-testid="admin-settings"
            className={buttonClass()}
          >
            {intl.formatMessage({ id: 'admin.settings' })}
          </Link>
        }
      />
    </Screen>
  )
}
