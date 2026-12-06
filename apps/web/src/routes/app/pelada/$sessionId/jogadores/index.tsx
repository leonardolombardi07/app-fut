import { type Membership, type ReviewAbout, type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { EmptyState } from '@/components/ui/empty-state'
import { type TabItem } from '@/components/ui/tabs'
import { useGroup, useMemberships, usePlayers, useSession, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { pageHead } from '@/lib/head'
import { dot } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { NotFound } from '../../../-shared/not-found'
import { useTableReview } from '../../../-shared/reviews/eligibility'
import { AttributeTable } from '../../../-shared/skill/attribute-table/attribute-table'
import { OverallLink } from '../../../-shared/stats/overall-link'
import { ScopedStats } from '../../../-shared/stats/scoped-stats'
import { type ScopedStatsTab } from '../../../-shared/stats/scoped-stats-tab'
import { youSubjectParam } from '../../../-shared/stats/you-picker'
import { youViewParam } from '../../../-shared/stats/you-view'
import { useSessionStats } from '../../../-shared/stats/use-subject-stats'
import { NobodyYet } from '../-shared/presence/nobody-yet'
import { SessionHub } from '../-shared/session-hub'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionDay, useSessionSquad } from '../-shared/use-session-day'
import { PlayersSearch, type PlayersView } from './-index/view'

const noMemberships: readonly Membership[] = []

export const Route = createFileRoute('/app/pelada/$sessionId/jogadores/')({
  head: () => pageHead({ title: 'meta.session.players.title' }),
  validateSearch: PlayersSearch,
  component: PlayersScreen,
})

function PlayersScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <Guarded session={session} />
}

/*
 * Who came and their numbers, in one place. The group's people get the
 * attribute table first; whoever else played gets the day's numbers only,
 * never how the group rates its people. A called-off day has no numbers.
 */
function Guarded({ session }: { session: Session }) {
  const access = useSessionAccess(session)
  if (access === 'member') return <MemberPlayers session={session} />
  if (access === 'visitor' || session.status === 'cancelled') return <NotFound />
  return <GuestPlayers session={session} />
}

function MemberPlayers({ session }: { session: Session }) {
  const intl = useIntl()
  /* The day's one read of the group's insights: the table and the header's level share it. */
  const { can, squad, insights } = useSessionDay(session)
  const memberships = useMemberships(session.groupId)
  /* Reviews from here are about this pelada, unless the reviewer says otherwise. */
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'session', sessionId: session.id }),
    [session.id],
  )
  const review = useTableReview(session.groupId, insights, about)
  const rows = useMemo(() => {
    const byPlayer = new Map(memberships.map((row) => [row.playerId, row]))
    return squad.pool.map(({ player }) => ({ player, membership: byPlayer.get(player.id) }))
  }, [memberships, squad.pool])
  const caption = intl.formatMessage({ id: 'players.title' })
  /* The table alone, named by its caption: the tab already says what it is. */
  const table =
    rows.length === 0 ? (
      <NobodyYet sessionId={session.id} />
    ) : (
      <AttributeTable
        rows={rows}
        ratings={insights.ratings}
        changes={insights.overallChanges}
        diffs={insights.attributeDiffs}
        editable={can('ratings.edit')}
        caption={caption}
        affinity={can('ties.edit') ? { insights, first: squad.poolIds } : undefined}
        review={review}
      />
    )

  return (
    <SessionHub session={session} tab="players" squad={squad}>
      {session.status === 'cancelled' ? (
        table
      ) : (
        <DayNumbers session={session} memberships={memberships} roster={table} />
      )}
    </SessionHub>
  )
}

function GuestPlayers({ session }: { session: Session }) {
  const squad = useSessionSquad(session)
  return (
    <SessionHub session={session} tab="players" squad={squad}>
      <DayNumbers session={session} memberships={noMemberships} roster={undefined} />
    </SessionHub>
  )
}

/** One pelada's numbers, after the attribute table when there is one. */
function DayNumbers({
  session,
  memberships,
  roster,
}: {
  session: Session
  /** The group's people, so the table tells members from outsiders; none for someone from outside. */
  memberships: readonly Membership[]
  /** The group's attribute table, for its people only. */
  roster: ReactNode | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const navigate = Route.useNavigate()
  const { aba, ver, jogador } = Route.useSearch()
  const group = useGroup(session.groupId)
  const viewer = useViewer()
  const players = usePlayers()
  const { stats, input } = useSessionStats(session)
  const label = `${format.shortDay(session.startsAt)}${session.name === undefined ? '' : `${dot}${session.name}`}`
  /* The table leads for the group's people; anyone else starts at the numbers. */
  const first: PlayersView = roster === undefined ? 'geral' : 'elenco'
  const shown: PlayersView =
    aba === undefined || (aba === 'elenco' && roster === undefined) ? first : aba
  const lead: { item: TabItem<'elenco'>; panel: ReactNode } | undefined =
    roster === undefined
      ? undefined
      : {
          item: {
            value: 'elenco',
            label: intl.formatMessage({ id: 'roster.view' }),
            icon: <SlideTackle className="size-4" />,
            testId: 'scoped-stats-tab-roster',
          },
          panel: roster,
        }

  return (
    <ScopedStats<'elenco'>
      stats={stats}
      input={input}
      you={{
        view: ver ?? 'resumo',
        onViewChange: (next) => {
          void navigate({
            search: (previous) => ({ ...previous, ver: youViewParam(next) }),
            replace: true,
            resetScroll: false,
          })
        },
        player: jogador,
        onPlayerChange: (next) => {
          void navigate({
            search: (previous) => ({
              ...previous,
              jogador: youSubjectParam(next, viewer.playerId),
            }),
            replace: true,
            resetScroll: false,
          })
        },
      }}
      players={players}
      memberships={memberships}
      viewerId={viewer.playerId}
      teamSize={session.playersPerTeam}
      range={undefined}
      oneDay
      tab={shown}
      onTabChange={(next: ScopedStatsTab | 'elenco') => {
        void navigate({
          /* Você's own view goes with it, for the way back. */
          search: (previous) => ({
            ...previous,
            aba: next === first ? undefined : next,
            ver: next === 'voce' ? previous.ver : undefined,
            jogador: next === 'voce' ? previous.jogador : undefined,
          }),
          replace: true,
          resetScroll: false,
        })
      }}
      origin={{
        groupName: group?.name ?? '',
        periodLabel: label,
        /* Named, as the view a link opens first depends on who opens it. */
        url: absoluteUrl(`/app/pelada/${session.id}/jogadores?aba=geral`),
      }}
      empty={
        <EmptyState
          title={intl.formatMessage({ id: 'embedded.stats.session.empty' })}
          description={intl.formatMessage({ id: 'embedded.stats.session.emptyHint' })}
        />
      }
      lead={lead}
      /* The group's Ranking geral, filtered to this pelada: once it is over and counts, for the group's people. */
      rankingsLead={
        roster === undefined || session.status !== 'finished' ? undefined : (
          <OverallLink
            groupId={session.groupId}
            search={{ peladas: session.id }}
            hintId="stats.overall.pelada"
          />
        )
      }
    />
  )
}
