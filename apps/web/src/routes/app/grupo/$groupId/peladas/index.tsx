import {
  fullName,
  type GroupId,
  type Player,
  type PlayerId,
  type Rating,
  type Session,
  type SessionId,
  type VenueId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  coreSubject,
  now,
  useGroup,
  useGroupFactsPages,
  useGroupForm,
  usePlayers,
  useGroupOpenSessions,
  useStanding,
  useGroupVenues,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { normalize } from '@/lib/search'
import { NotFound } from '../../../-shared/not-found'
import { HeaderAction, Screen, Section } from '../../../-shared/screen'
import { shownScore } from '../../../-shared/skill/score-chip'
import {
  SessionsSearch,
  filtersOf,
  isFiltered,
  phaseOf,
  searchOf,
  type Filters,
  type Phase,
} from './-index/filters'
import { SessionCard } from '../-shared/session-card'
import { SessionMenu } from '../../../-shared/session-menu'
import { Toolbar } from './-index/toolbar'
import { useSessionFacts, type SessionFacts } from '../-shared/use-session-facts'
import { HistoryMore } from '../../../-shared/history-more'
import { pageHead } from '@/lib/head'
import { useVirtualList } from '../../../-shared/virtual-list'
import { lazySheet } from '@/components/ui/sheet'

/* Scheduling is a drawer of its own: loaded as its button is neared, not with the list. */
const schedule = lazySheet(() =>
  import('../../../-shared/schedule-sheet').then((module) => module.ScheduleSheet),
)

export const Route = createFileRoute('/app/grupo/$groupId/peladas/')({
  head: () => pageHead({ title: 'meta.group.sessions.title' }),
  validateSearch: SessionsSearch,
  component: SessionsScreen,
})

/** A day's card, in pixels, before it is measured. */
const cardHeight = 164

const sectionTitle = {
  upcoming: 'sessions.upcoming',
  open: 'sessions.open',
  past: 'sessions.past',
} as const satisfies Record<Phase, string>

type Row = { session: Session; facts: SessionFacts; phase: Phase }

function SessionsScreen() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const { standing } = useStanding(groupId, viewer.playerId)
  /* A group's history is for the group. */
  if (!group || standing === 'outsider') return <NotFound />
  return <Sessions groupId={group.id} />
}

