import { SessionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { MediaSearch } from '../../-shared/media/viewer-search'
import { pageHead } from '@/lib/head'

/** Everything under one session. Parses the id once for all child screens. */
export const Route = createFileRoute('/app/pelada/$sessionId')({
  head: () => pageHead({ description: 'meta.session.description' }),
  params: { parse: (raw) => ({ sessionId: SessionId.parse(raw.sessionId) }) },
  /* A photo or video open over any of its areas. */
  validateSearch: MediaSearch,
  component: Outlet,
})
