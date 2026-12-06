import {
  fullName,
  type Competition,
  type CompetitionId,
  type GameFormat,
  type GroupId,
  type SeriesId,
  type VenueId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  useGroup,
  useGroupCompetitions,
  useGroupSeries,
  usePlayers,
  useStanding,
  useVenues,
  useViewer,
} from '@/lib/data'
import { normalize } from '@/lib/search'
import { NotFound } from '../../../-shared/not-found'
import { HeaderAction, Screen, Section } from '../../../-shared/screen'
import { CompetitionCard } from '../-shared/competition-card'
import { CompetitionMenu } from '../../../-shared/competition-menu'
import { CompetitionsSearch, filtersOf, isFiltered, searchOf, type Filters } from './-index/filters'
import { Toolbar } from './-index/toolbar'
import {
  useCompetitionFacts,
  type CompetitionFacts,
  type Phase,
} from '../-shared/use-competition-facts'
import { pageHead } from '@/lib/head'
import { useVirtualList } from '../../../-shared/virtual-list'
import { lazySheet } from '@/components/ui/sheet'
import { competitionTeamName } from '@/lib/team-label'

/* A new championship is a drawer with the format builder: loaded as its button is neared. */
const newChampionship = lazySheet(() =>
  import('../../../campeonatos/-shared/new-championship-sheet').then(
    (module) => module.NewChampionshipSheet,
  ),
)

export const Route = createFileRoute('/app/grupo/$groupId/campeonatos/')({
  head: () => pageHead({ title: 'meta.group.competitions.title' }),
  validateSearch: CompetitionsSearch,
  component: CompetitionsScreen,
})

/** A championship's card, in pixels, before it is measured. */
const cardHeight = 196

/* What is being played comes first: it is what people open the list for. */
const phases = ['running', 'upcoming', 'finished'] as const satisfies readonly Phase[]

const sectionTitle = {
  running: 'competitions.running',
  upcoming: 'competitions.upcoming',
  finished: 'competitions.finished',
} as const satisfies Record<Phase, string>

type Row = { competition: Competition; facts: CompetitionFacts }

/** The championships one group runs: what is being played, what is coming, and the history. */
function CompetitionsScreen() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const { standing } = useStanding(groupId, viewer.playerId)
  /* A group's championships are for the group; the public page is for everyone else. */
  if (!group || standing === 'outsider') return <NotFound />
  return <Competitions groupId={group.id} />
}

