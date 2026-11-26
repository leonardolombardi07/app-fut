import { Link, createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { lineOf } from '@repo/domain'
import { useHomeGroupId, usePlayer, useViewer } from '@/lib/data'
import { GroupHome } from './-index/group-home'
import { KeeperCard } from './-index/keeper-card'
import { Screen } from './-shared/screen'

export const Route = createFileRoute('/app/')({
  component: Home,
})

function Home() {
  const intl = useIntl()
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  const player = usePlayer(viewer.playerId)

  if (groupId === undefined) {
    return (
      <Screen title={intl.formatMessage({ id: 'nav.home' })}>
        {/* A keeper for hire often has no group: their offers are the home. */}
        {player && lineOf(player.position) === 'goalkeeper' ? (
          <KeeperCard playerId={player.id} />
        ) : null}
        <EmptyState
          title={intl.formatMessage({ id: 'home.noGroup.title' })}
          description={intl.formatMessage({ id: 'home.noGroup.description' })}
          action={
            /* Starting a group, or finding one to play in: the two ways into the app. */
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/app/grupo/novo" className={buttonClass()}>
                <FormattedMessage id="home.noGroup.action" />
              </Link>
              <Link to="/app/descobrir" className={buttonClass({ variant: 'secondary' })}>
                <FormattedMessage id="home.noGroup.discover" />
              </Link>
            </div>
          }
        />
      </Screen>
    )
  }
  return <GroupHome groupId={groupId} viewerId={viewer.playerId} />
}
