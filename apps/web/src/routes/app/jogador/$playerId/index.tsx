import {
  PlayerId,
  attributeKey,
  displayName,
  type AttributeRef,
  type GroupId,
  type Player,
} from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useIntl } from 'react-intl'
import { z } from 'zod'
import { Loading } from '@/components/ui/skeleton'
import { coreSubject, useHomeGroupId, usePlayer, useStanding, useViewer } from '@/lib/data'
import { CompareLink } from '../../-shared/compare-link'
import { MemberMenu } from '../../-shared/player-view/member-menu'
import { NotFound } from '../../-shared/not-found'
import { PlayerAvatar } from '../../-shared/player-avatar'
import { PlayerView } from '../../-shared/player-view/player-view'
import { PlayerViewSkeleton } from '../../-shared/player-view/player-view-skeleton'
import { ProfileTab } from '../../-shared/player-view/profile-tab'
import { useOpenSide } from '../../-shared/player-peek'
import { SideView } from '../../-shared/side-view'
import { AttributeHistoryView } from '../../-shared/skill/attribute-history/attribute-history'
import { AttributePanel } from '../../-shared/skill/attribute-info'
import { Screen } from '../../-shared/screen'
import { pageHead } from '@/lib/head'

const Search = z.object({ aba: ProfileTab.optional().catch(undefined) })

export const Route = createFileRoute('/app/jogador/$playerId/')({
  head: () => pageHead({ title: 'meta.player.title' }),
  params: { parse: (raw) => ({ playerId: PlayerId.parse(raw.playerId) }) },
  validateSearch: Search,
  component: ProfileScreen,
})

function ProfileScreen() {
  const { playerId } = Route.useParams()
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  const player = usePlayer(playerId, groupId === undefined ? [] : [coreSubject(groupId)])
  if (!player || groupId === undefined) return <NotFound />
  return <Profile player={player} groupId={groupId} />
}

function Profile({ player, groupId }: { player: Player; groupId: GroupId }) {
  const intl = useIntl()
  const navigate = useNavigate({ from: Route.fullPath })
  const { aba } = Route.useSearch()
  const viewer = useViewer()
  const viewerStanding = useStanding(groupId, viewer.playerId)
  /* What is asked about an attribute opens beside the profile, which stays usable. */
  const [attribute, setAttribute] = useState<AttributeRef>()
  const openSide = useOpenSide()

  return (
    <div className="lg:flex lg:items-start">
      <div className="min-w-0 flex-1">
        <Screen
          /* No group name above it: that would push the name into two lines on a phone. */
          title={displayName(player)}
          mark={<PlayerAvatar player={player} />}
          back={{ to: '/app/grupo/$groupId/jogadores', params: { groupId } }}
          actions={
            viewerStanding.standing === 'outsider' ? undefined : (
              <>
                <CompareLink groupId={groupId} playerId={player.id} />
                <MemberMenu
                  groupId={groupId}
                  player={player}
                  onRemoved={() => {
                    void navigate({ to: '/app/grupo/$groupId/jogadores', params: { groupId } })
                  }}
                />
              </>
            )
          }
        >
          {/* The header is drawn at once; the numbers wait under it. */}
          <Suspense
            fallback={
              <Loading>
                <PlayerViewSkeleton />
              </Loading>
            }
          >
            <PlayerView
              player={player}
              groupId={groupId}
              tab={aba ?? 'geral'}
              onTabChange={(next) => {
                void navigate({
                  search: { aba: next === 'geral' ? undefined : next },
                  replace: true,
                  resetScroll: false,
                })
              }}
              onAttributeInfo={setAttribute}
              onAttributeHistory={
                openSide === undefined
                  ? undefined
                  : () => {
                      setAttribute(undefined)
                      openSide(`attribute-history:${player.id}`, (close) => (
                        <SideView
                          title={intl.formatMessage({ id: 'snapshot.history.title' })}
                          kicker={displayName(player)}
                          onClose={close}
                          testId="attribute-history-side"
                        >
                          <AttributeHistoryView groupId={groupId} playerId={player.id} />
                        </SideView>
                      ))
                    }
              }
            />
          </Suspense>
        </Screen>
      </div>
      {attribute === undefined ? null : (
        <AttributePanel
          key={attributeKey(attribute)}
          groupId={groupId}
          attribute={attribute}
          highlight={player.id}
          onClose={() => {
            setAttribute(undefined)
          }}
        />
      )}
    </div>
  )
}
