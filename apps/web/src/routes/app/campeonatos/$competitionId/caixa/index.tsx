import { createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { type Championship } from '@/lib/competition/use-championship'
import { ScopedLedger } from '../../../-shared/ledger/scoped-ledger'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/campeonatos/$competitionId/caixa/')({
  head: () => pageHead({ title: 'meta.competition.ledger.title' }),
  component: LedgerScreen,
})

function LedgerScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="ledger">
      {(championship) => <Ledger championship={championship} />}
    </ChampionshipScreen>
  )
}

/** The championship's money: the group's caixa narrowed to its entries. */
function Ledger({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const { competition } = championship
  if (competition.groupId === undefined) {
    return <EmptyState title={intl.formatMessage({ id: 'embedded.ledger.noGroup' })} />
  }
  return (
    <ScopedLedger groupId={competition.groupId} subject={{ kind: 'competition', competition }} />
  )
}
