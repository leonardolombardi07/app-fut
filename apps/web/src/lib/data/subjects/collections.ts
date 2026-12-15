import {
  namedResources,
  resources,
  rowKey,
  subjectContent,
  type ResourceName,
  type Row,
  type SubjectKind,
} from '@repo/domain'
import { createCollection, type Collection, type SyncConfig } from '@tanstack/react-db'
import { z } from 'zod'
import { type Device } from './device'

/** Every resource a subject or its named rows may carry. */
export const subjectResources: readonly ResourceName[] = [
  ...new Set<ResourceName>([...Object.values(subjectContent).flat(), ...namedResources]),
]

/**
 * The collections that keep a subject's version marker: those its rows may be
 * in. A marker is written in the same commit as that collection's rows, so a
 * collection whose commit waits (an optimistic transaction on it) keeps the
 * older marker, and the lowest over them is never ahead of the rows kept.
 */
export function markerHomes(kind: SubjectKind): readonly ResourceName[] {
  return [...new Set<ResourceName>([...subjectContent[kind], ...namedResources])]
}

/** What the device kept of a subject: the version it holds, read under which access and epoch. */
export const Marker = z.object({
  version: z.number().int().nonnegative(),
  access: z.string(),
  epoch: z.string(),
})
export type Marker = z.infer<typeof Marker>

/**
 * What the device kept of a subject answered missing: not there, or not this
 * reader's (never told apart), on that epoch. Kept so a screen that waits for
 * it opens with no connection as it does online; asked again when opened.
 */
export const MissingMark = z.object({ missing: z.literal(true), epoch: z.string() })
export type MissingMark = z.infer<typeof MissingMark>

const RowSubjects = z.object({ subjects: z.array(z.string()) })

/** What one collection kept, read once when the device opens. */
export type Kept = {
  rows: { key: string; subjects: string[] }[]
  markers: { subject: string; marker: Marker }[]
  missing: { subject: string; mark: MissingMark }[]
}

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
  /** Write the kept row and the subjects that hold it; `present` says whether the collection has the key. */
  put: (key: string, present: boolean, subjects: readonly string[]) => void
  /** Who holds a row that stays as it is. */
  relabel: (key: string, subjects: readonly string[]) => void
  remove: (key: string) => void
  /** Set or clear a subject's marker, or mark it missing, in this commit. */
  mark: (subject: string, marker: Marker | MissingMark | undefined) => void
  /** `true` when the rows written are visible, else a promise that resolves when they are; never rejects. */
  commit: () => true | Promise<void>
  /** What the device kept here (nothing in memory). */
  kept: () => Kept
  /**
   * The subject's marker as this tab's copy of the collection has it: a
   * follower tab receives it in the same commit as the rows it marks, so it
   * says those rows are here. `undefined` in memory, or when there is none.
   */
  marker: (subject: string) => Marker | undefined
}

/**
 * A command's own rows, written over the confirmed ones inside an optimistic
 * transaction (`outbox.ts`): call these only within `transaction.mutate`.
 */
export type Layer = {
  /** Put a whole row; `false` when it fails its schema (nothing is written). */
  put: (raw: unknown) => boolean
  remove: (key: string) => void
}

type Controls<Name extends ResourceName> = Parameters<SyncConfig<Row<Name>, string>['sync']>[0]

/*
 * A row kept on the device is not checked again when it is read back, so the
 * file follows the contract: a resource's version is derived from its schema
 * and a change to it resets that collection (its markers with it, so its
 * subjects are read whole). Never numbered by hand.
 */
function schemaVersionOf(name: ResourceName): number {
  const text = JSON.stringify(
    z.toJSONSchema(resources[name], { io: 'output', unrepresentable: 'any' }),
  )
  /* FNV-1a, 32 bits, kept positive. */
  let hash = 0x811c9dc5
  for (let at = 0; at < text.length; at += 1) {
    hash ^= text.charCodeAt(at)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 1) + 1
}

/**
 * One collection per resource, beside the old ones (`../collections.ts`)
 * until screens move over: eager, ready at once (readiness is per subject,
 * `ready.ts`), never collected, every row written whole; kept in the
 * account's file when the device keeps one.
 */
