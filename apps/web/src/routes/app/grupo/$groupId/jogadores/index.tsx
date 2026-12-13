import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
import { Suspense, useDeferredValue, useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { type TabItem } from '@/components/ui/tabs'
import {
  coreSubject,
  now,
  useAskGroupFormAndBonds,
  useGroup,
  useGroupForm,
  useGroupPlay,
  useMemberships,
  useNow,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { calendarDateIn, useClockZone } from '@/lib/local-time'
import { useFormat } from '@/lib/format'
import { pageHead } from '@/lib/head'
import { dot } from '@/lib/punctuation'
import { Numbers } from '../../../-shared/players/numbers'
import { Players } from '../../../-shared/players/players'
import {
  type PlayersMember,
  type PlayersPlace,
  type PlayersRouting,
} from '../../../-shared/players/scope'
import {
  PlayersSearch,
  StatsTab,
  type PlayersAddress,
  type PlayersTab,
} from '../../../-shared/players/search'
import { StatsSkeleton } from '../../../-shared/players/stats-skeleton'
import { useOverallReview } from '../../../-shared/reviews/eligibility'
import { gamesParamOf } from '../../../-shared/stats/games-filter'
import { periodOptions } from '../../../-shared/stats/period-options'
import {
  defaultPeriod,
  periodOf,
  rangeOf,
  samePeriod,
  searchOf,
  type Period,
} from '../../../-shared/stats/period'
import { allSources, sourcesOf, sourcesParams, type Sources } from '../../../-shared/stats/scope'
import { SourcesSplit } from '../../../-shared/stats/sources-split'
import { useSourcesLabel } from '../../../-shared/stats/stats-filters'
import { useAskStats, useStats } from '../../../-shared/stats/use-stats'

export const Route = createFileRoute('/app/grupo/$groupId/jogadores/')({
  head: () => pageHead({ title: 'meta.group.roster.title' }),
  validateSearch: PlayersSearch,
  component: PlayersScreen,
})

function PlayersScreen() {
  const { groupId } = Route.useParams()
  const intl = useIntl()
  const group = useGroup(groupId)
  return (
    <Suspense
      fallback={<StatsSkeleton group={group} title={intl.formatMessage({ id: 'roster.title' })} />}
    >
      <GroupPlayers groupId={groupId} />
    </Suspense>
  )
}

/**
 * The shared screen (`-shared/players`) in the group's scope (architecture.md
 * 21 "Jogadores"). Someone from outside is told none of the group's form.
 */
function GroupPlayers({ groupId }: { groupId: GroupId }) {
  const viewer = useViewer()
  const { standing, can } = useStanding(groupId, viewer.playerId)
  const { aba } = Route.useSearch()
  return standing === 'outsider' ? (
    <GroupPlayersOf groupId={groupId} member={undefined} />
  ) : (
    <>
      {/* First, so a numbers tab's statistics travel with the form and bonds below. */}
      {aba !== undefined && isStatsTab(aba) ? <StatsAhead groupId={groupId} /> : null}
      <MemberPlayers groupId={groupId} standing={standing} can={can} />
    </>
  )
}

function isStatsTab(tab: PlayersTab): tab is StatsTab {
  return StatsTab.options.some((option) => option === tab)
}

/** Asks for the statistics `GroupNumbers` reads, as it will ask them. */
function StatsAhead({ groupId }: { groupId: GroupId }): ReactNode {
  const { periodo, peladas, campeonatos, dias } = Route.useSearch()
  const period = useMemo(() => periodOf(periodo, new Date(now())), [periodo])
  const sources = useMemo(
    () => sourcesOf({ peladas, campeonatos, dias }),
    [peladas, campeonatos, dias],
  )
  useAskStats(groupId, period, sources)
  return null
}

function MemberPlayers({
  groupId,
  standing,
  can,
}: {
  groupId: GroupId
  standing: PlayersMember['standing']
  can: PlayersMember['can']
}) {
  /* Both asked at once: the form, then the bonds the review gate reads, wait for one round trip. */
  useAskGroupFormAndBonds(groupId)
  const memberships = useMemberships(groupId)
  /* Read once here and passed down. */
  const form = useGroupForm(groupId)
  /* The group's own table: an overall impression, linked to something only if the reviewer says. */
  const review = useOverallReview(groupId)
  const member = useMemo(
    (): PlayersMember => ({ groupId, insights: form, standing, can, memberships, review }),
    [groupId, form, standing, can, memberships, review],
  )
  return <GroupPlayersOf groupId={groupId} member={member} />
}

function GroupPlayersOf({
  groupId,
  member,
}: {
  groupId: GroupId
  member: PlayersMember | undefined
}) {
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const group = useGroup(groupId)
  const players = usePlayers([coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  const people = useMemo(
    () =>
      memberships.flatMap((membership) => {
        const player = players.get(membership.playerId)
        return player ? [{ player, membership }] : []
      }),
    [memberships, players],
  )
  const place: PlayersPlace = {
    scope: 'group',
    subjects: [coreSubject(groupId)],
    group,
    ownerName: group?.name ?? '',
    path: `/app/grupo/${groupId}/jogadores`,
    member,
    memberships,
    people,
  }
  function onSearch(next: Partial<PlayersAddress>): void {
    void navigate({
      search: (previous) => ({ ...previous, ...next }),
      replace: true,
      resetScroll: false,
    })
  }
  const routing: PlayersRouting = { search, onSearch }
  return (
    <Players
      place={place}
      routing={routing}
      numbers={({ tab, items }) => (
        <GroupNumbers groupId={groupId} place={place} routing={routing} tab={tab} items={items} />
      )}
    />
  )
}

/**
 * What the address asks for is drawn in the background (`useDeferredValue`)
 * while the numbers before stay, so a press on a filter answers at once.
 */
function GroupNumbers({
  groupId,
  place,
  routing,
  tab,
  items,
}: {
  groupId: GroupId
  place: PlayersPlace
  routing: PlayersRouting
  tab: PlayersTab
  items: readonly TabItem<PlayersTab>[]
}): ReactNode {
  const intl = useIntl()
  const at = useNow()
  const timeZone = useClockZone()
  const format = useFormat()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const drawn = useDeferredValue(search)
  const { periodo, peladas, campeonatos, dias } = search
  /* Stable while the address is, so the statistics are not recomputed on every render. */
  const sources = useMemo(
    () => sourcesOf({ peladas, campeonatos, dias }),
    [peladas, campeonatos, dias],
  )
  const period = useMemo(
    () => periodOf(periodo, calendarDateIn(now(), timeZone)),
    [periodo, timeZone],
  )
  const drawnPeriod = useMemo(
    () => periodOf(drawn.periodo, calendarDateIn(now(), timeZone)),
    [drawn.periodo, timeZone],
  )
  const drawnSources = useMemo(
    () => sourcesOf({ peladas: drawn.peladas, campeonatos: drawn.campeonatos, dias: drawn.dias }),
    [drawn.peladas, drawn.campeonatos, drawn.dias],
  )
  const pending =
    drawn.periodo !== periodo ||
    drawn.peladas !== peladas ||
    drawn.campeonatos !== campeonatos ||
    drawn.dias !== dias
  const { stats, allTime, years, everPlayed, options } = useStats(
    groupId,
    drawnPeriod,
    drawnSources,
  )
  const sourcesLabel = useSourcesLabel(sources, options)
  /* A group has no team size of its own: its usual court's. */
  const usualPlay = useGroupPlay(groupId)
  const teamSize = place.group === undefined ? undefined : usualPlay.playersPerTeam
  const range = useMemo(
    () =>
      rangeOf(
        drawnPeriod,
        calendarDateIn(now(), timeZone),
        firstDayOf(stats.days[0]?.startsAt ?? undefined, timeZone),
      ),
    [drawnPeriod, stats.days, timeZone],
  )

  function setFilters(next: {
    periodo?: Period
    sources?: Sources
    jogos?: string | undefined
  }): void {
    void navigate({
      search: (previous) => ({
        ...previous,
        ...(next.periodo === undefined
          ? {}
          : { periodo: searchOf(next.periodo, calendarDateIn(now(), timeZone)) }),
        ...(next.sources === undefined ? {} : sourcesParams(next.sources)),
        ...('jogos' in next ? { jogos: next.jogos } : {}),
      }),
      replace: true,
      resetScroll: false,
    })
  }

  const today = calendarDateIn(at, timeZone)
  const periods = periodOptions(intl, today, years)
  const rangeLabel =
    period.kind === 'range'
      ? intl.formatMessage(
          { id: 'stats.period.range' },
          { from: format.date(dayInstant(period.from)), to: format.date(dayInstant(period.to)) },
        )
      : undefined
  const onlyPeriod =
    periods.find((option) => samePeriod(option.period, period))?.label ?? rangeLabel ?? ''
  /* A card shared from a selection says so, or it would pass for the whole group. */
  const periodLabel = sourcesLabel === undefined ? onlyPeriod : `${onlyPeriod}${dot}${sourcesLabel}`
  /*
   * When the filters leave only one side and the period has none of it, say
   * which: "no championship" is an answer, an empty screen is a puzzle.
   */
  const emptyTitle: MessageKey =
    sources.sessions.kind === 'none' && options.competitions.length === 0
      ? 'stats.sources.competitions.none'
      : sources.competitions.kind === 'none' && options.sessions.length === 0
        ? 'stats.sources.sessions.none'
        : 'stats.period.empty'

  return (
    <Numbers
      place={place}
      routing={routing}
      tab={tab}
      items={items}
      data={{
        stats,
        days: { kind: 'served', groupId, period: drawnPeriod, sources: drawnSources },
        allTime,
        range,
        oneDay: false,
      }}
      label={periodLabel}
      filters={{
        period: {
          value: period,
          options: periods,
          label: onlyPeriod,
          fallback: defaultPeriod(today),
          onChange: (next) => {
            setFilters({ periodo: next })
          },
        },
        sources: {
          value: sources,
          options,
          onChange: (next) => {
            setFilters({ sources: next })
          },
        },
        onClear: (games) => {
          setFilters({
            periodo: defaultPeriod(today),
            sources: allSources,
            ...(games === undefined ? {} : { jogos: gamesParamOf(games) }),
          })
        },
        query: {
          ...(periodo === undefined ? {} : { periodo }),
          ...(peladas === undefined ? {} : { peladas }),
          ...(campeonatos === undefined ? {} : { campeonatos }),
          ...(dias === undefined ? {} : { dias }),
        },
      }}
      pending={pending}
      blank={
        everPlayed ? undefined : (
          <EmptyState
            title={intl.formatMessage({ id: 'stats.empty.title' })}
            description={intl.formatMessage({ id: 'stats.empty.hint' })}
          />
        )
      }
      empty={
        stats.totals.days === 0 ? (
          <EmptyState
            title={intl.formatMessage({ id: emptyTitle })}
            description={intl.formatMessage({ id: 'stats.period.empty.hint' })}
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setFilters({ periodo: { kind: 'all' }, sources: allSources })
                }}
              >
                {intl.formatMessage({ id: 'stats.period.seeAll' })}
              </Button>
            }
          />
        ) : undefined
      }
      overviewLead={<SourcesSplit stats={stats} options={options} />}
      teamSize={teamSize}
    />
  )
}

/** Noon of a calendar day, so formatting it never slips into the day before. */
function dayInstant(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

function firstDayOf(instant: string | undefined, timeZone: string): Date | undefined {
  return instant === undefined ? undefined : calendarDateIn(instant, timeZone)
}
