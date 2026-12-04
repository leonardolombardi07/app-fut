import { type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useMemberships, useSession } from '@/lib/data'
import { EmptyState } from '@/components/ui/empty-state'
import { NotFound } from '../../../-shared/not-found'
import { AttributeTable } from '../../../-shared/skill/attribute-table/attribute-table'
import { Section } from '../../../-shared/screen'
import { SessionHub } from '../-shared/session-hub'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionDay } from '../-shared/use-session-day'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/jogadores/')({
  head: () => pageHead({ title: 'meta.session.players.title' }),
  component: PlayersScreen,
})

function PlayersScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <GuardedPlayers session={session} />
}

/* Ratings and attributes are the group's: never for someone from outside it. */
function GuardedPlayers({ session }: { session: Session }) {
  return useSessionAccess(session) === 'member' ? <Players session={session} /> : <NotFound />
}

function Players({ session }: { session: Session }) {
  const intl = useIntl()
  const { can, squad, insights } = useSessionDay(session)
  const memberships = useMemberships(session.groupId)
  const rows = useMemo(() => {
    const byPlayer = new Map(memberships.map((row) => [row.playerId, row]))
    return squad.pool.map(({ player }) => ({ player, membership: byPlayer.get(player.id) }))
  }, [memberships, squad.pool])
  const title = intl.formatMessage({ id: 'players.title' })

  return (
    <SessionHub session={session} tab="players" squad={squad}>
      <Section title={title}>
        <p className="text-sm text-text-muted">
          <FormattedMessage id={can('ratings.edit') ? 'players.hint.edit' : 'players.hint.view'} />
        </p>
        {rows.length === 0 ? (
          <EmptyState title={intl.formatMessage({ id: 'presence.empty' })} />
        ) : (
          <AttributeTable
            rows={rows}
            ratings={insights.ratings}
            changes={insights.overallChanges}
            diffs={insights.attributeDiffs}
            editable={can('ratings.edit')}
            caption={title}
            affinity={can('ties.edit') ? { insights, first: squad.poolIds } : undefined}
          />
        )}
      </Section>
    </SessionHub>
  )
}
