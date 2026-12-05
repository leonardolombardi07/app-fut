import { useSyncExternalStore } from 'react'
import { z } from 'zod'

/*
 * What a board card shows, as this person likes to read the board: a view,
 * never part of the teams, kept on this device for every board it shows.
 */

export const cardPositions = ['formation', 'main', 'none'] as const
export type CardPosition = (typeof cardPositions)[number]

const schema = z.object({
  /** The player's score. */
  score: z.boolean().catch(true),
  /** The player's photo, else their initials. */
  photo: z.boolean().catch(true),
  /** Where they stand in the team's formation (their main position off it), their main position, or nothing. */
  position: z.enum(cardPositions).catch('formation'),
  /** On the bench, not here, in two teams. */
  notes: z.boolean().catch(true),
  /** How much they played, on a board that says it (`BoardStatus.games`). */
  games: z.boolean().catch(false),
})

export type CardDisplay = z.infer<typeof schema>

export const defaultCardDisplay: CardDisplay = {
  score: true,
  photo: true,
  position: 'formation',
  notes: true,
  games: false,
}

const storageKey = 'board:cards'
const listeners = new Set<() => void>()
/* Parsed once per stored value, so the snapshot keeps its identity while nothing changes. */
let cache: { raw: string | null; value: CardDisplay } = { raw: null, value: defaultCardDisplay }

function read(): CardDisplay {
  const raw = window.localStorage.getItem(storageKey)
  if (raw === cache.raw) return cache.value
  let value = defaultCardDisplay
  if (raw !== null) {
    try {
      const parsed = schema.safeParse(JSON.parse(raw))
      if (parsed.success) value = parsed.data
    } catch {
      /* Something else wrote the key: the defaults hold. */
    }
  }
  cache = { raw, value }
  return value
}

function onServer(): CardDisplay {
  return defaultCardDisplay
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useCardDisplay(): CardDisplay {
  return useSyncExternalStore(subscribe, read, onServer)
}

export function setCardDisplay(next: CardDisplay): void {
  window.localStorage.setItem(storageKey, JSON.stringify(next))
  for (const listener of listeners) listener()
}

/**
 * How many choices differ from the defaults: what the header's button counts.
 * A choice this board does not offer is not counted.
 */
export function changedCount(display: CardDisplay, offersGames: boolean): number {
  return choices.filter(
    (key) => (key !== 'games' || offersGames) && display[key] !== defaultCardDisplay[key],
  ).length
}

const choices = [
  'score',
  'photo',
  'position',
  'notes',
  'games',
] as const satisfies readonly (keyof CardDisplay)[]

/**
 * How big a card is for what it shows (C7.2.1): the photo sets the height of
 * the name's row, and without position, score and notes the second row goes,
 * and with it the room a column needs. Classes, so they are seen by Tailwind.
 */
export type CardSize = {
  /** The card's height, also its drop shadow's. */
  height: string
  /** A column's width, also the shadow of a column in hand. */
  column: string
  /** The card that follows the pointer: the column's width less its padding. */
  ghost: string
  /** Whether the second row (position, score, notes) shows. */
  details: boolean
}

export function cardSize(display: CardDisplay): CardSize {
  const details = display.position !== 'none' || display.score || display.notes
  if (details) {
    return {
      height: display.photo ? 'h-20' : 'h-17',
      column: 'w-72',
      ghost: 'w-67',
      details,
    }
  }
  return {
    /* One row stays a thumb's height, with room for the card's two buttons. */
    height: display.photo ? 'h-12' : 'h-11',
    column: 'w-64',
    ghost: 'w-59',
    details,
  }
}
