import { type GroupId, type PlayerId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Grid3x3, List, Users } from 'lucide-react'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { useSplitView } from '@/components/ui/side-panel'
import { cn } from '@/lib/cn'
import {
  useBonds,
  useGroup,
  useGroupInsights,
  useMemberships,
  usePlayers,
  useStanding,
  useTies,
  useViewer,
} from '@/lib/data'
import { pageHead } from '@/lib/head'
import { TiesSheet } from '../../../-shared/affinity/ties-sheet'
import { SearchBox } from '../../../-shared/data-table/search-box'
import { NotFound } from '../../../-shared/not-found'
import { Screen } from '../../../-shared/screen'
import { Matrix } from './-index/matrix'
import { inLevel, matches, pairsOf, peopleOf, talliesOf, type Person } from './-index/people'
import { PickSheet } from './-index/pick-sheet'
import { AffinitySearch, type Level, type View } from './-index/search'
import { AffinitySkeleton } from './-index/skeleton'
import { TieList } from './-index/tie-list'

/*
 * The whole group's affinity at once, for organizers (`ties.view`; changed
 * with `ties.edit`): every declared tie as a list, or from desktop width a
 * matrix of everyone by everyone. Ties are trust data: base register only.
 * Writes are `setTie`, in the undo history like every other edit of a tie.
 */
export const Route = createFileRoute('/app/grupo/$groupId/afinidade/')({
  validateSearch: AffinitySearch,
  head: () => pageHead({ title: 'meta.group.affinity.title' }),
  component: AffinityScreen,
})

function AffinityScreen() {
  const { groupId } = Route.useParams()
  const intl = useIntl()
  const group = useGroup(groupId)
  return (
    <Suspense
      fallback={
        <AffinitySkeleton group={group} title={intl.formatMessage({ id: 'affinity.title' })} />
      }
    >
      <Gate groupId={groupId} />
    </Suspense>
  )
}

/** Only who may see ties reaches the screen; anyone else finds nothing here. */
function Gate({ groupId }: { groupId: GroupId }) {
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  return can('ties.view') ? (
    <Affinity groupId={groupId} editable={can('ties.edit')} />
  ) : (
    <NotFound />
  )
}

const levels = [undefined, 'juntos', 'separados', 'sem'] as const satisfies readonly (
  Level | undefined
)[]

/** The rows of the matrix, fixed like the list's when the level changes or a sheet closes. */
type FrozenRows = { level: Level | undefined; version: number; ids: ReadonlySet<PlayerId> }

