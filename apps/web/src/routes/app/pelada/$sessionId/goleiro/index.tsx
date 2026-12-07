import { type Session } from '@repo/domain'
import { createFileRoute, Link } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { useSession, useStanding, useViewer } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { SessionHub } from '../-shared/session-hub'
import { useSessionSquad } from '../-shared/use-session-day'
import { useKeeperCalls } from '../-shared/use-keeper-calls'
import { Hiring } from './-index/hiring'
import { KeeperView } from './-index/keeper-view'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/goleiro/')({
  head: () => pageHead({ title: 'meta.session.keeper.title' }),
  component: KeeperScreen,
})

function KeeperScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <KeeperPage session={session} />
}

/**
 * Hiring a goalkeeper for one session. Organizers open the offer, compare who
 * accepted it and approve one; everyone else sees who is booked, and the
 * goalkeeper sees their own answer. Money and trust: the base register.
 */
function KeeperPage({ session }: { session: Session }) {
  const viewer = useViewer()
  const { can } = useStanding(session.groupId, viewer.playerId)
  const calls = useKeeperCalls(session.id)
  const squad = useSessionSquad(session)
  const manages = can('call.manage') && session.status !== 'cancelled'
  return (
    <SessionHub
      session={session}
      tab={null}
      squad={squad}
      actions={
        <Link
          to="/app/pelada/$sessionId"
          params={{ sessionId: session.id }}
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <FormattedMessage id="hire.page.overview" />
        </Link>
      }
    >
      <h2 className="font-display text-3xl uppercase" data-testid="keeper-page-title">
        <FormattedMessage id="hire.page.title" />
      </h2>
      {manages ? (
        <Hiring session={session} calls={calls} />
      ) : (
        <KeeperView session={session} calls={calls} viewerId={viewer.playerId} />
      )}
    </SessionHub>
  )
}