function Sessions({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const { can } = useStanding(groupId, viewer.playerId)
  const { ratings } = useGroupForm(groupId)
  const factsPages = useGroupFactsPages(groupId)
  /* The days still open, from the core; the finished ones as their pages come. */
  const open = useGroupOpenSessions(groupId)
  const sessions = useMemo(() => {
    const ids = new Set(open.map((session) => session.id))
    return [
      ...open,
      ...factsPages.days.flatMap(({ session }) => (ids.has(session.id) ? [] : [session])),
    ]
  }, [open, factsPages.days])
  const facts = useSessionFacts(sessions, factsPages, ratings)
  const players = usePlayers([coreSubject(groupId)])
  const venues = useGroupVenues(groupId)
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const filters = filtersOf(search)
  const [scheduling, setScheduling] = useState(false)
  /*
   * Older days come a page at a time as the list scrolls; a search, a
   * place, "mine" or another order reads them all first, so what it shows
   * is every day that matches, not the ones read so far.
   */
  const everyDay =
    filters.query.trim() !== '' ||
    filters.venue !== undefined ||
    filters.mine ||
    filters.sort !== 'date'
  const { hasMore, loading, failed, more } = factsPages
  const ready = hasMore && !loading && !failed
  useEffect(() => {
    if (everyDay && ready) more()
  }, [everyDay, ready, more])
  function nearEnd(): void {
    if (ready) more()
  }

  const venueNames = useMemo(() => new Map(venues.map((venue) => [venue.id, venue.name])), [venues])
  /* Only the places this group has played at, most used first. */
  const playedAt = useMemo(() => {
    const uses = new Map<VenueId, number>()
    for (const session of sessions) uses.set(session.venueId, (uses.get(session.venueId) ?? 0) + 1)
    return [...uses]
      .sort((a, b) => b[1] - a[1])
      .flatMap(([id]) => {
        const name = venueNames.get(id)
        return name === undefined ? [] : [{ id, name }]
      })
  }, [sessions, venueNames])

  const haystacks = useMemo(() => {
    const texts = new Map<SessionId, string>()
    for (const session of sessions) {
      const mvp = facts.get(session.id)?.mvp
      const mvpPlayer = mvp === null || mvp === undefined ? undefined : players.get(mvp)
      texts.set(
        session.id,
        normalize(
          [
            session.name ?? '',
            venueNames.get(session.venueId) ?? '',
            format.day(session.startsAt),
            format.date(session.startsAt),
            mvpPlayer ? `${fullName(mvpPlayer)} ${mvpPlayer.nickname ?? ''}` : '',
          ].join(' '),
        ),
      )
    }
    return texts
  }, [sessions, facts, players, venueNames, format])

  const rows = useMemo(() => {
    const at = now()
    const needles = normalize(filters.query).split(/\s+/).filter(Boolean)
    const matching: Row[] = []
    for (const session of sessions) {
      const sessionFacts = facts.get(session.id)
      if (!sessionFacts) continue
      const phase = phaseOf(session, at)
      if (filters.show !== 'all' && phase !== filters.show) continue
      if (filters.venue !== undefined && session.venueId !== filters.venue) continue
      if (filters.mine && !sessionFacts.players.includes(viewer.playerId)) continue
      const haystack = haystacks.get(session.id) ?? ''
      if (!needles.every((needle) => haystack.includes(needle))) continue
      matching.push({ session, facts: sessionFacts, phase })
    }
    return sortRows(matching, filters.sort)
  }, [
    sessions,
    facts,
    haystacks,
    filters.query,
    filters.show,
    filters.venue,
    filters.mine,
    filters.sort,
    viewer.playerId,
  ])

  function change(next: Partial<Filters>): void {
    void navigate({ search: searchOf({ ...filters, ...next }), replace: true })
  }

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'sessions.title' })}
      actions={
        can('session.manage') ? (
          <HeaderAction
            icon={<Plus />}
            label={intl.formatMessage({ id: 'home.schedule' })}
            testId="sessions-schedule"
            onIntent={schedule.preload}
            onClick={() => {
              setScheduling(true)
            }}
          />
        ) : null
      }
    >
      {/* The same toolbar in every group, over whatever it holds. */}
      <Toolbar
        filters={filters}
        onChange={change}
        venues={playedAt}
        count={hasMore && !everyDay && filters.show === 'all' ? sessions.length : rows.length}
      />
      {sessions.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'sessions.empty' })}
          description={intl.formatMessage({ id: 'home.noSession.description' })}
          {...(can('session.manage')
            ? {
                action: (
                  <Button
                    data-testid="sessions-empty-schedule"
                    onPointerEnter={schedule.preload}
                    onFocus={schedule.preload}
                    onClick={() => {
                      setScheduling(true)
                    }}
                  >
                    <FormattedMessage id="home.schedule" />
                  </Button>
                ),
              }
            : {})}
        />
      ) : (
        <>
          {rows.length === 0 ? (
            <EmptyState
              title={intl.formatMessage({ id: 'sessions.noResults' })}
              description={intl.formatMessage({ id: 'sessions.noResults.description' })}
              {...(isFiltered(filters)
                ? {
                    action: (
                      <Button
                        variant="secondary"
                        data-testid="sessions-clear"
                        onClick={() => {
                          void navigate({ search: {}, replace: true })
                        }}
                      >
                        <FormattedMessage id="sessions.clear" />
                      </Button>
                    ),
                  }
                : {})}
            />
          ) : (
            <Results
              listKey={`sessions:${groupId}:${JSON.stringify(searchOf(filters))}`}
              rows={rows}
              sectioned={filters.sort === 'date'}
              players={players}
              venueNames={venueNames}
              ratings={ratings}
              manages={can('session.manage')}
              onNearEnd={nearEnd}
            />
          )}
          <HistoryMore pages={factsPages} testId="sessions" />
        </>
      )}
      {group ? (
        <schedule.Sheet group={group} open={scheduling} onOpenChange={setScheduling} />
      ) : null}
    </Screen>
  )
}

