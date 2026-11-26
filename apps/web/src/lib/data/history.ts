import { type MessageKey } from '@repo/i18n'
import { useSyncExternalStore } from 'react'
import { reportFailure } from './errors'

/*
 * Undo and redo across the app: one history per tab.
 *
 * Undoing is never special. An entry holds two ordinary commands, so the API
 * checks permissions and rules both ways, and the append-only logs get one
 * more event. An undo that would overwrite someone else's later change fails,
 * says so, and leaves the history.
 *
 * Money, trust and what already reached other people are not recorded here:
 * see docs/architecture.md section 19 for the list.
 */

export type ChangeLabel = { id: MessageKey; values?: Record<string, string | number> }

export type Change = {
  label: ChangeLabel
  undo: () => Promise<boolean>
  redo: () => Promise<boolean>
  /** Also offer undo in a notice: for what takes something away. */
  announce?: boolean
}

type Entry = Change & { id: number }

export type HistoryNotice = {
  kind: 'done' | 'undone' | 'redone'
  label: ChangeLabel
  /** Grows with every notice, so the same words twice are two notices. */
  sequence: number
}

export type HistoryState = {
  /** What undo would take back. */
  undoable: ChangeLabel | undefined
  redoable: ChangeLabel | undefined
  notice: HistoryNotice | undefined
}

const limit = 100

let past: Entry[] = []
let future: Entry[] = []
let notice: HistoryNotice | undefined
let lastId = 0
let sequence = 0
let state: HistoryState = { undoable: undefined, redoable: undefined, notice: undefined }
/* One at a time: pressing Ctrl+Z three times is three undos in order. */
let running: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

function emit(): void {
  state = { undoable: past.at(-1)?.label, redoable: future.at(-1)?.label, notice }
  for (const listener of listeners) listener()
}

function notify(kind: HistoryNotice['kind'], label: ChangeLabel): void {
  sequence += 1
  notice = { kind, label, sequence }
}

/** Remember a change that was made. Returns how to forget it, should it turn out to fail. */
export function remember(change: Change): () => void {
  lastId += 1
  const entry: Entry = { ...change, id: lastId }
  past = [...past, entry].slice(-limit)
  future = []
  if (change.announce === true) notify('done', change.label)
  else notice = undefined
  emit()
  return function forget() {
    past = past.filter((row) => row.id !== entry.id)
    future = future.filter((row) => row.id !== entry.id)
    if (notice?.kind === 'done' && notice.label === change.label) notice = undefined
    emit()
  }
}

/** Remember an optimistic change at once, and forget it if the API refuses it. */
export function rememberUntilRefused(change: Change, saved: Promise<boolean>): void {
  const forget = remember(change)
  void saved.then((applied) => {
    if (!applied) forget()
  })
}

/* One that throws must not stop every undo after it. */
function inTurn(step: () => Promise<void>): void {
  running = running.then(step).catch(reportFailure)
}

export function undo(): void {
  inTurn(async () => {
    const entry = past.at(-1)
    if (!entry) return
    past = past.slice(0, -1)
    emit()
    const newest = lastId
    /* A failed undo is reported by the command, and the entry is gone: it cannot work later. */
    if (await entry.undo()) {
      /* A change made meanwhile is the new future. */
      if (lastId === newest) future = [...future, entry]
      notify('undone', entry.label)
    }
    emit()
  })
}

export function redo(): void {
  inTurn(async () => {
    const entry = future.at(-1)
    if (!entry) return
    future = future.slice(0, -1)
    emit()
    if (await entry.redo()) {
      past = [...past, entry]
      notify('redone', entry.label)
    }
    emit()
  })
}

/** Someone else is acting in this browser now: their undo is not yours. */
export function clearHistory(): void {
  past = []
  future = []
  notice = undefined
  emit()
}

export function dismissHistoryNotice(): void {
  notice = undefined
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return function unsubscribe() {
    listeners.delete(listener)
  }
}

export function useHistoryState(): HistoryState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )
}

/** Deep equality of plain values, whatever the order of their keys. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const first = Object.entries(a).filter(([, value]) => value !== undefined)
  const second = new Map(Object.entries(b).filter(([, value]) => value !== undefined))
  return (
    first.length === second.size &&
    first.every(([key, value]) => second.has(key) && sameValue(value, second.get(key)))
  )
}
