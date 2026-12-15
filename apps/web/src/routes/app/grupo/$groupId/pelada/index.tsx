import { type GroupId, type Session } from '@repo/domain'
import { Link, Navigate, createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useGroupFactsKept, useStanding, useViewer } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { useOrderedSessions } from '../../../-shared/recent/recent'
import { HubSkeleton } from '../../../-shared/screen-skeleton'

/*
 * The group's pelada, at one address for good: the link an organizer pins in
 * the group's chat. It holds nothing of its own and opens whichever day comes
 * first, as the group's home leads with it: the one being played, else the
 * next one, else the latest one played. A group with no day yet opens its
 * peladas, where an organizer schedules the first. One address per group,
 * whatever its usual days: a day does not record which usual day it came
 * from. Signed out, `/app` sends the person to sign in and back here.
 */
export const Route = createFileRoute('/app/grupo/$groupId/pelada/')({
  head: () => pageHead({ title: 'meta.group.pelada.title' }),
  component: GroupPelada,
})

function GroupPelada() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  /* A group's days are for the group. */
  if (standing === 'outsider') return <NotMember groupId={groupId} />
  return (
    <Suspense fallback={<HubSkeleton />}>
      <Lead groupId={groupId} />
    </Suspense>
  )
}

/** The day the address leads to, once it is known; the pelada's frame meanwhile. */
function Lead({ groupId }: { groupId: GroupId }) {
  const open = useOrderedSessions(groupId)
  const ahead = open?.find((item) => item.phase !== 'history')?.session
  /* The days already played are asked for only when nothing is open. */
  const facts = useGroupFactsKept(groupId, open !== undefined && ahead === undefined)
  if (open === undefined) return <HubSkeleton />
  if (ahead !== undefined) return <ToSession session={ahead} />
  if (facts.status === 'waiting') return <HubSkeleton />
  const past = [
    ...open.map((item) => item.session),
    ...(facts.status === 'ready' ? facts.days.map((day) => day.session) : []),
  ]
    .filter((session) => session.status !== 'cancelled')
    .reduce<Session | undefined>(
      (latest, session) =>
        latest === undefined || session.startsAt > latest.startsAt ? session : latest,
      undefined,
    )
  if (past !== undefined) return <ToSession session={past} />
  /* No day, or the history could not be read: the list says which, and offers the first step. */
  return <Navigate to="/app/grupo/$groupId/peladas" params={{ groupId }} replace />
}

function ToSession({ session }: { session: Session }) {
  return <Navigate to="/app/pelada/$sessionId" params={{ sessionId: session.id }} replace />
}

/** Someone outside the group: its page says who organizes it, the way in. */
function NotMember({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  return (
    <main className="pb-nav px-4 pt-10 md:pb-10">
      <EmptyState
        title={intl.formatMessage({ id: 'group.pelada.outsider' })}
        description={intl.formatMessage({ id: 'group.pelada.outsider.hint' })}
        action={
          <Link
            to="/app/grupo/$groupId/sobre"
            params={{ groupId }}
            className={buttonClass()}
            data-testid="group-pelada-about"
          >
            <FormattedMessage id="group.pelada.outsider.action" />
          </Link>
        }
      />
    </main>
  )
}
