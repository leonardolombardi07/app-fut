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
import { Suspense, useMemo, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { useSplitView } from '@/components/ui/side-panel'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import {
  useFreePlayers,
  useFreePlayersById,
  useHomeGroupId,
  useMembershipsIn,
  useNetworkCards,
  useNow,
  useOpenCallsIn,
  useOwnAvailabilities,
  usePlayersIn,
  useTrustProfile,
  useViewer,
  type FreePlayer,
} from '@/lib/data'
import { faceOfFree, type CandidateFace } from '../-shared/hiring/candidate-table'
import { CompareIcon } from '../-shared/compare-icon'
import { Screen } from '../-shared/screen'
import { SideLoading, SideView } from '../-shared/side-view'
import { CallDetails } from './-index/call-details'
import { Feed } from './-index/feed'
import { FeedCallPanel } from './-index/feed-call-panel'
import { Inbox, type InboxCall } from './-index/inbox'
import { PlayerDetails, type Person } from './-index/player-details'
import { callTitle } from './-index/words'
import {
  isAhead,
  labelsOf,
  subjectOf,
  useViewerStanding,
  useWorld,
  type Viewer,
} from './-index/world'
import { pageHead } from '@/lib/head'

/*
 * What is open in the panel lives in the address, so it survives a reload and
 * the back button closes it. Trust is the base register: plain, never playful.
 */

const Tab = z.enum(['vagas', 'reforcos'])
type Tab = z.infer<typeof Tab>

const Search = z.object({
  aba: Tab.optional().catch(undefined),
  tipo: z.enum(['peladas', 'campeonatos']).optional().catch(undefined),
  papel: z.enum(['goleiro', 'linha']).optional().catch(undefined),
  ver: OpenCallId.optional().catch(undefined),
  /** One to read, several to compare. */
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

function WithHome({ viewerId, groupId }: { viewerId: PlayerId; groupId: GroupId }) {
  const profile = useTrustProfile(groupId, viewerId)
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
  const standing = useViewerStanding(viewerId)
  const now = useNow()
  /* Only the viewer's own groups' calls are read here, from those groups' core. */
  const managedGroups = useMemo(() => [...standing.manages], [standing.manages])
  const managed = useOpenCallsIn(managedGroups)
  /* The viewer's own post is theirs (`me`); everyone else's comes a page at a time (`InboxTab`). */
  const own = useOwnAvailabilities(viewerId)
  const myPost = useMemo(
    () =>
      own
        .filter((post) => availabilityOpen(post, now))
        .sort((a, b) => b.postedAt.localeCompare(a.postedAt))[0],
    [own, now],
  )
  /* Who the address opens or compares, whose post may lie on a page not loaded. */
  const picked = useFreePlayersById(search.jogador ?? noPlayers)
  /*
   * Of the list of calls, only the viewer's own groups' are read here: the
   * feed reads its pages (`Feed`) and a call it offers opens by id
   * (`FeedCallPanel`).
   */
  const world = useWorld(managed)
  const opened =
    search.ver !== undefined && !managed.some((call) => call.id === search.ver)
      ? search.ver
      : undefined
  /* How the viewer's groups see the people asking: a guest there is held to the policy too. */
  const groupMembers = useMembershipsIn(managedGroups)
  const standingOf = useMemo(() => {
    const roles = new Map(groupMembers.map((row) => [`${row.groupId}/${row.playerId}`, row.role]))
    return function standingOf(groupId: GroupId, playerId: PlayerId): Standing {
      return roles.get(`${groupId}/${playerId}`) ?? 'outsider'
    }
  }, [groupMembers])
  const named = useMemo(
    () => [
      ...managed.flatMap((call) => call.applications.map((row) => row.playerId)),
      ...(search.jogador ?? []),
    ],
    [managed, search.jogador],
  )
  const people = useMemo(() => [viewerId, ...named], [viewerId, named])
  const cards = useNetworkCards(people)
  /* Who the managed calls and the address name travel beside the groups' core; a free player's face comes with their post. */
  const rows = usePlayersIn(named)
  const faces = useMemo(() => {
    const map = new Map<PlayerId, CandidateFace>(rows)
    for (const row of picked) map.set(row.player.playerId, faceOfFree(row))
    return map
  }, [rows, picked])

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

  const inbox: InboxCall[] = useMemo(
    () =>
      managed.flatMap((call) => {
        const subject = subjectOf(call, world)
        if (!subject || !isAhead(subject, now) || call.status === 'closed') return []
        return [{ call, subject, title: callTitle(intl, call, labelsOf(subject)) }]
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
  /** From inside the comparison: the panel stays. */
  function removePlayer(playerId: PlayerId) {
    const next = gathered.filter((id) => id !== playerId)
    setSearch({ jogador: next.length === 0 ? undefined : next })
  }
  function closePanel() {
    setSearch({ ver: undefined, jogador: undefined })
  }

  const feedTab = (
    <Feed
      viewer={viewer}
      myPost={myPost}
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
    calls: managed,
    world,
    cards,
    faces,
    posts: picked,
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
                <Suspense fallback={<InboxSkeleton />}>
                  <InboxTab
                    calls={inbox}
                    cards={cards}
                    faces={faces}
                    standingOf={standingOf}
                    groupId={callGroup}
                    now={now}
                    selected={search.jogador ?? []}
                    onOpenPlayer={openPlayer}
                    onTogglePlayer={togglePlayer}
                    onOpenCall={openCall}
                  />
                </Suspense>
              </TabPanel>
            </Tabs>
          ) : (
            feedTab
          )}
        </Screen>
      </div>
      {opened !== undefined && (split || sheetShown) ? (
        /* The call is read as it opens: its frame is drawn at once. */
        <Suspense fallback={<SideLoading onClose={closePanel} />}>
          <FeedCallPanel callId={opened} viewer={viewer} now={now} onClose={closePanel} />
        </Suspense>
      ) : panel !== undefined && (split || sheetShown) ? (
        <SideView
          onClose={closePanel}
          title={panel.title}
          kicker={panel.kicker}
          testId="discover-panel"
        >
          {panel.content}
        </SideView>
      ) : null}
      {split || sheetShown || gathered.length === 0 ? null : (
        <div className="bottom-over-nav fixed inset-x-4 z-30">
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

const noPlayers: readonly PlayerId[] = []

/** The organizer's tab while its first page of who is free arrives. */
function InboxSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true" data-testid="inbox-skeleton">
      <div className="h-11 rounded-md bg-surface-muted" />
      <div className="h-32 rounded-lg bg-surface-muted" />
      <div className="h-32 rounded-lg bg-surface-muted" />
    </div>
  )
}

/**
 * The organizer's tab: who asked to join their calls, and who posted that they
 * are free, a page at a time (`freePlayers`). Only who runs calls mounts it.
 */
function InboxTab({
  cards,
  faces,
  ...props
}: Omit<ComponentProps<typeof Inbox>, 'posts' | 'free' | 'players'> & {
  faces: ReadonlyMap<PlayerId, CandidateFace>
}) {
  const free = useFreePlayers()
  const rows = useMemo(() => free.pages.flatMap((page) => page.posts), [free.pages])
  const posters = useMemo(() => rows.map((row) => PlayerId.parse(row.post.personId)), [rows])
  const posterCards = useNetworkCards(posters)
  const allCards = useMemo(() => new Map([...cards, ...posterCards]), [cards, posterCards])
  const players = useMemo(() => {
    const map = new Map(faces)
    for (const row of rows) map.set(row.player.playerId, faceOfFree(row))
    return map
  }, [faces, rows])
  const posts = useMemo(() => rows.map((row) => row.post), [rows])
  /* Every page says the whole list's count; the first is always in. */
  const total = free.pages[0]?.total ?? 0
  return (
    <Inbox {...props} posts={posts} free={{ ...free, total }} cards={allCards} players={players} />
  )
}

function usePanel({
  search,
  calls,
  world,
  cards,
  faces,
  posts,
  inbox,
  viewer,
  now,
  onRemove,
}: {
  search: z.infer<typeof Search>
  /** The calls of groups the viewer answers for. */
  calls: readonly OpenCall[]
  world: ReturnType<typeof useWorld>
  cards: ReturnType<typeof useNetworkCards>
  faces: ReadonlyMap<PlayerId, CandidateFace>
  /** The open posts of who the address names. */
  posts: readonly FreePlayer[]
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
      title: callTitle(intl, call, labelsOf(subject)),
      kicker: intl.formatMessage({ id: `discover.kind.${call.kind}` }),
      content: (
        <CallDetails
          call={call}
          labels={labelsOf(subject)}
          session={subject.kind === 'session' ? subject.session : undefined}
          competition={subject.kind === 'session' ? undefined : subject.competition}
          viewer={viewer}
          now={now}
          manage={viewer.manages.has(call.groupId)}
        />
      ),
    }
  }
  if (search.jogador !== undefined) {
    const people: Person[] = search.jogador.flatMap((id) => {
      const player = faces.get(id)
      const card = cards.get(id)
      if (!player || !card) return []
      return [
        { player, card, post: posts.find((row) => PlayerId.parse(row.post.personId) === id)?.post },
      ]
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
