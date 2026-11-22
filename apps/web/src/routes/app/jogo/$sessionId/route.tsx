import { SessionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'

/* Everything under one session. Parses the id once for all child screens. */
export const Route = createFileRoute('/app/jogo/$sessionId')({
  params: { parse: (raw) => ({ sessionId: SessionId.parse(raw.sessionId) }) },
  component: Outlet,
})
