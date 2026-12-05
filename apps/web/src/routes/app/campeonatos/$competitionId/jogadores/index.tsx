import { teamRoster, type GroupId, type PlayerId, type ReviewAbout } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { useGroupInsights, useMemberships, usePlayers, useStanding, useViewer } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { pageHead } from '@/lib/head'
import { NotFound } from '../../../-shared/not-found'
import { Section } from '../../../-shared/screen'
import { useAboutHistory, useTableReview } from '../../../-shared/reviews/eligibility'
import { AttributeTable } from '../../../-shared/skill/attribute-table/attribute-table'
import { ChampionshipScreen } from '../-shared/championship-screen'

export const Route = createFileRoute('/app/campeonatos/$competitionId/jogadores/')({
  head: () => pageHead({ title: 'meta.competition.players.title' }),
  component: PlayersScreen,
})

function PlayersScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="players">
      {(championship) =>
        championship.competition.groupId === undefined ? (
          <NotFound />
        ) : (
          <Players championship={championship} groupId={championship.competition.groupId} />
        )
      }
    </ChampionshipScreen>
  )
}

/**
 * Everyone on a team of the championship, side by side with their
 * attributes: the group's table, narrowed to who plays it. Organizers edit
 * them here as in the squad, saved together as one snapshot each. Ratings and
 * attributes are the group's, so only its people see them.
 */
function Players({ championship, groupId }: { championship: Championship; groupId: GroupId }) {
  const intl = useIntl()
  const viewer = useViewer()
  const { standing, can } = useStanding(groupId, viewer.playerId)
  const insights = useGroupInsights(groupId)
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const { teams, id: competitionId } = championship.competition
  /* Reviews from here are about this championship, unless the reviewer says otherwise. */
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'competition', competitionId }),
    [competitionId],
  )
  const history = useAboutHistory(groupId, insights)
  const review = useTableReview(groupId, insights, about, history)
  const rows = useMemo(() => {
    const byPlayer = new Map(memberships.map((row) => [row.playerId, row]))
    const ids = new Set<PlayerId>(teams.flatMap(teamRoster))
    return [...ids].flatMap((id) => {
      const player = players.get(id)
      return player ? [{ player, membership: byPlayer.get(id) }] : []
    })
  }, [teams, players, memberships])
  if (standing === 'outsider') return <NotFound />
  const title = intl.formatMessage({ id: 'competition.players.title' })

  return (
    <Section title={title}>
      <p className="text-sm text-text-muted">
        <FormattedMessage id={can('ratings.edit') ? 'players.hint.edit' : 'players.hint.view'} />
      </p>
      {rows.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'competition.players.empty' })} />
      ) : (
        <AttributeTable
          rows={rows}
          ratings={insights.ratings}
          changes={insights.overallChanges}
          diffs={insights.attributeDiffs}
          editable={can('ratings.edit')}
          caption={title}
          review={review}
        />
      )}
    </Section>
  )
}
