import { type GroupId, type PlayerId } from '@repo/domain'
import { Grid3x3, List, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { useSplitView } from '@/components/ui/side-panel'
import { cn } from '@/lib/cn'
import { useBonds, useMemberships, usePlayers, useTies, type GroupInsights } from '@/lib/data'
import { TiesSheet } from '../../affinity/lazy-ties-sheet'
import { SearchBox } from '../../data-table/search-box'
import { type AffinityView, type Level } from '../search'
import { Matrix } from './matrix'
import {
  inLevel,
  kindOf,
  kinds,
  matchesSome,
  ofKinds,
  pairsOf,
  peopleOf,
  talliesOf,
  type Kind,
  type Person,
} from './people'
import { PickSheet } from './pick-sheet'
import { TieList } from './tie-list'

/* Apart before together, as in every affinity control. */
const levels = [undefined, 'separados', 'juntos', 'sem'] as const satisfies readonly (
  Level | undefined
)[]

/** The rows of the matrix, fixed like the list's when the level changes or a sheet closes. */
type FrozenRows = { level: Level | undefined; version: number; ids: ReadonlySet<PlayerId> }

/** Ties are trust data: base register only, and `setTie` is confirmed first. */
export function AffinityTab({
  groupId,
  insights,
  editable,
  among,
  nivel,
  modo,
  onSearch,
}: {
  groupId: GroupId
  /** The screen's one read of the group's insights. */
  insights: GroupInsights
  editable: boolean
  /** The whole group when left out. */
  among: ReadonlySet<PlayerId> | undefined
  nivel: Level | undefined
  modo: AffinityView | undefined
  onSearch: (next: { nivel?: Level | undefined; modo?: AffinityView | undefined }) => void
}) {
  const intl = useIntl()
  const bonds = useBonds(groupId, insights, true)
  const ties = useTies(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const split = useSplitView()
  const [query, setQuery] = useState('')
  /* Local like the search: a narrowing for this visit, not a place to link to. */
  const [chosenKinds, setChosenKinds] = useState<ReadonlySet<Kind>>(() => new Set())
  const [tiesOf, setTiesOf] = useState<PlayerId>()
  const [picking, setPicking] = useState(false)
  /* Bumped as a sheet closes: what it added joins the list and the matrix. */
  const [version, setVersion] = useState(0)

  const people = useMemo(
    () =>
      peopleOf(
        among === undefined
          ? memberships
          : memberships.filter((membership) => among.has(membership.playerId)),
        players,
      ),
    [memberships, players, among],
  )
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
  /* The matrix's people on both axes: some word of the search names them. */
  const shown = useMemo(
    () => people.filter((person) => ofKinds(chosenKinds, person) && matchesSome(query, person)),
    [people, chosenKinds, query],
  )
  const rows = useMemo(
    () =>
      /* Kept while open; who newly belongs (a new member) joins at the end, so no row moves. */
      [
        ...shown.filter((person: Person) => frozen.ids.has(person.player.id)),
        ...shown.filter(
          (person: Person) =>
            !frozen.ids.has(person.player.id) && inLevel(nivel, person.player.id, tallies),
        ),
      ],
    [shown, frozen, nivel, tallies],
  )
  const kindCounts = useMemo(() => {
    const counts: Record<Kind, number> = { members: 0, guests: 0, organizers: 0 }
    for (const person of people) counts[kindOf(person)] += 1
    return counts
  }, [people])

  /* Asked for in the address it is drawn at any width; left out, where it fits. */
  const view: AffinityView = modo ?? (split ? 'matriz' : 'lista')
  const counts: Record<Level | 'all', number> = {
    all: pairs.length,
    juntos: tallies.together,
    separados: tallies.apart,
    sem: tallies.unset,
  }
  const kindLabels = {
    members: 'affinity.kind.members',
    guests: 'affinity.kind.guests',
    organizers: 'affinity.kind.organizers',
  } as const
  const chipLabels = {
    all: 'affinity.filter.all',
    juntos: 'affinity.filter.together',
    separados: 'affinity.filter.apart',
    sem: 'affinity.filter.unset',
  } as const

  /* The level asked for may be past a phone's edge: bring its chip in. */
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

  function toggleKind(kind: Kind): void {
    setChosenKinds((previous) => {
      const next = new Set(previous)
      if (next.has(kind)) next.delete(kind)
      else next.add(kind)
      return next
    })
  }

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
    <>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 @2xl/views:max-w-xs">
            <SearchBox
              query={query}
              onQueryChange={setQuery}
              testId="affinity-search"
              label={intl.formatMessage({ id: 'ties.search' })}
              placeholder={intl.formatMessage({ id: 'ties.search' })}
            />
          </div>
          {/* Its own 44px: beside controls, the "?" must not reach into their touch area. */}
          <span className="flex size-11 shrink-0 items-center justify-center md:size-8">
            <FieldHelp
              label={intl.formatMessage({ id: 'affinity.title' })}
              help={intl.formatMessage({ id: 'affinity.intro' })}
            />
          </span>
          <div className="ml-auto flex items-center gap-2">
            {split ? (
              <Segmented
                label={intl.formatMessage({ id: 'affinity.view' })}
                value={view}
                onValueChange={(next) => {
                  onSearch({ modo: next === 'matriz' ? undefined : next })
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
            ) : (
              /* A phone's switch is one button that shows the other view. */
              <IconButton
                label={intl.formatMessage({
                  id: view === 'matriz' ? 'affinity.view.list' : 'affinity.view.matrix',
                })}
                data-testid="affinity-view-switch"
                onClick={() => {
                  onSearch({ modo: view === 'matriz' ? undefined : 'matriz' })
                }}
              >
                {view === 'matriz' ? (
                  <List aria-hidden="true" className="size-5" />
                ) : (
                  <Grid3x3 aria-hidden="true" className="size-5" />
                )}
              </IconButton>
            )}
            {pick('max-md:hidden')}
          </div>
        </div>
        <div
          ref={strip}
          className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 @2xl/views:mx-0 @2xl/views:flex-wrap @2xl/views:px-0"
        >
          <div
            role="group"
            aria-label={intl.formatMessage({ id: 'affinity.filter' })}
            className="flex shrink-0 gap-2 @2xl/views:shrink @2xl/views:flex-wrap"
          >
            {levels.map((level) => (
              <Chip
                key={level ?? 'all'}
                active={nivel === level}
                data-testid={`affinity-level-${level ?? 'all'}`}
                className="shrink-0"
                onClick={() => {
                  onSearch({ nivel: level })
                }}
              >
                {intl.formatMessage(
                  { id: chipLabels[level ?? 'all'] },
                  { count: counts[level ?? 'all'] },
                )}
              </Chip>
            ))}
          </div>
          <span aria-hidden="true" className="w-px shrink-0 self-stretch bg-border" />
          {/* Toggles: none pressed is everyone. */}
          <div
            role="group"
            aria-label={intl.formatMessage({ id: 'affinity.kind' })}
            className="flex shrink-0 gap-2 @2xl/views:shrink @2xl/views:flex-wrap"
          >
            {kinds.map((kind) => (
              <Chip
                key={kind}
                active={chosenKinds.has(kind)}
                data-testid={`affinity-kind-${kind}`}
                className="shrink-0"
                onClick={() => {
                  toggleKind(kind)
                }}
              >
                {intl.formatMessage({ id: kindLabels[kind] }, { count: kindCounts[kind] })}
              </Chip>
            ))}
          </div>
        </div>
      </div>
      {people.length < 2 ? (
        <EmptyState title={intl.formatMessage({ id: 'affinity.empty.few' })} />
      ) : view === 'matriz' ? (
        <Matrix
          groupId={groupId}
          rows={rows}
          columns={shown}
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
          kinds={chosenKinds}
          editable={editable}
          version={version}
          onOpenPlayer={setTiesOf}
        />
      )}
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
    </>
  )
}
