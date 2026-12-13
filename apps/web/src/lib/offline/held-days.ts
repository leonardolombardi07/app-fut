import { tell } from './link'

/*
 * The days this device holds for an account (docs/design/offline-day.md,
 * section 5): a day is held from the moment it is opened until its row says
 * it is finished. While one is held the worker keeps the day's code and the
 * faces of its players, and no release takes over while one is live.
 *
 * The list is the device's, per account, and small: it must be readable at
 * the start of every page, before any data is, so it lives in localStorage
 * (shared by the account's tabs). Where the browser has none it lasts as long
 * as the page.
 */

export type HeldDay = {
  sessionId: string
  groupId: string
  /** The match is under way: no release takes over meanwhile. */
  live: boolean
  /** The faces of its players, as the addresses the app asks for. */
  faces: string[]
}

const keyPrefix = 'offline:held:'
const memory = new Map<string, HeldDay[]>()
const listeners = new Set<() => void>()

function isHeldDay(value: unknown): value is HeldDay {
  if (typeof value !== 'object' || value === null) return false
  return (
    'sessionId' in value &&
    typeof value.sessionId === 'string' &&
    'groupId' in value &&
    typeof value.groupId === 'string' &&
    'live' in value &&
    typeof value.live === 'boolean' &&
    'faces' in value &&
    Array.isArray(value.faces) &&
    value.faces.every((face) => typeof face === 'string')
  )
}

export function heldDays(account: string): HeldDay[] {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(keyPrefix + account) ?? '[]')
    return Array.isArray(kept) ? kept.filter(isHeldDay) : []
  } catch {
    return memory.get(account) ?? []
  }
}

function write(account: string, days: HeldDay[]): void {
  memory.set(account, days)
  try {
    if (days.length === 0) window.localStorage.removeItem(keyPrefix + account)
    else window.localStorage.setItem(keyPrefix + account, JSON.stringify(days))
  } catch {
    /* No storage: the list lasts as long as the page. */
  }
  for (const listener of listeners) listener()
  tellHeld(account)
}

/** Called when the account's held days change in this tab. */
export function onHeldDays(listener: () => void): () => void {
  listeners.add(listener)
  return function stop() {
    listeners.delete(listener)
  }
}

function same(a: HeldDay, b: HeldDay): boolean {
  return (
    a.groupId === b.groupId &&
    a.live === b.live &&
    a.faces.length === b.faces.length &&
    a.faces.every((face, index) => face === b.faces[index])
  )
}

/** Hold a day, or bring what is held of it up to date. */
export function holdDay(account: string, day: HeldDay): void {
  const days = heldDays(account)
  const next = { ...day, faces: [...day.faces].sort() }
  const known = days.find((held) => held.sessionId === day.sessionId)
  if (known !== undefined && same(known, next)) return
  write(account, [...days.filter((held) => held.sessionId !== day.sessionId), next])
}

/** The day is finished, or no longer the account's to see. */
export function releaseDay(account: string, sessionId: string): void {
  const days = heldDays(account)
  if (!days.some((held) => held.sessionId === sessionId)) return
  write(
    account,
    days.filter((held) => held.sessionId !== sessionId),
  )
}

/** Whether a held day is under way. */
export function liveDayHeld(account: string): boolean {
  return heldDays(account).some((day) => day.live)
}

/**
 * Say again what the account holds: at the start of a page (the worker may be
 * new, or a face may have failed for want of a signal) and when the connection
 * returns. The worker keeps exactly these faces and lets every other go.
 */
export function tellHeld(account: string): void {
  const days = heldDays(account)
  tell({
    kind: 'held',
    account,
    day: days.length > 0,
    faces: [...new Set(days.flatMap((day) => day.faces))],
  })
}

/** Sign-out: nothing of the account stays on the device. */
export function forgetHeld(account: string): void {
  memory.delete(account)
  try {
    window.localStorage.removeItem(keyPrefix + account)
  } catch {
    /* Nothing was kept. */
  }
  for (const listener of listeners) listener()
  tell({ kind: 'forget' })
}
