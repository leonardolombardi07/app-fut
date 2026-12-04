import { type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useSession } from '@/lib/data'
import { ScopedLedger } from '../../../-shared/ledger/scoped-ledger'
import { NotFound } from '../../../-shared/not-found'
import { SessionHub } from '../-shared/session-hub'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionSquad } from '../-shared/use-session-day'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/caixa/')({
  head: () => pageHead({ title: 'meta.session.ledger.title' }),
  component: LedgerScreen,
})

function LedgerScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <Ledger session={session} />
}

/** One pelada's money: the group's caixa narrowed to this day. Only the group's people have one. */
function Ledger({ session }: { session: Session }) {
  const access = useSessionAccess(session)
  if (access !== 'member') return <NotFound />
  return <MemberLedger session={session} />
}

function MemberLedger({ session }: { session: Session }) {
  const squad = useSessionSquad(session)
  return (
    <SessionHub session={session} tab="ledger" squad={squad}>
      <ScopedLedger groupId={session.groupId} subject={{ kind: 'session', session }} />
    </SessionHub>
  )
}