function Affinity({ groupId, editable }: { groupId: GroupId; editable: boolean }) {
  const intl = useIntl()
  const navigate = Route.useNavigate()
  const { nivel, ver } = Route.useSearch()
  const group = useGroup(groupId)
  /* Computed once here and passed down. */
  const insights = useGroupInsights(groupId)
  const bonds = useBonds(groupId, insights, true)
  const ties = useTies(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const split = useSplitView()
  const [query, setQuery] = useState('')
  const [tiesOf, setTiesOf] = useState<PlayerId>()
  const [picking, setPicking] = useState(false)
  /* Bumped as a sheet closes: what it added joins the list and the matrix. */
  const [version, setVersion] = useState(0)

  const people = useMemo(() => peopleOf(memberships, players), [memberships, players])
  const pairs = useMemo(() => pairsOf(ties, people), [ties, people])
  const tallies = useMemo(() => talliesOf(pairs, people), [pairs, people])

  const [frozen, setFrozen] = useState<FrozenRows>(() => ({
    level: nivel,
    version,
    ids: new Set(
      people.flatMap(({ player }) => (inLevel(nivel, player.id, tallies) ? [player.id] : [])),
    ),
  }))
  if (frozen.level !== nivel || frozen.version !== version) {
    setFrozen({
      level: nivel,
      version,
      ids: new Set(
        people.flatMap(({ player }) => (inLevel(nivel, player.id, tallies) ? [player.id] : [])),
      ),
    })
  }
  const rows = useMemo(
    () =>
      /* Kept while open; who newly belongs (a new member, an undo) joins at the end, so no row moves. */
      [
        ...people.filter((person: Person) => frozen.ids.has(person.player.id)),
        ...people.filter(
          (person: Person) =>
            !frozen.ids.has(person.player.id) && inLevel(nivel, person.player.id, tallies),
        ),
      ].filter((person) => matches(query, person)),
    [people, frozen, query, nivel, tallies],
  )

  const view: View = split && ver !== 'lista' ? 'matriz' : 'lista'
  const counts: Record<Level | 'all', number> = {
    all: pairs.length,
    juntos: tallies.together,
    separados: tallies.apart,
    sem: tallies.unset,
  }
  const chipLabels = {
    all: 'affinity.filter.all',
    juntos: 'affinity.filter.together',
    separados: 'affinity.filter.apart',
    sem: 'affinity.filter.unset',
  } as const

  /* The level asked for in the address may be past a phone's edge: bring its chip in. */
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = strip.current
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !chip) return
    const room = row.getBoundingClientRect()
    const place = chip.getBoundingClientRect()
    /* Only when it is cut off, so a press on a chip in view never moves the row. */
    if (place.left < room.left || place.right > room.right) {
      row.scrollLeft += place.left - room.left - 16
    }
  }, [nivel])

  function settle(): void {
    setVersion((previous) => previous + 1)
  }

  function pick(className: string) {
    return (
      <Button
        size="sm"
        variant="secondary"
        data-testid="affinity-pick-open"
        className={className}
        onClick={() => {
          setPicking(true)
        }}
      >
        <Users aria-hidden="true" className="size-4" />
        {intl.formatMessage({ id: 'affinity.pick' })}
      </Button>
    )
  }

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'affinity.title' })}
      back={{ to: '/app/grupo/$groupId/jogadores', params: { groupId } }}
    >
      <p className="text-sm text-text-muted">{intl.formatMessage({ id: 'affinity.intro' })}</p>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 @2xl/screen:max-w-xs">
            <SearchBox
              query={query}
              onQueryChange={setQuery}
              testId="affinity-search"
              label={intl.formatMessage({ id: 'ties.search' })}
              placeholder={intl.formatMessage({ id: 'ties.search' })}
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            {split ? (
              <Segmented
                label={intl.formatMessage({ id: 'affinity.view' })}
                value={view}
                onValueChange={(next) => {
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      ver: next === 'matriz' ? undefined : next,
                    }),
                    replace: true,
                    resetScroll: false,
                  })
                }}
                options={[
                  {
                    value: 'matriz',
                    label: intl.formatMessage({ id: 'affinity.view.matrix' }),
                    media: <Grid3x3 className="size-4" />,
                  },
                  {
                    value: 'lista',
                    label: intl.formatMessage({ id: 'affinity.view.list' }),
                    media: <List className="size-4" />,
                  },
                ]}
              />
            ) : null}
            {pick('max-md:hidden')}
          </div>
        </div>
        <div
          ref={strip}
          role="group"
          aria-label={intl.formatMessage({ id: 'affinity.filter' })}
          className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 @2xl/screen:mx-0 @2xl/screen:flex-wrap @2xl/screen:px-0"
        >
          {levels.map((level) => (
            <Chip
              key={level ?? 'all'}
              active={nivel === level}
              data-testid={`affinity-level-${level ?? 'all'}`}
              className="shrink-0"
              onClick={() => {
                void navigate({
                  search: (previous) => ({ ...previous, nivel: level }),
                  replace: true,
                  resetScroll: false,
                })
              }}
            >
              {intl.formatMessage(
                { id: chipLabels[level ?? 'all'] },
                { count: counts[level ?? 'all'] },
              )}
            </Chip>
          ))}
        </div>
      </div>
      {people.length < 2 ? (
        /* A tie needs two people: a group of one has nothing to show. */
        <EmptyState title={intl.formatMessage({ id: 'affinity.empty.few' })} />
      ) : view === 'matriz' ? (
        <Matrix
          groupId={groupId}
          rows={rows}
          columns={people}
          bonds={bonds}
          editable={editable}
          onOpenPlayer={setTiesOf}
        />
      ) : (
        <TieList
          groupId={groupId}
          people={people}
          pairs={pairs}
          tallies={tallies}
          bonds={bonds}
          level={nivel}
          query={query}
          editable={editable}
          version={version}
          onOpenPlayer={setTiesOf}
        />
      )}
      {/* On a phone the way to a pair is at the thumb, over the list. */}
      <div className={cn('bottom-over-nav sticky z-10 flex justify-center md:hidden')}>
        {pick('min-h-11 shadow-lg bg-surface')}
      </div>
      <TiesSheet
        groupId={groupId}
        playerId={tiesOf}
        source={{ kind: 'bonds', bonds }}
        onClose={() => {
          setTiesOf(undefined)
          settle()
        }}
      />
      <PickSheet
        open={picking}
        onOpenChange={(open) => {
          setPicking(open)
          if (!open) settle()
        }}
        groupId={groupId}
        people={people}
        bonds={bonds}
        editable={editable}
      />
    </Screen>
  )
}
