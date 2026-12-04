import { type Membership, type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { useGroup, useMemberships, usePlayers, useSession, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { NotFound } from '../../../-shared/not-found'
import { ScopedStats } from '../../../-shared/stats/scoped-stats'
import { ScopedStatsTab } from '../../../-shared/stats/scoped-stats-tab'
import { useSessionStats } from '../../../-shared/stats/use-subject-stats'
import { SessionHub } from '../-shared/session-hub'
import { useSessionSquad } from '../-shared/use-session-day'
import { useSessionAccess } from '../-shared/use-session-access'
import { pageHead } from '@/lib/head'

const noMemberships: readonly Membership[] = []

const Search = z.object({ aba: ScopedStatsTab.optional().catch(undefined) })

export const Route = createFileRoute('/app/pelada/$sessionId/estatisticas/')({
  head: () => pageHead({ title: 'meta.session.stats.title' }),
  validateSearch: Search,
  component: StatsScreen,
})

function StatsScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session || session.status === 'cancelled') return <NotFound />
  return <Stats session={session} />
}

/** One pelada's numbers: the group's statistics narrowed to this day, while it is played and after. */
function Stats({ session }: { session: Session }) {
  const intl = useIntl()
  const format = useFormat()
  const navigate = Route.useNavigate()
  const { aba } = Route.useSearch()
  const group = useGroup(session.groupId)
  const viewer = useViewer()
  const players = usePlayers()
  const memberships = useMemberships(session.groupId)
  const stats = useSessionStats(session)
  const access = useSessionAccess(session)
  const squad = useSessionSquad(session)
  const day = format.shortDay(session.startsAt)
  const label = session.name === undefined ? day : `${day}${dot}${session.name}`

  return (
    <SessionHub session={session} tab="stats" squad={squad}>
      <ScopedStats
        stats={stats}
        players={players}
        /* Someone from outside who played sees the day, never how the group files its people. */
        memberships={access === 'member' ? memberships : noMemberships}
        viewerId={viewer.playerId}
        teamSize={session.playersPerTeam}
        range={undefined}
        oneDay
        tab={aba ?? 'geral'}
        onTabChange={(next) => {
          void navigate({
            search: { aba: next === 'geral' ? undefined : next },
            replace: true,
            resetScroll: false,
          })
        }}
        origin={{
          groupName: group?.name ?? '',
          periodLabel: label,
          url: absoluteUrl(`/app/pelada/${session.id}/estatisticas`),
        }}
        empty={
          <EmptyState
            title={intl.formatMessage({ id: 'embedded.stats.session.empty' })}
            description={intl.formatMessage({ id: 'embedded.stats.session.emptyHint' })}
          />
        }
      />
    </SessionHub>
  )
}
