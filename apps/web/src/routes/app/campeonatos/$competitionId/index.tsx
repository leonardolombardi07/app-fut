import { CompetitionId, type Competition } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { buttonClass } from '@/components/ui/button'
import { CompetitionView } from '@/lib/competition/competition-view'
import { useCompetition, useMemberships, useViewer } from '@/lib/data'
import { NotFound } from '../../-shared/not-found'
import { Screen } from '../../-shared/screen'

export const Route = createFileRoute('/app/campeonatos/$competitionId/')({
  params: { parse: (raw) => ({ competitionId: CompetitionId.parse(raw.competitionId) }) },
  component: CompetitionScreen,
})

function CompetitionScreen() {
  const { competitionId } = Route.useParams()
  const competition = useCompetition(competitionId)
  if (!competition) return <NotFound />
  return competition.groupId === undefined ? (
    <Detail competition={competition} manage={false} />
  ) : (
    <GroupCompetition competition={competition} groupId={competition.groupId} />
  )
}

/** A competition run by a group is managed by that group's admins. */
function GroupCompetition({
  competition,
  groupId,
}: {
  competition: Competition
  groupId: NonNullable<Competition['groupId']>
}) {
  const viewer = useViewer()
  const memberships = useMemberships(groupId)
  const manage = memberships.some(
    (membership) => membership.playerId === viewer.playerId && membership.role === 'admin',
  )
  return <Detail competition={competition} manage={manage} />
}

function Detail({ competition, manage }: { competition: Competition; manage: boolean }) {
  const intl = useIntl()
  const viewer = useViewer()
  return (
    <Screen
      kicker={intl.formatMessage({ id: `competitions.template.${competition.template}` })}
      title={competition.name}
      back={{ to: '/app/campeonatos' }}
      actions={
        <Badge tone={competition.status === 'running' ? 'positive' : 'neutral'}>
          <FormattedMessage id={`competitions.status.${competition.status}`} />
        </Badge>
      }
    >
      <CompetitionView competition={competition} manage={manage} viewerId={viewer.playerId} />
      <Link
        to="/c/$competitionId"
        params={{ competitionId: competition.id }}
        data-testid="competition-public"
        className={buttonClass({ variant: 'secondary' })}
      >
        <FormattedMessage id="competition.public.open" />
      </Link>
    </Screen>
  )
}
