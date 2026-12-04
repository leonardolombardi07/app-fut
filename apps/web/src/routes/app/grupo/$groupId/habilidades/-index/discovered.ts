import { type GroupId, type PlayerId } from '@repo/domain'
import { useSyncExternalStore } from 'react'
import { z } from 'zod'

/*
 * Which cards a viewer has turned over, kept on this device only: it is a
 * game, not a fact about the group, so it is never sent anywhere. Each group
 * and viewer has their own collection.
 */

const Stored = z.array(z.string())

const listeners = new Set<() => void>()
const none: ReadonlySet<string> = new Set()
/* Parsed once per stored value, so the snapshot stays the same object while nothing changes. */
const cache = new Map<string, { raw: string | null; value: ReadonlySet<string> }>()

function storageKey(groupId: GroupId, viewerId: PlayerId): string {
  return `abilities:${groupId}:${viewerId}:discovered`
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function read(key: string): ReadonlySet<string> {
  const raw = window.localStorage.getItem(key)
  const cached = cache.get(key)
  if (cached?.raw === raw) return cached.value
  let value = none
  if (raw !== null) {
    try {
      const parsed = Stored.safeParse(JSON.parse(raw))
      if (parsed.success) value = new Set(parsed.data)
    } catch {
      /* Something else wrote the key: the collection starts over. */
    }
  }
  cache.set(key, { raw, value })
  return value
}

function write(key: string, value: ReadonlySet<string>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify([...value]))
  } catch {
    /* Private mode or a full store: the game goes on without remembering. */
  }
  for (const listener of listeners) listener()
}

function serverSnapshot(): ReadonlySet<string> {
  return none
}

export type Collection = {
  discovered: ReadonlySet<string>
  /** Marks cards as turned over; those already are stay so. */
  discover: (keys: readonly string[]) => void
  /** Turns every card face down again. */
  restart: () => void
}

/** The viewer's collection in one group, on this device. */
export function useDiscovered(groupId: GroupId, viewerId: PlayerId): Collection {
  const key = storageKey(groupId, viewerId)
  const discovered = useSyncExternalStore(subscribe, () => read(key), serverSnapshot)
  return {
    discovered,
    discover(keys) {
      const current = read(key)
      if (keys.every((one) => current.has(one))) return
      write(key, new Set([...current, ...keys]))
    },
    restart() {
      write(key, none)
    },
  }
}