function createSubjectCollection<Name extends ResourceName>(
  name: Name,
  device: Device,
): { collection: Collection<Row<Name>, string>; feed: Feed; layer: Layer } {
  let controls: Controls<Name> | undefined
  /* The rows parsed in this answer, so `put` writes the typed value `parse` made. */
  const parsed = new Map<string, Row<Name>>()
  const sync: SyncConfig<Row<Name>, string> = {
    rowUpdateMode: 'full',
    sync(params) {
      controls = params
      params.markReady()
    },
  }
  const base = {
    id: `subject:${name}`,
    getKey: (row: Row<Name>) => rowKey(name, row),
    gcTime: 0,
    startSync: true,
    sync,
  }
  const collection =
    device.kind === 'kept'
      ? createCollection(
          device.persisted<Row<Name>, string>({
            ...base,
            persistence: device.persistence,
            schemaVersion: schemaVersionOf(name),
          }),
        )
      : createCollection<Row<Name>, string>(base)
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
    put(key, present, subjects) {
      const row = parsed.get(key)
      if (row === undefined) return
      const metadata = { subjects: [...subjects] }
      if (present) {
        live().write({ type: 'update', value: row })
        live().metadata?.row.set(key, metadata)
      } else live().write({ type: 'insert', value: row, metadata })
    },
    relabel(key, subjects) {
      live().metadata?.row.set(key, { subjects: [...subjects] })
    },
    remove(key) {
      live().write({ type: 'delete', key })
    },
    mark(subject, marker) {
      const metadata = live().metadata
      if (metadata === undefined) return
      if (marker === undefined) metadata.collection.delete(`v:${subject}`)
      else metadata.collection.set(`v:${subject}`, marker)
    },
    commit() {
      parsed.clear()
      /* Applied in order whatever the receipt says; with no abort signal it never rejects. */
      return live().commit()
    },
    marker(subject) {
      const parsed = Marker.safeParse(controls?.metadata?.collection.get(`v:${subject}`))
      return parsed.success ? parsed.data : undefined
    },
    kept() {
      const metadata = live().metadata
      if (device.kind !== 'kept' || metadata === undefined)
        return { rows: [], markers: [], missing: [] }
      const rows: Kept['rows'] = []
      for (const key of collection.keys()) {
        const held = RowSubjects.safeParse(metadata.row.get(key))
        rows.push({ key, subjects: held.success ? held.data.subjects : [] })
      }
      const markers: Kept['markers'] = []
      const missing: Kept['missing'] = []
      for (const { key, value } of metadata.collection.list('v:')) {
        const marker = Marker.safeParse(value)
        if (marker.success) markers.push({ subject: key.slice(2), marker: marker.data })
        const mark = MissingMark.safeParse(value)
        if (mark.success) missing.push({ subject: key.slice(2), mark: mark.data })
      }
      return { rows, markers, missing }
    },
  }
  const layer: Layer = {
    put(raw) {
      const result = schema.safeParse(raw)
      if (!result.success) return false
      const row = result.data
      const key = rowKey(name, row)
      if (!collection.has(key)) {
        collection.insert(row)
        return true
      }
      /* Whole, as the sync writes rows: a field the new row lacks goes. */
      collection.update(key, (draft) => {
        for (const field of Object.keys(draft)) {
          if (!Object.hasOwn(row, field)) Reflect.deleteProperty(draft, field)
        }
        Object.assign(draft, row)
      })
      return true
    },
    remove(key) {
      if (collection.has(key)) collection.delete(key)
    },
  }
  return { collection, feed, layer }
}

export type SubjectCollections = {
  [Name in ResourceName]?: Collection<Row<Name>, string>
}

type Made = {
  device: Device
  collections: SubjectCollections
  feeds: Map<ResourceName, Feed>
  layers: Map<ResourceName, Layer>
  /** How long reading back what the device kept took. */
  restoredInMs: number
}

let made: Made | undefined

/** Make the collections on the device given, once its kept rows are loaded. */
export async function openCollections(device: Device): Promise<Made> {
  if (made !== undefined) return made
  const began = performance.now()
  const collections: SubjectCollections = {}
  const feeds = new Map<ResourceName, Feed>()
  const layers = new Map<ResourceName, Layer>()
  const loading: Promise<unknown>[] = []
  for (const name of subjectResources) {
    const { collection, feed, layer } = createSubjectCollection(name, device)
    Object.assign(collections, { [name]: collection })
    feeds.set(name, feed)
    layers.set(name, layer)
    loading.push(collection.preload())
  }
  await Promise.all(loading)
  made = {
    device,
    collections,
    feeds,
    layers,
    restoredInMs: Math.round(performance.now() - began),
  }
  return made
}

/**
 * Lets the collections made on a device go, so they can be made again on
 * another: a new file whose creation could not commit is left for memory
 * before anything was read into it.
 */
export async function dropCollections(): Promise<void> {
  const dropped = made
  made = undefined
  if (dropped === undefined) return
  await Promise.all(Object.values(dropped.collections).map((collection) => collection.cleanup()))
}

/** The collections once open; none before. */
export function subjectCollections(): SubjectCollections {
  return made?.collections ?? {}
}

export function openedDevice(): { device: Device; restoredInMs: number } | undefined {
  return made === undefined ? undefined : { device: made.device, restoredInMs: made.restoredInMs }
}

export function feedOf(name: ResourceName): Feed | undefined {
  return made?.feeds.get(name)
}

export function layerOf(name: ResourceName): Layer | undefined {
  return made?.layers.get(name)
}
