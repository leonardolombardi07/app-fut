import { type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMediaOf, useSession } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { MediaGallery } from '../../../-shared/media/media-gallery'
import { useSessionMediaScope } from '../-shared/media-scope'
import { SessionHub } from '../-shared/session-hub'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionSquad } from '../-shared/use-session-day'
import { useSessionPlay } from '../-shared/use-session-play'
import { GallerySearch } from '../../../-shared/media/gallery-search'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/midia/')({
  head: () => pageHead({ title: 'meta.session.media.title' }),
  validateSearch: GallerySearch,
  component: MediaScreen,
})

function MediaScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <Guarded session={session} />
}

function Guarded({ session }: { session: Session }) {
  const access = useSessionAccess(session)
  /* A pelada's media is its group's and its players' (a hired keeper's day opens no media). */
  return access === 'visitor' || access === 'keeper' || access === 'hired' ? (
    <NotFound />
  ) : (
    <Media session={session} />
  )
}

function Media({ session }: { session: Session }) {
  const play = useSessionPlay(session.id)
  const scope = useSessionMediaScope(session, play)
  const media = useMediaOf(session.groupId, scope.context)
  const squad = useSessionSquad(session)
  return (
    <SessionHub session={session} tab="media" squad={squad}>
      <MediaGallery scope={scope} media={media} />
    </SessionHub>
  )
}
