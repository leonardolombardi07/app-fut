import {
  bandStarts,
  laneEdge,
  positionsOf,
  rolesOf,
  spotsOf,
  type Lineup,
  type PlayerId,
  type Position,
  type SlotRole,
  type Spot,
} from '@repo/domain'
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { PositionAbbreviation } from './position-abbreviation'

export type PitchPlace = {
  index: number
  role: SlotRole
  /** The zone's, in the free layout. */
  position: Position
  playerId: PlayerId | null
}

/*
 * By where its goal is. Lying down (`data-flat`), the one on top becomes the
 * left one. Full class names, so Tailwind can see them.
 */
const markings = {
  bottom: {
    boundary: 'inset-x-2 top-0 bottom-2',
    centre: '-top-12 left-1/2 -translate-x-1/2',
    area: 'bottom-2 left-1/5 h-1/5 w-3/5',
    goalArea: 'bottom-2 left-7/20 h-1/12 w-3/10',
    arc: 'bottom-1/5 left-1/2 mb-2 h-6 w-20 -translate-x-1/2 rounded-t-full border-b-0',
    corners: ['bottom-0 left-0', 'right-0 bottom-0'],
  },
  top: {
    boundary: 'inset-x-2 top-2 bottom-0',
    centre: '-bottom-12 left-1/2 -translate-x-1/2',
    area: 'top-2 left-1/5 h-1/5 w-3/5',
    goalArea: 'top-2 left-7/20 h-1/12 w-3/10',
    arc: 'top-1/5 left-1/2 mt-2 h-6 w-20 -translate-x-1/2 rounded-b-full border-t-0',
    corners: ['top-0 left-0', 'top-0 right-0'],
  },
} as const

const lyingDown = {
  bottom: {
    boundary: 'flat:inset-x-auto flat:inset-y-2 flat:right-2 flat:left-0',
    centre: 'flat:top-1/2 flat:left-0 flat:-translate-x-1/2 flat:-translate-y-1/2',
    area: 'flat:top-1/5 flat:right-2 flat:bottom-auto flat:left-auto flat:h-3/5 flat:w-1/5',
    goalArea: 'flat:top-7/20 flat:right-2 flat:bottom-auto flat:left-auto flat:h-3/10 flat:w-1/12',
    arc: 'flat:top-1/2 flat:right-1/5 flat:bottom-auto flat:left-auto flat:mr-2 flat:mb-0 flat:h-20 flat:w-6 flat:translate-x-0 flat:-translate-y-1/2 flat:rounded-none flat:rounded-l-full flat:border-b-2 flat:border-r-0',
    corners: ['flat:top-0 flat:right-0 flat:bottom-auto flat:left-auto', ''],
  },
  top: {
    boundary: 'flat:inset-x-auto flat:inset-y-2 flat:right-0 flat:left-2',
    centre:
      'flat:top-1/2 flat:bottom-auto flat:left-full flat:-translate-x-1/2 flat:-translate-y-1/2',
    area: 'flat:top-1/5 flat:left-2 flat:h-3/5 flat:w-1/5',
    goalArea: 'flat:top-7/20 flat:left-2 flat:h-3/10 flat:w-1/12',
    arc: 'flat:top-1/2 flat:left-1/5 flat:mt-0 flat:ml-2 flat:h-20 flat:w-6 flat:translate-x-0 flat:-translate-y-1/2 flat:rounded-none flat:rounded-r-full flat:border-t-2 flat:border-l-0',
    corners: ['', 'flat:top-auto flat:right-auto flat:bottom-0 flat:left-0'],
  },
} as const

