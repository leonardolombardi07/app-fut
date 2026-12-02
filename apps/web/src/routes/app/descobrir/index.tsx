import {
  OpenCallId,
  PlayerId,
  availabilityOpen,
  awaiting,
  displayName,
  type GroupId,
  type OpenCall,
  type Standing,
  type TrustProfile,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { SidePanel, useSplitView } from '@/components/ui/side-panel'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import {
  now as clockNow,
  useAttendancesOfSessions,
  useAvailabilities,
  useGroupInsights,
  useHomeGroupId,
  useMembershipsIn,
  useNetworkCards,
  useOpenCalls,
  usePlayer,
  useTrustProfile,
  useViewer,
} from '@/lib/data'
import { CompareIcon } from '../-shared/compare-icon'
import { Screen } from '../-shared/screen'
import { CallDetails } from './-index/call-details'
import { Feed, type FeedItem } from './-index/feed'
import { Inbox, type InboxCall } from './-index/inbox'
import { PlayerDetails, type Person } from './-index/player-details'
import { callTitle } from './-index/words'
import { isAhead, subjectOf, useViewerStanding, useWorld, type Viewer } from './-index/world'
import { pageHead } from '@/lib/head'

/*
 * Discovery across groups: a feed of what other groups need, and for
 * organizers the people asking to play. What is open in the panel lives in
 * the address, so it survives a reload and the back button closes it.
 * Trust is the base register: plain, exact, never playful.
 */

const Tab = z.enum(['vagas', 'reforcos'])
type Tab = z.infer<typeof Tab>

const Search = z.object({
  aba: Tab.optional().catch(undefined),
  tipo: z.enum(['peladas', 'campeonatos']).optional().catch(undefined),
  papel: z.enum(['goleiro', 'linha']).optional().catch(undefined),
  /** A call in the panel. */
  ver: OpenCallId.optional().catch(undefined),
  /** People in the panel: one to read, several to compare. */
  jogador: z.array(PlayerId).min(1).max(4).optional().catch(undefined),
})

export const Route = createFileRoute('/app/descobrir/')({
  head: () => pageHead({ title: 'meta.discover.title', description: 'meta.discover.description' }),
  validateSearch: Search,
  component: DiscoverScreen,
})

function DiscoverScreen() {
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  return groupId === undefined ? (
    <Discover viewerId={viewer.playerId} groupId={undefined} profile={undefined} />
  ) : (
    <WithHome viewerId={viewer.playerId} groupId={groupId} />
  )
}

/** The screen computes the home group's insights once, for the viewer's own facts there. */
function WithHome({ viewerId, groupId }: { viewerId: PlayerId; groupId: GroupId }) {
  const player = usePlayer(viewerId)
  const insights = useGroupInsights(groupId)
  const profile = useTrustProfile(groupId, player, insights)
  return <Discover viewerId={viewerId} groupId={groupId} profile={profile} />
}

function Discover({
  viewerId,
  groupId,
  profile,
}: {
  viewerId: PlayerId
  groupId: GroupId | undefined
  profile: TrustProfile | undefined
}) {
  const intl = useIntl()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const world = useWorld()
  const standing = useViewerStanding(viewerId)
  const calls = useOpenCalls()
  const availabilities = useAvailabilities()
  const now = clockNow()

  const posts = useMemo(
    () =>
      availabilities
        .filter((post) => availabilityOpen(post, now))
        .sort((a, b) => b.postedAt.localeCompare(a.postedAt)),
    [availabilities, now],
  )
  const managed = useMemo(
    () => calls.filter((call) => standing.manages.has(call.groupId)),
    [calls, standing.manages],
  )
  /* How the viewer's groups see the people asking: a guest there is held to the policy too. */
  const managedGroups = useMemo(() => [...standing.manages], [standing.manages])
  const groupMembers = useMembershipsIn(managedGroups)
  const standingOf = useMemo(() => {
    const roles = new Map(groupMembers.map((row) => [`${row.groupId}/${row.playerId}`, row.role]))
    return function standingOf(groupId: GroupId, playerId: PlayerId): Standing {
      return roles.get(`${groupId}/${playerId}`) ?? 'outsider'
    }
  }, [groupMembers])
  /* One read of everyone the screen may show a card for. */
  const people = useMemo(
    () => [
      viewerId,
      ...managed.flatMap((call) => call.applications.map((row) => row.playerId)),
      ...posts.map((post) => post.playerId),
      ...(search.jogador ?? []),
    ],
    [viewerId, managed, posts, search.jogador],
  )
  const cards = useNetworkCards(people)

  const viewer: Viewer = useMemo(
    () => ({
      playerId: viewerId,
      card: cards.get(viewerId),
      standingIn: standing.standingIn,
      manages: standing.manages,
      home: groupId !== undefined && profile !== undefined ? { groupId, profile } : undefined,
    }),
    [viewerId, cards, standing, groupId, profile],
  )

  /* Sessions the viewer already plays in are not offered to them again. */
  const sessionIds = useMemo(
    () => calls.flatMap((call) => (call.kind === 'session' ? [call.sessionId] : [])),
    [calls],
  )
  const attendances = useAttendancesOfSessions(sessionIds)

  const { feed, invitations } = useMemo(() => {
    const playing = new Set(
      attendances
        .filter((row) => row.playerId === viewerId && row.answer === 'in')
        .map((row) => row.sessionId),
    )
    const items: FeedItem[] = []
    for (const call of calls) {
      if (standing.manages.has(call.groupId)) continue
      const subject = subjectOf(call, world)
      if (!subject || !isAhead(subject, now)) continue
      const mine = call.applications.some((row) => row.playerId === viewerId)
      if (call.status !== 'open' && !mine) continue
      /* A member answers their own group's session there, not through the network. */
      if (
        subject.kind === 'session' &&
        !mine &&
        (playing.has(subject.session.id) || standing.standingIn(call.groupId) !== 'outsider')
      ) {
        continue
      }
      if (
        subject.kind !== 'session' &&
        !mine &&
        subject.competition.teams.some((team) => teamHas(team.lineup, viewerId))
      ) {
        continue
      }
      items.push({ call, subject })
    }
    items.sort((a, b) => b.call.openedAt.localeCompare(a.call.openedAt))
    function invited(call: OpenCall) {
      return call.applications.some(
        (row) => row.playerId === viewerId && awaiting(row) === 'player',
      )
    }
    return {
      feed: items.filter((item) => !invited(item.call)),
      invitations: items.filter((item) => invited(item.call)),
    }
  }, [calls, standing, world, now, attendances, viewerId])

  const inbox: InboxCall[] = useMemo(
    () =>
      managed.flatMap((call) => {
        const subject = subjectOf(call, world)
        if (!subject || !isAhead(subject, now) || call.status === 'closed') return []
        return [{ call, subject, title: callTitle(intl, call, subject) }]
      }),
    [managed, world, now, intl],
  )
  const waiting = inbox.reduce(
    (sum, { call }) => sum + call.applications.filter((row) => awaiting(row) === 'group').length,
    0,
  )

  const canManage = standing.manages.size > 0
  const tab: Tab = canManage ? (search.aba ?? 'vagas') : 'vagas'
  /* New calls are opened for the home group when the viewer runs it, else the first they run. */
  const callGroup =
    groupId !== undefined && standing.manages.has(groupId) ? groupId : [...standing.manages][0]

  /*
   * Beside the list, the panel shows whatever is picked. Over it, as a sheet,
   * picking people to compare only gathers them: the sheet opens when asked,
   * or it would cover the list at every tap.
   */
  const split = useSplitView()
  const [sheetShown, setSheetShown] = useState(true)
  const gathered = search.jogador ?? []

  /** `replace` for what only narrows the view, so Back does not step through every chip. */
  function setSearch(next: Partial<z.infer<typeof Search>>, replace = false) {
    void navigate({ search: (previous) => ({ ...previous, ...next }), replace })
  }
  function openCall(callId: string) {
    setSheetShown(true)
    setSearch({ ver: OpenCallId.parse(callId), jogador: undefined })
  }
  function openPlayer(playerId: PlayerId) {
    setSheetShown(true)
    setSearch({ jogador: [playerId], ver: undefined })
  }
  function togglePlayer(playerId: PlayerId) {
    const next = gathered.includes(playerId)
      ? gathered.filter((id) => id !== playerId)
      : [...gathered, playerId].slice(-4)
    if (!split) setSheetShown(false)
    setSearch({ jogador: next.length === 0 ? undefined : next, ver: undefined })
  }
  /** Taking someone out of the comparison, from inside it: the panel stays. */
  function removePlayer(playerId: PlayerId) {
    const next = gathered.filter((id) => id !== playerId)
    setSearch({ jogador: next.length === 0 ? undefined : next })
  }
  function closePanel() {
    setSearch({ ver: undefined, jogador: undefined })
  }

  const feedTab = (
    <Feed
      items={feed}
      invitations={invitations}
      viewer={viewer}
      myPost={posts.find((post) => post.playerId === viewerId)}
      now={now}
      filter={{ kind: search.tipo, role: search.papel }}
      onFilter={(next) => {
        setSearch({ tipo: next.kind, papel: next.role }, true)
      }}
      selectedId={search.ver}
      onOpen={openCall}
    />
  )

  const panel = usePanel({
    search,
    calls,
    world,
    cards,
    posts,
    inbox,
    viewer,
    now,
    onRemove: removePlayer,
  })

  return (
    <div className="lg:flex lg:items-start">
      <div className="min-w-0 flex-1">
        <Screen
          title={intl.formatMessage({ id: 'discover.title' })}
          back={{ to: '/app/voce' }}
          backOnPhone
        >
          {canManage ? (
            <Tabs
              label={intl.formatMessage({ id: 'discover.tabs' })}
              value={tab}
              onValueChange={(next) => {
                setSearch({ aba: next === 'vagas' ? undefined : next })
              }}
              items={[
                {
                  value: 'vagas',
                  label: intl.formatMessage({ id: 'discover.tab.feed' }),
                  testId: 'tab-vagas',
                },
                {
                  value: 'reforcos',
                  label: intl.formatMessage({ id: 'discover.tab.inbox' }, { count: waiting }),
                  testId: 'tab-reforcos',
                },
              ]}
            >
              <TabPanel value="vagas">{feedTab}</TabPanel>
              <TabPanel value="reforcos">
                <Inbox
                  calls={inbox}
                  posts={posts.filter((post) => post.playerId !== viewerId)}
                  cards={cards}
                  players={world.players}
                  standingOf={standingOf}
                  groupId={callGroup}
                  now={now}
                  selected={search.jogador ?? []}
                  onOpenPlayer={openPlayer}
                  onTogglePlayer={togglePlayer}
                  onOpenCall={openCall}
                />
              </TabPanel>
            </Tabs>
          ) : (
            feedTab
          )}
        </Screen>
      </div>
      <SidePanel
        open={panel !== undefined && (split || sheetShown)}
        onClose={closePanel}
        title={panel?.title ?? ''}
        {...(panel?.kicker === undefined ? {} : { kicker: panel.kicker })}
        labels={{
          close: intl.formatMessage({ id: 'discover.panel.close' }),
          resize: intl.formatMessage({ id: 'discover.panel.resize' }),
        }}
        testId="discover-panel"
      >
        {panel?.content}
      </SidePanel>
      {split || sheetShown || gathered.length === 0 ? null : (
        <div className="fixed inset-x-4 bottom-20 z-30 md:bottom-6">
          <Button
            fullWidth
            data-testid="compare-open"
            onClick={() => {
              setSheetShown(true)
            }}
          >
            <CompareIcon className="size-5" />
            <FormattedMessage id="discover.compare.open" values={{ count: gathered.length }} />
          </Button>
        </div>
      )}
    </div>
  )
}

function teamHas(
  lineup: { slots: readonly (string | null)[]; bench: readonly string[] },
  id: string,
) {
  return lineup.slots.includes(id) || lineup.bench.includes(id)
}

/** What the panel shows for the address: a call, or one or more people. */
function usePanel({
  search,
  calls,
  world,
  cards,
  posts,
  inbox,
  viewer,
  now,
  onRemove,
}: {
  search: z.infer<typeof Search>
  calls: readonly OpenCall[]
  world: ReturnType<typeof useWorld>
  cards: ReturnType<typeof useNetworkCards>
  posts: ReturnType<typeof useAvailabilities>
  inbox: readonly InboxCall[]
  viewer: Viewer
  now: string
  onRemove: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  if (search.ver !== undefined) {
    const call = calls.find((row) => row.id === search.ver)
    const subject = call === undefined ? undefined : subjectOf(call, world)
    if (!call || !subject) return undefined
    return {
      title: callTitle(intl, call, subject),
      kicker: intl.formatMessage({ id: `discover.kind.${call.kind}` }),
      content: (
        <CallDetails
          call={call}
          subject={subject}
          viewer={viewer}
          now={now}
          manage={viewer.manages.has(call.groupId)}
        />
      ),
    }
  }
  if (search.jogador !== undefined) {
    const people: Person[] = search.jogador.flatMap((id) => {
      const player = world.players.get(id)
      const card = cards.get(id)
      if (!player || !card) return []
      return [{ player, card, post: posts.find((post) => post.playerId === id) }]
    })
    const [first] = people
    if (first === undefined) return undefined
    return {
      title:
        people.length === 1
          ? displayName(first.player)
          : intl.formatMessage({ id: 'discover.compare.title' }, { count: people.length }),
      kicker: intl.formatMessage({ id: 'discover.panel.player' }),
      content: <PlayerDetails people={people} calls={inbox} now={now} onRemove={onRemove} />,
    }
  }
  return undefined
}
