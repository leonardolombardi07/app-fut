import { useState, useSyncExternalStore } from 'react'
import { type z } from 'zod'

/*
 * A table's choices (rows per page, which columns show) kept on this device,
 * by table: each table key is its own entry. A stored value that no longer
 * parses, after a column was renamed, say, falls back to the default.
 */

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/**
 * One kind of choice, made once at module scope, remembered under
 * `table:<table>:<what>`. `toStored` turns a value into what `schema` reads
 * back, for values such as sets that JSON does not keep.
 */
export function rememberedChoice<Value>({
  what,
  schema,
  fallback,
  toStored,
}: {
  what: string
  schema: z.ZodType<Value>
  fallback: Value
  toStored: (value: Value) => unknown
}) {
  /* Parsed once per stored value, so the snapshot stays the same object while nothing changes. */
  const cache = new Map<string, { raw: string | null; value: Value }>()

  function read(storageKey: string): Value {
    const raw = window.localStorage.getItem(storageKey)
    const cached = cache.get(storageKey)
    if (cached?.raw === raw) return cached.value
    let value = fallback
    if (raw !== null) {
      try {
        const parsed = schema.safeParse(JSON.parse(raw))
        if (parsed.success) value = parsed.data
      } catch {
        /* Something else wrote the key: the default holds. */
      }
    }
    cache.set(storageKey, { raw, value })
    return value
  }

  /** The choice for one table. Without a table key it is plain component state. */
  return function useChoice(table: string | undefined): [Value, (next: Value) => void] {
    const storageKey = table === undefined ? undefined : `table:${table}:${what}`
    const [own, setOwn] = useState(fallback)
    const stored = useSyncExternalStore(
      subscribe,
      () => (storageKey === undefined ? fallback : read(storageKey)),
      () => fallback,
    )
    function set(next: Value): void {
      if (storageKey === undefined) {
        setOwn(next)
        return
      }
      window.localStorage.setItem(storageKey, JSON.stringify(toStored(next)))
      for (const listener of listeners) listener()
    }
    return [storageKey === undefined ? own : stored, set]
  }
}