function Markings({ goal, landscape }: { goal: 'top' | 'bottom'; landscape: boolean }) {
  const upright = markings[goal]
  const flat = landscape ? lyingDown[goal] : undefined
  function line(name: 'boundary' | 'centre' | 'area' | 'goalArea' | 'arc', extra?: string) {
    return (
      <span
        className={cn('absolute border-2 border-pitch-line', extra, upright[name], flat?.[name])}
      />
    )
  }
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {line('boundary')}
      {line('centre', 'size-24 rounded-full')}
      {line('area')}
      {line('goalArea')}
      {line('arc')}
      {upright.corners.map((corner, index) => (
        <span key={corner} className={cn('absolute size-4', corner, flat?.corners[index])}>
          <span className="absolute inset-1 rounded-full border-2 border-pitch-line" />
        </span>
      ))}
    </span>
  )
}

/** As custom properties its `spot-*` class reads. */
function useSpot<Element extends HTMLElement>(spot: Partial<Spot>) {
  const ref = useRef<Element>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    if (spot.x !== undefined) element.style.setProperty('--spot-x', String(spot.x))
    if (spot.y !== undefined) element.style.setProperty('--spot-y', String(spot.y))
  }, [spot.x, spot.y])
  return ref
}

function Placed({
  spot,
  flipped,
  landscape,
  children,
}: {
  spot: Spot
  flipped: boolean
  landscape: boolean
  children: ReactNode
}) {
  const ref = useSpot<HTMLLIElement>(spot)
  return (
    <li
      ref={ref}
      className={cn(
        'spot-at flex w-20 justify-center @lg:w-24',
        landscape && 'flat:w-16',
        flipped && 'spot-flipped',
        landscape && (flipped ? 'flat:spot-lying-flipped' : 'flat:spot-lying'),
      )}
    >
      {children}
    </li>
  )
}

function BandEdge({ y }: { y: number }) {
  const ref = useSpot<HTMLSpanElement>({ y })
  return <span ref={ref} className="band-edge border-t border-dashed border-pitch-line" />
}

function LaneEdge({ x }: { x: number }) {
  const ref = useSpot<HTMLSpanElement>({ x })
  return <span ref={ref} className="lane-edge border-l border-dashed border-pitch-line" />
}

/* One row per band, from the back. */
const zoneRows: readonly (readonly Position[])[] = [
  ['leftBack', 'centreBack', 'rightBack'],
  ['leftMidfielder', 'defensiveMidfielder', 'rightMidfielder'],
  ['leftMidfielder', 'centralMidfielder', 'rightMidfielder'],
  ['leftWinger', 'attackingMidfielder', 'rightWinger'],
  ['leftWinger', 'striker', 'rightWinger'],
]

const zoneLabels: readonly { spot: Spot; position: Position }[] = zoneRows.flatMap((row, band) => {
  const from = bandStarts[band] ?? 0
  const to = bandStarts[band + 1] ?? 100
  const y = Math.round((from + to) / 2)
  return row.map((position, lane) => ({
    spot: { x: [laneEdge / 2, 50, 100 - laneEdge / 2][lane] ?? 50, y },
    position,
  }))
})

function ZoneLabel({ spot, position }: { spot: Spot; position: Position }) {
  const ref = useSpot<HTMLSpanElement>(spot)
  return (
    <span ref={ref} className="spot-at text-xs font-bold opacity-60">
      <PositionAbbreviation position={position} look="plain" within="control" />
    </span>
  )
}

function Zones() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {bandStarts.map((y) => (
        <BandEdge key={y} y={y} />
      ))}
      <LaneEdge x={laneEdge} />
      <LaneEdge x={100 - laneEdge} />
      {zoneLabels.map(({ spot, position }) => (
        <ZoneLabel key={`${String(spot.x)}-${String(spot.y)}`} spot={spot} position={position} />
      ))}
    </span>
  )
}

/**
 * A row per line of the formation; once the lineup has spots, or with `free`,
 * each place stands at its spot instead. The team attacks upwards; `flipped`
 * turns it to face another below it. The DOM order is the reading order.
 */
