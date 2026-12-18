import { useSyncExternalStore } from 'react'

/*
 * Where the people waiting and the shared goalkeepers stand among the teams:
 * a view of this person on this device, kept for every board, as the zoom
 * is. The teams' own order is the board's, the same for everyone.
 *
 * Each is how many teams stand before it, plus a fraction that orders the
 * two when they share a gap: 0.25 before 0.5. A board with fewer teams puts
 * it after the last.
 */

export type SideColumn = 'waiting' | 'keepers'

export type ColumnPlaces = Readonly<Record<SideColumn, number>>

const storageKey = 'board:columns'
const listeners = new Set<() => void>()
const standard: ColumnPlaces = { waiting: 0.25, keepers: 0.5 }

function isPlace(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/* One object per stored text, so the snapshot stays the same until it changes. */
let last: { raw: string | null; places: ColumnPlaces } = { raw: null, places: standard }

function parsed(raw: string): ColumnPlaces {
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return standard
    const waiting: unknown = Reflect.get(value, 'waiting')
    const keepers: unknown = Reflect.get(value, 'keepers')
    return {
      waiting: isPlace(waiting) ? waiting : standard.waiting,
      keepers: isPlace(keepers) ? keepers : standard.keepers,
    }
  } catch {
    return standard
  }
}

function read(): ColumnPlaces {
  const raw = window.localStorage.getItem(storageKey)
  if (raw !== last.raw) last = { raw, places: raw === null ? standard : parsed(raw) }
  return last.places
}

function onServer(): ColumnPlaces {
  return standard
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useColumnPlaces(): ColumnPlaces {
  return useSyncExternalStore(subscribe, read, onServer)
}

function isSide(key: string): key is SideColumn {
  return key === 'waiting' || key === 'keepers'
}

/** The columns in board order: the teams in theirs, each side column after its count of them. */
export function columnSequence<Key extends string>(
  teamIds: readonly Key[],
  sides: readonly SideColumn[],
  places: ColumnPlaces,
): (Key | SideColumn)[] {
  const keyed: { key: Key | SideColumn; at: number }[] = teamIds.map((key, index) => ({
    key,
    at: index + 1,
  }))
  for (const side of sides) {
    const place = places[side]
    const before = Math.min(Math.floor(place), teamIds.length)
    keyed.push({ key: side, at: before + (place - Math.floor(place)) })
  }
  return keyed.sort((a, b) => a.at - b.at).map(({ key }) => key)
}

/** Keeps where the side columns stand in `sequence`, the columns in their new order. */
export function setColumnPlaces(sequence: readonly string[], places: ColumnPlaces): void {
  const next: Record<SideColumn, number> = { ...places }
  let teams = 0
  let inGap = 0
  for (const key of sequence) {
    if (isSide(key)) {
      inGap += 1
      next[key] = teams + inGap / 4
    } else {
      teams += 1
      inGap = 0
    }
  }
  if (next.waiting === standard.waiting && next.keepers === standard.keepers) {
    window.localStorage.removeItem(storageKey)
  } else {
    window.localStorage.setItem(storageKey, JSON.stringify(next))
  }
  for (const listener of listeners) listener()
}