function latestFirst(a: Row, b: Row): number {
  return b.session.startsAt.localeCompare(a.session.startsAt)
}

/** Highest first; a day with nothing to compare goes last; then the latest day first. */
function sortRows(rows: Row[], sort: Filters['sort']): Row[] {
  if (sort === 'date') {
    /* By section: the next session first, then the latest of the rest. */
    const order: Record<Phase, number> = { upcoming: 0, open: 1, past: 2 }
    return rows.sort(
      (a, b) =>
        order[a.phase] - order[b.phase] ||
        (a.phase === 'upcoming'
          ? a.session.startsAt.localeCompare(b.session.startsAt)
          : latestFirst(a, b)),
    )
  }
  function value(row: Row): number | null {
    if (sort === 'level') return row.facts.level
    if (sort === 'goals') return row.phase === 'upcoming' ? null : row.facts.day.goals
    return row.facts.players.length
  }
  return rows.sort((a, b) => {
    const left = value(a)
    const right = value(b)
    if (left === null || right === null) {
      return left === right ? latestFirst(a, b) : left === null ? 1 : -1
    }
    return right - left || latestFirst(a, b)
  })
}

const gridClass = 'grid grid-cards gap-3 md:gap-4'

function Results({
  listKey,
  rows,
  sectioned,
  ...cardProps
}: {
  /** The group and the search: where each list was is kept under it. */
  listKey: string
  rows: readonly Row[]
  sectioned: boolean
} & CardProps) {
  const intl = useIntl()
  if (!sectioned) return <Cards listKey={listKey} list={rows} {...cardProps} />
  const { onNearEnd, ...rest } = cardProps
  return (['upcoming', 'open', 'past'] as const).map((phase) => {
    const list = rows.filter((row) => row.phase === phase)
    return list.length === 0 ? null : (
      <Section key={phase} title={intl.formatMessage({ id: sectionTitle[phase] })}>
        {/* Older days are past ones: only the last section's end asks for them. */}
        <Cards
          listKey={`${listKey}:${phase}`}
          list={list}
          {...rest}
          onNearEnd={phase === 'past' ? onNearEnd : undefined}
        />
      </Section>
    )
  })
}

type CardProps = {
  players: ReadonlyMap<PlayerId, Player>
  /** Whoever manages the group's peladas: each card gets a menu to delete it. */
  manages: boolean
  venueNames: ReadonlyMap<VenueId, string>
  /** Of the group's players, for the best player's score. */
  ratings: ReadonlyMap<PlayerId, Rating>
  /** The last card is drawn: older days may follow. */
  onNearEnd: (() => void) | undefined
}

/** Draws only the rows near the screen: a group plays every week for years. */
function Cards({
  listKey,
  list,
  players,
  venueNames,
  ratings,
  manages,
  onNearEnd,
}: { listKey: string; list: readonly Row[] } & CardProps) {
  const intl = useIntl()
  const format = useFormat()
  const { ref, start, end } = useVirtualList({
    count: list.length,
    estimate: cardHeight,
    cacheKey: listKey,
  })
  const atEnd = list.length > 0 && end >= list.length
  useEffect(() => {
    if (atEnd) onNearEnd?.()
  }, [atEnd, onNearEnd])
  /* The cards are made again only for a new range: the passes that settle the padding reuse them. */
  const cards = useMemo(
    () =>
      list.slice(start, end).map(({ session, facts }) => {
        const mvp = facts.mvp === null ? undefined : players.get(facts.mvp)
        return (
          <SessionCard
            key={session.id}
            session={session}
            facts={facts}
            venueName={venueNames.get(session.venueId)}
            mvp={mvp ? { player: mvp, score: shownScore(ratings.get(mvp.id)) } : undefined}
            {...(manages
              ? {
                  menu: (
                    <SessionMenu
                      session={session}
                      label={intl.formatMessage(
                        { id: 'sessions.card.more' },
                        { day: session.name ?? format.date(session.startsAt) },
                      )}
                    />
                  ),
                }
              : {})}
          />
        )
      }),
    [list, start, end, players, venueNames, ratings, manages, intl, format],
  )
  return (
    <ul ref={ref} className={gridClass}>
      {cards}
    </ul>
  )
}
