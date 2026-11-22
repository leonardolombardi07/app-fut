import { Link, createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useHomeGroupId, useViewer } from '@/lib/data'
import { GroupHome } from './-index/group-home'
import { Screen } from './-shared/screen'

export const Route = createFileRoute('/app/')({
  component: Home,
})

function Home() {
  const intl = useIntl()
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)

  if (groupId === undefined) {
    return (
      <Screen title={intl.formatMessage({ id: 'nav.home' })}>
        <EmptyState
          title={intl.formatMessage({ id: 'home.noGroup.title' })}
          description={intl.formatMessage({ id: 'home.noGroup.description' })}
          action={
            <Link to="/app/grupo/novo" className={buttonClass()}>
              <FormattedMessage id="home.noGroup.action" />
            </Link>
          }
        />
      </Screen>
    )
  }
  return <GroupHome groupId={groupId} viewerId={viewer.playerId} />
}