function Competitions({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const { can } = useStanding(groupId, viewer.playerId)
  const competitions = useGroupCompetitions(groupId)
  const seriesList = useGroupSeries(groupId)
  const facts = useCompetitionFacts(competitions)
  const [creating, setCreating] = useState(false)
  /* What a new championship can start from: the latest first, by their first game. */
  const newestFirst = useMemo(
    () =>
      [...competitions].sort((a, b) =>
        (facts.get(b.id)?.span?.from ?? '').localeCompare(facts.get(a.id)?.span?.from ?? ''),
      ),
    [competitions, facts],
  )
  const players = usePlayers()
  const venues = useVenues()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const filters = filtersOf(search)

  const venueNames = useMemo(() => new Map(venues.map((venue) => [venue.id, venue.name])), [venues])
  const seriesNames = useMemo(
    () => new Map(seriesList.map((series) => [series.id, series.name])),
    [seriesList],
  )
  /* Only the places this group's championships are at, most used first. */
  const playedAt = useMemo(() => {
    const uses = new Map<VenueId, number>()
    for (const competition of competitions) {
      if (competition.venueId === undefined) continue
      uses.set(competition.venueId, (uses.get(competition.venueId) ?? 0) + 1)
    }
    return [...uses]
      .sort((a, b) => b[1] - a[1])
      .flatMap(([id]) => {
        const name = venueNames.get(id)
        return name === undefined ? [] : [{ id, name }]
      })
  }, [competitions, venueNames])
  const formats = useMemo(() => {
    const seen = new Set<GameFormat>(competitions.map((competition) => competition.format))
    return [...seen]
  }, [competitions])

  /* What a search reads for each championship: its name, place, format, teams and their players. */
  const haystacks = useMemo(() => {
    const texts = new Map<CompetitionId, string>()
    for (const competition of competitions) {
      const people = [...(facts.get(competition.id)?.players ?? [])].flatMap((playerId) => {
        const player = players.get(playerId)
        return player ? [fullName(player), player.nickname ?? ''] : []
      })
      texts.set(
        competition.id,
        normalize(
          [
            competition.name,
            competition.venueId === undefined ? '' : (venueNames.get(competition.venueId) ?? ''),
            competition.series === undefined
              ? ''
              : (seriesNames.get(competition.series.seriesId) ?? ''),
            intl.formatMessage({ id: `format.${competition.format}` }),
            ...competition.teams.map((team) => competitionTeamName(intl, competition, team)),
            ...people,
          ].join(' '),
        ),
      )
    }
    return texts
  }, [competitions, facts, players, venueNames, seriesNames, intl])

  const rows = useMemo(() => {
    const needles = normalize(filters.query).split(/\s+/).filter(Boolean)
    const matching: Row[] = []
    for (const competition of competitions) {
      const competitionFacts = facts.get(competition.id)
      if (!competitionFacts) continue
      if (filters.show !== 'all' && competitionFacts.phase !== filters.show) continue
      if (filters.venue !== undefined && competition.venueId !== filters.venue) continue
      if (filters.format !== undefined && competition.format !== filters.format) continue
      if (filters.mine && !competitionFacts.players.has(viewer.playerId)) continue
      const haystack = haystacks.get(competition.id) ?? ''
      if (!needles.every((needle) => haystack.includes(needle))) continue
      matching.push({ competition, facts: competitionFacts })
    }
    return sortRows(matching, filters.sort)
  }, [
    competitions,
    facts,
    haystacks,
    filters.query,
    filters.show,
    filters.venue,
    filters.format,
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
      title={intl.formatMessage({ id: 'competitions.title' })}
      actions={
        can('competition.manage') ? (
          <>
            <HeaderAction
              icon={<Plus />}
              label={intl.formatMessage({ id: 'competitions.new' })}
              testId="competition-new"
              onIntent={newChampionship.preload}
              onClick={() => {
                setCreating(true)
              }}
            />
            {group ? (
              <newChampionship.Sheet
                group={group}
                past={newestFirst}
                open={creating}
                onOpenChange={setCreating}
              />
            ) : null}
          </>
        ) : null
      }
    >
      {/* The same toolbar in every group, over whatever it holds: an empty one offers the first championship. */}
      <Toolbar
        filters={filters}
        onChange={change}
        venues={playedAt}
        formats={formats}
        count={rows.length}
      />
      {competitions.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'competitions.empty.title' })}
          description={intl.formatMessage({ id: 'competitions.empty.description' })}
          {...(can('competition.manage')
            ? {
                action: (
                  <Button
                    data-testid="competitions-empty-new"
                    onPointerEnter={newChampionship.preload}
                    onFocus={newChampionship.preload}
                    onClick={() => {
                      setCreating(true)
                    }}
                  >
                    <FormattedMessage id="competitions.new" />
                  </Button>
                ),
              }
            : {})}
        />
      ) : (
        <>
          {rows.length === 0 ? (
            <EmptyState
              title={intl.formatMessage({ id: 'competitions.noResults' })}
              description={intl.formatMessage({ id: 'sessions.noResults.description' })}
              {...(isFiltered(filters)
                ? {
                    action: (
                      <Button
                        variant="secondary"
                        data-testid="competitions-clear"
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
              listKey={`competitions:${groupId}:${JSON.stringify(searchOf(filters))}`}
              rows={rows}
              sectioned={filters.sort === 'date'}
              venueNames={venueNames}
              seriesNames={seriesNames}
              groupId={groupId}
              manages={can('competition.manage')}
            />
          )}
        </>
      )}
    </Screen>
  )
}

/** The latest day with a game first; one with no dated game goes last. */
function latestFirst(a: Row, b: Row): number {
  const left = a.facts.span?.to
  const right = b.facts.span?.to
  if (left === undefined || right === undefined) {
    return left === right
      ? a.competition.name.localeCompare(b.competition.name)
      : left === undefined
        ? 1
        : -1
  }
  return right.localeCompare(left)
}

/** The soonest first; one with no dated game goes last. */
function soonestFirst(a: Row, b: Row): number {
  const left = a.facts.next ?? a.facts.span?.from
  const right = b.facts.next ?? b.facts.span?.from
  if (left === undefined || right === undefined) {
    return left === right
      ? a.competition.name.localeCompare(b.competition.name)
      : left === undefined
        ? 1
        : -1
  }
  return left.localeCompare(right)
}

function sortRows(rows: Row[], sort: Filters['sort']): Row[] {
  if (sort === 'date') {
    /* By section: the next game first while it is on, the latest finish for the history. */
    const order: Record<Phase, number> = { running: 0, upcoming: 1, finished: 2 }
    return rows.sort(
      (a, b) =>
        order[a.facts.phase] - order[b.facts.phase] ||
        (a.facts.phase === 'finished' ? latestFirst(a, b) : soonestFirst(a, b)),
    )
  }
  if (sort === 'name') {
    return rows.sort((a, b) => a.competition.name.localeCompare(b.competition.name))
  }
  if (sort === 'teams') {
    return rows.sort(
      (a, b) => b.competition.teams.length - a.competition.teams.length || latestFirst(a, b),
    )
  }
  /* Furthest along first; one with no games yet goes last. */
  function share(row: Row): number {
    return row.facts.games === 0 ? -1 : row.facts.played / row.facts.games
  }
  return rows.sort((a, b) => share(b) - share(a) || latestFirst(a, b))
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
  return phases.map((phase) => {
    const list = rows.filter((row) => row.facts.phase === phase)
    return list.length === 0 ? null : (
      <Section key={phase} title={intl.formatMessage({ id: sectionTitle[phase] })}>
        <Cards listKey={`${listKey}:${phase}`} list={list} {...cardProps} />
      </Section>
    )
  })
}

type CardProps = {
  groupId: GroupId
  /** The group's organizers: each card gets a menu to delete it. */
  manages: boolean
  venueNames: ReadonlyMap<VenueId, string>
  seriesNames: ReadonlyMap<SeriesId, string>
}

/** A grid of championships that draws only the rows near the screen. */
function Cards({
  listKey,
  list,
  venueNames,
  seriesNames,
  groupId,
  manages,
}: { listKey: string; list: readonly Row[] } & CardProps) {
  const intl = useIntl()
  const { ref, start, end } = useVirtualList({
    count: list.length,
    estimate: cardHeight,
    cacheKey: listKey,
  })
  /* The cards are made again only for a new range: the passes that settle the padding reuse them. */
  const cards = useMemo(
    () =>
      list.slice(start, end).map(({ competition, facts }) => (
        <CompetitionCard
          key={competition.id}
          competition={competition}
          facts={facts}
          venueName={
            competition.venueId === undefined ? undefined : venueNames.get(competition.venueId)
          }
          seriesName={
            competition.series === undefined
              ? undefined
              : seriesNames.get(competition.series.seriesId)
          }
          {...(manages
            ? {
                menu: (
                  <CompetitionMenu
                    competition={competition}
                    groupId={groupId}
                    label={intl.formatMessage(
                      { id: 'competitions.card.more' },
                      { name: competition.name },
                    )}
                  />
                ),
              }
            : {})}
        />
      )),
    [list, start, end, venueNames, seriesNames, groupId, manages, intl],
  )
  return (
    <ul ref={ref} className={gridClass}>
      {cards}
    </ul>
  )
}
