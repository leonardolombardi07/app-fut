import { type GroupId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMediaOf } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { NotFound } from '../../../-shared/not-found'
import { MediaGallery } from '../../../-shared/media/media-gallery'
import { type MediaScope } from '../../../-shared/media/scope'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { useChampionshipMediaScope } from '../-shared/media-scope'
import { GallerySearch } from '../../../-shared/media/gallery-search'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/campeonatos/$competitionId/midia/')({
  head: () => pageHead({ title: 'meta.competition.media.title' }),
  validateSearch: GallerySearch,
  component: MediaScreen,
})

function MediaScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="media">
      {(championship) => <Media championship={championship} />}
    </ChampionshipScreen>
  )
}

function Media({ championship }: { championship: Championship }) {
  const scope = useChampionshipMediaScope(championship)
  return scope === undefined ? <NotFound /> : <Gallery scope={scope} groupId={scope.groupId} />
}

function Gallery({ scope, groupId }: { scope: MediaScope; groupId: GroupId }) {
  const media = useMediaOf(groupId, scope.context)
  return <MediaGallery scope={scope} media={media} />
}
