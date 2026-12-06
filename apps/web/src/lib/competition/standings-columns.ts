import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import { z } from 'zod'

/*
 * Which columns a league table shows. Until someone chooses, the table's own
 * width decides (a card in a three-column grid is as narrow as a phone); once
 * they show or hide a column, that choice holds on every league table on this
 * device, until they go back to the defaults.
 */

/** In the order a league table reads in Brazil: points, games, goals, their balance, then the extras. */
export const standingsColumns = [
  'points',
  'played',
  'won',
  'drawn',
  'shootoutWon',
  'lost',
  'goalsFor',
  'goalsAgainst',
  'goalDifference',
  'rate',
  'yellows',
  'reds',
  'form',
] as const
export type StandingsColumn = (typeof standingsColumns)[number]

/**
 * From how wide a table (in CSS pixels) a column shows by default, and the
 * container class that does the same before any script runs, so nothing
 * jumps on load. `undefined`: only when chosen.
 */
const defaults: Record<StandingsColumn, { from: number; className: string } | undefined> = {
  points: { from: 0, className: '' },
  played: { from: 0, className: '' },
  goalDifference: { from: 0, className: '' },
  form: { from: 0, className: '' },
  won: { from: 448, className: 'hidden @md:table-cell' },
  drawn: { from: 448, className: 'hidden @md:table-cell' },
  lost: { from: 448, className: 'hidden @md:table-cell' },
  /* Offered only where a stage gives points for a shoot-out. */
  shootoutWon: { from: 448, className: 'hidden @md:table-cell' },
  goalsFor: { from: 576, className: 'hidden @xl:table-cell' },
  goalsAgainst: { from: 576, className: 'hidden @xl:table-cell' },
  rate: { from: 672, className: 'hidden @2xl:table-cell' },
  yellows: undefined,
  reds: undefined,
}

const Choice = z.enum(['shown', 'hidden'])
type Choice = z.infer<typeof Choice>
const Choices = z.partialRecord(z.enum(standingsColumns), Choice)
export type ColumnChoices = z.infer<typeof Choices>

const storageKey = 'table:standings:columns'
const none: ColumnChoices = {}
const listeners = new Set<() => void>()

/* Parsed once per stored value, so the snapshot stays the same object while nothing changes. */
let cache: { raw: string | null; value: ColumnChoices } = { raw: null, value: none }

function snapshot(): ColumnChoices {
  const raw = window.localStorage.getItem(storageKey)
  if (raw !== cache.raw) {
    let value = none
    try {
      const parsed = Choices.safeParse(JSON.parse(raw ?? '{}'))
      if (parsed.success) value = parsed.data
    } catch {
      /* Something else wrote the key: the defaults hold. */
    }
    cache = { raw, value }
  }
  return cache.value
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function store(choices: ColumnChoices): void {
  if (Object.keys(choices).length === 0) window.localStorage.removeItem(storageKey)
  else window.localStorage.setItem(storageKey, JSON.stringify(choices))
  for (const listener of listeners) listener()
}

function serverSnapshot(): ColumnChoices {
  return none
}

export type ColumnSettings = {
  /** Shown at the table's current width, by choice or by default. */
  shows: (column: StandingsColumn) => boolean
  /** The classes a column's cells take: a choice wins over the width. */
  className: (column: StandingsColumn) => string
  choose: (column: StandingsColumn, shown: boolean) => void
  /** Someone chose something, so going back to the defaults means something. */
  customized: boolean
  reset: () => void
}

/** The column choices of league tables, read against one table's width. */
export function useColumnSettings(box: RefObject<HTMLElement | null>): ColumnSettings {
  const choices = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const width = useWidth(box)
  function byDefault(column: StandingsColumn): boolean {
    const rule = defaults[column]
    return rule !== undefined && (width ?? 0) >= rule.from
  }
  return {
    shows(column) {
      const choice = choices[column]
      return choice === undefined ? byDefault(column) : choice === 'shown'
    },
    className(column) {
      const choice = choices[column]
      if (choice === 'shown') return ''
      if (choice === 'hidden') return 'hidden'
      return defaults[column]?.className ?? 'hidden'
    },
    choose(column, shown) {
      /* Back to what the width would show anyway: nothing left to remember. */
      const forget = shown === byDefault(column) && defaults[column] !== undefined
      const next: ColumnChoices = {}
      for (const key of standingsColumns) {
        const value = choices[key]
        if (key !== column && value !== undefined) next[key] = value
      }
      store(forget ? next : { ...next, [column]: shown ? 'shown' : 'hidden' })
    },
    customized: Object.keys(choices).length > 0,
    reset() {
      store({})
    },
  }
}

/** The width of an element, followed as it changes. `undefined` until measured. */
function useWidth(box: RefObject<HTMLElement | null>): number | undefined {
  const [width, setWidth] = useState<number>()
  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(element)
    return function stop() {
      observer.disconnect()
    }
  }, [box])
  return width
}