export function Pitch({
  lineup,
  renderPlace,
  flipped = false,
  landscape = false,
  free = false,
  zones = false,
  areaRef,
  moving,
  onAreaClick,
  className,
}: {
  lineup: Lineup
  renderPlace: (place: PitchPlace) => ReactNode
  flipped?: boolean
  landscape?: boolean
  free?: boolean
  /** Upright only. */
  zones?: boolean
  /** The box spots are measured in. */
  areaRef?: (element: HTMLElement | null) => void
  /** A place shown at another spot for now, as while arrow keys move someone. */
  moving?: { index: number; spot: Spot } | undefined
  /** A tap on the grass between places. */
  onAreaClick?: ((point: { x: number; y: number }) => void) | undefined
  className?: string
}) {
  const placed = free || lineup.spots !== undefined
  const places = useMemo(() => {
    const roles = rolesOf(lineup.formation)
    const positions = positionsOf(lineup)
    return lineup.slots.map((playerId, index): PitchPlace => ({
      index,
      role: roles[index] ?? 'CM',
      position: positions[index] ?? 'centralMidfielder',
      playerId,
    }))
  }, [lineup])
  const spots = useMemo(() => spotsOf(lineup), [lineup])
  const rows = useMemo(() => {
    const goal = places.slice(0, 1)
    const lines: PitchPlace[][] = []
    let from = 1
    for (const count of lineup.formation) {
      lines.push(places.slice(from, from + count))
      from += count
    }
    /* Facing down the goal is on top and left and right swap; facing up the front line is on top. */
    return flipped ? [goal, ...lines].map((row) => [...row].reverse()) : [goal, ...lines].reverse()
  }, [places, lineup.formation, flipped])

  if (placed) {
    return (
      <div
        data-flat={landscape ? '' : undefined}
        onClick={(event) => {
          /* Only the grass itself: a place handles its own taps. */
          if (event.target instanceof Element && event.target.closest('li') === null) {
            onAreaClick?.({ x: event.clientX, y: event.clientY })
          }
        }}
        className={cn(
          'pitch-grass relative isolate min-h-128 min-w-0 overflow-hidden text-on-pitch',
          landscape && 'flat:pitch-sideways flat:flex-1',
          className,
        )}
      >
        {/* A tap on the grass is a pointer shortcut only: the keyboard moves the selected player with its arrows. */}
        <Markings goal={flipped ? 'top' : 'bottom'} landscape={landscape} />
        <div
          ref={areaRef}
          className={cn(
            'absolute inset-x-10 top-12 bottom-12',
            landscape && 'flat:inset-x-5 flat:inset-y-8',
          )}
        >
          {zones && !flipped && !landscape ? <Zones /> : null}
          <ul>
            {places.map((place) => (
              <Placed
                key={place.playerId ?? `free-${String(place.index)}`}
                spot={
                  moving?.index === place.index
                    ? moving.spot
                    : (spots[place.index] ?? { x: 50, y: 50 })
                }
                flipped={flipped}
                landscape={landscape}
              >
                {renderPlace(place)}
              </Placed>
            ))}
          </ul>
        </div>
      </div>
    )
  }

  return (
    <div
      data-flat={landscape ? '' : undefined}
      className={cn(
        'pitch-grass relative isolate flex min-h-104 min-w-0 flex-col justify-around gap-2 overflow-hidden px-3 py-4 text-on-pitch',
        landscape &&
          'flat:pitch-sideways flat:min-h-128 flat:flex-1 flat:flex-row flat:px-4 flat:py-3',
        className,
      )}
    >
      <Markings goal={flipped ? 'top' : 'bottom'} landscape={landscape} />
      {rows.map((row) => (
        <ul
          key={row[0]?.index ?? -1}
          className={cn(
            'flex min-w-0 justify-around gap-1',
            /* Lying down, a team's left is at the top facing right and at the bottom facing left. */
            landscape && 'flat:flex-1 flat:flex-col-reverse',
          )}
        >
          {row.map((place) => (
            <li
              key={place.index}
              className={cn('flex min-w-0 flex-1 justify-center', landscape && 'flat:flex-none')}
            >
              {renderPlace(place)}
            </li>
          ))}
        </ul>
      ))}
    </div>
  )
}
