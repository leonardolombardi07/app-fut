import { PlayerId, SessionId, type GroupId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { z } from 'zod'
import { useGroup, useGroupInsights, useSession, useStanding, useViewer } from '@/lib/data'
import { CompareFocus, defaultFocus, focusParam } from '../../../-shared/compare/focus'
import { ManoAMano } from '../../../-shared/compare/mano-a-mano'
import { NotFound } from '../../../-shared/not-found'
import { Screen } from '../../../-shared/screen'
import { TradeTeams } from './-index/session-link'
import { pageHead } from '@/lib/head'

/*
 * Mano a mano on a page of its own, over all time: the same view as the
 * statistics' tab. Kept for the links that open it from a session's teams (to
 * trade two players), a profile and the home. A stale or edited link drops
 * what it cannot read and still opens.
 */
const Search = z.object({
  a: PlayerId.optional().catch(undefined),
  b: PlayerId.optional().catch(undefined),
  /** What is compared; without it, both. */
  foco: CompareFocus.optional().catch(undefined),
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
  const { a, b, sessao, foco } = Route.useSearch()
  const navigate = Route.useNavigate()
  const group = useGroup(groupId)
  const insights = useGroupInsights(groupId)
  const found = useSession(sessao ?? noSession)
  const session = found?.groupId === groupId ? found : undefined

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
          : { to: '/app/grupo/$groupId/jogadores', params: { groupId } }
      }
    >
      <ManoAMano
        groupId={groupId}
        insights={insights}
        a={a}
        b={b}
        onChange={choose}
        focus={foco ?? defaultFocus}
        onFocusChange={(focus) => {
          void navigate({
            search: (current) => ({ ...current, foco: focusParam(focus) }),
            replace: true,
            resetScroll: false,
          })
        }}
        place="page"
        {...(session === undefined ? {} : { sessionId: session.id })}
        extra={
          a !== undefined && b !== undefined && session ? (
            <TradeTeams session={session} a={a} b={b} />
          ) : null
        }
      />
    </Screen>
  )
}
