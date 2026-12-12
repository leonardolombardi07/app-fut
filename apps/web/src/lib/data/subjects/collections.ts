import {
  namedResources,
  resources,
  rowKey,
  subjectContent,
  type ResourceName,
  type Row,
} from '@repo/domain'
import { createCollection, type Collection, type SyncConfig } from '@tanstack/react-db'
import type { z } from 'zod'

/** Every resource a subject or its named rows may carry. */
export const subjectResources: readonly ResourceName[] = [
  ...new Set<ResourceName>([...Object.values(subjectContent).flat(), ...namedResources]),
]

/**
 * What the store does to one collection, its row type kept inside: the store
 * itself sees only keys and unparsed rows, so no cast stands between the wire
 * and a typed collection.
 */
export type Feed = {
  /** Called after every `parse` of an answer: the rows kept are written between it and `commit`. */
  begin: () => void
  /**
   * Check a row against its resource's schema and keep it for `put`: its key,
   * or `undefined` when it fails. A later row with the same key replaces it.
   */
  parse: (raw: unknown) => string | undefined
  /** Write the kept row; `present` says whether the collection already has the key. */
  put: (key: string, present: boolean) => void
  remove: (key: string) => void
  commit: () => void
}

type Controls<Name extends ResourceName> = Parameters<SyncConfig<Row<Name>, string>['sync']>[0]

/**
 * One collection per resource, beside the old ones (`../collections.ts`)
 * until screens move over: eager, ready at once (readiness is per subject,
 * `ready.ts`), never collected, every row written whole.
 */
function createSubjectCollection<Name extends ResourceName>(
  name: Name,
): { collection: Collection<Row<Name>, string>; feed: Feed } {
  let controls: Controls<Name> | undefined
  /* The rows parsed in this answer, so `put` writes the typed value `parse` made. */
  const parsed = new Map<string, Row<Name>>()
  const collection = createCollection<Row<Name>, string>({
    id: `subject:${name}`,
    getKey: (row) => rowKey(name, row),
    gcTime: 0,
    startSync: true,
    sync: {
      rowUpdateMode: 'full',
      sync(params) {
        controls = params
        params.markReady()
      },
    },
  })
  function live(): Controls<Name> {
    if (controls === undefined) throw new Error(`The ${name} collection has not started`)
    return controls
  }
  /*
   * TypeScript cannot resolve `resources[Name]` for a generic `Name` (it sees a
   * union of every schema), so the schema is widened to its own output, as
   * `queryOutput` does in `@repo/domain`. `Row<Name>` is that output.
   */
  const widened: z.ZodType = resources[name]
  const schema = widened as z.ZodType<Row<Name>>
  const feed: Feed = {
    begin() {
      live().begin()
    },
    parse(raw) {
      const result = schema.safeParse(raw)
      if (!result.success) return undefined
      const row = result.data
      const key = rowKey(name, row)
      parsed.set(key, row)
      return key
    },
    put(key, present) {
      const row = parsed.get(key)
      if (row === undefined) return
      live().write({ type: present ? 'update' : 'insert', value: row })
    },
    remove(key) {
      live().write({ type: 'delete', key })
    },
    commit() {
      parsed.clear()
      /* Applied in order whatever the receipt says; with no abort signal it never rejects. */
      void live().commit()
    },
  }
  return { collection, feed }
}

type SubjectCollections = {
  [Name in ResourceName]?: Collection<Row<Name>, string>
}

let made: { collections: SubjectCollections; feeds: Map<ResourceName, Feed> } | undefined

function make(): { collections: SubjectCollections; feeds: Map<ResourceName, Feed> } {
  const collections: SubjectCollections = {}
  const feeds = new Map<ResourceName, Feed>()
  for (const name of subjectResources) {
    const { collection, feed } = createSubjectCollection(name)
    Object.assign(collections, { [name]: collection })
    feeds.set(name, feed)
  }
  return { collections, feeds }
}

/** Browser only, made on first use. */
export function subjectCollections(): SubjectCollections {
  made ??= make()
  return made.collections
}

export function feedOf(name: ResourceName): Feed | undefined {
  made ??= make()
  return made.feeds.get(name)
}
