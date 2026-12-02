import { PlayerId, SessionId, type GroupId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { z } from 'zod'
import {
  useBonds,
  useGroup,
  useGroupInsights,
  useSession,
  useStanding,
  useViewer,
} from '@/lib/data'
import { CompareBody, ContenderPicker } from '../../../-shared/compare/compare-body'
import { useContenders } from '../../../-shared/compare/use-contenders'
import { NotFound } from '../../../-shared/not-found'
import { Screen } from '../../../-shared/screen'
import { TradeTeams } from './-index/session-link'
import { pageHead } from '@/lib/head'

/* A stale or edited link drops what it cannot read and still opens. */
const Search = z.object({
  a: PlayerId.optional().catch(undefined),
  b: PlayerId.optional().catch(undefined),
  /** The session it was opened from, whose players come first. */
  sessao: SessionId.optional().catch(undefined),
})

export const Route = createFileRoute('/app/grupo/$groupId/comparar/')({
  head: () => pageHead({ title: 'meta.group.compare.title' }),
  validateSearch: Search,
  component: CompareScreen,
})

function CompareScreen() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  /* Levels, attributes and who knows whom are the group's. */
  return standing === 'outsider' ? <NotFound /> : <Compare groupId={groupId} />
}

/* Finds nothing, for when it was not opened from a session. */
const noSession = SessionId.parse('none')

function Compare({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const { a: aId, b: bId, sessao } = Route.useSearch()
  const navigate = Route.useNavigate()
  const group = useGroup(groupId)
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const insights = useGroupInsights(groupId)
  const bonds = useBonds(groupId, insights, can('ties.view'))
  const found = useSession(sessao ?? noSession)
  const session = found?.groupId === groupId ? found : undefined
  const contenders = useContenders(groupId, insights, session?.id)

  const a = aId === undefined ? undefined : contenders.get(aId)
  const b = bId === undefined ? undefined : contenders.get(bId)

  function choose(side: 'a' | 'b', id: PlayerId | undefined): void {
    void navigate({
      search: (current) => ({ ...current, [side]: id }),
      replace: true,
    })
  }

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'compare.title' })}
      back={
        session
          ? { to: '/app/pelada/$sessionId/times', params: { sessionId: session.id } }
          : { to: '/app/grupo/$groupId/elenco', params: { groupId } }
      }
    >
      <CompareBody
        place="page"
        a={a}
        b={b}
        bonds={bonds}
        pickers={
          <div className="grid grid-cols-2 gap-3 @3xl:gap-8">
            {(['a', 'b'] as const).map((side) => (
              <ContenderPicker
                key={side}
                side={side}
                value={(side === 'a' ? a : b)?.player.id}
                other={(side === 'a' ? b : a)?.player.id}
                contenders={contenders}
                onChange={(id) => {
                  choose(side, id)
                }}
              />
            ))}
          </div>
        }
        extra={
          a && b && session ? (
            <TradeTeams session={session} a={a.player.id} b={b.player.id} />
          ) : null
        }
      />
    </Screen>
  )
}
