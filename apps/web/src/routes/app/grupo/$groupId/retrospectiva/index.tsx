import { createFileRoute } from '@tanstack/react-router'
import { useStanding, useViewer } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { NotFound } from '../../../-shared/not-found'
import { Retrospective } from './-index/retrospective'
import { RetrospectiveSearch } from './-index/search'

/** One player's year in the group, as a story told a chapter at a time. Owns the whole screen. */
export const Route = createFileRoute('/app/grupo/$groupId/retrospectiva/')({
  validateSearch: RetrospectiveSearch,
  head: () => pageHead({ title: 'meta.group.retrospective.title' }),
  component: RetrospectiveScreen,
})

function RetrospectiveScreen() {
  const { groupId } = Route.useParams()
  const { jogador, ano } = Route.useSearch()
  const navigate = Route.useNavigate()
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  /* The numbers are the group's, as on its statistics. */
  if (standing === 'outsider') return <NotFound />
  return (
    <Retrospective
      groupId={groupId}
      playerId={jogador ?? viewer.playerId}
      askedYear={ano}
      onChange={(next) => {
        void navigate({ search: (current) => ({ ...current, ...next }), replace: true })
      }}
    />
  )
}
