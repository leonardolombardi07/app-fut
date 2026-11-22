import { resourceNames, resources, rowKey, type ResourceName, type Row } from '@repo/domain'
import { z } from 'zod'
import { type Seed } from './seed'

/*
 * The mock server's storage: plain maps, saved as one JSON blob. Deliberately
 * crude and NOT a reference for the real backend: no transactions, no
 * concurrency control, no indexes. See docs/architecture.md section 10.
 */

/** Where the blob is kept between page loads. Absent under Node: memory only. */
export type BlobStorage = {
  load: () => string | null
  save: (blob: string) => void
}

type Tables = { [Name in ResourceName]: Map<string, Row<Name>> }

const Snapshot = z.object({
  tables: z.object(
    Object.fromEntries(resourceNames.map((name) => [name, z.array(resources[name])])) as {
      [Name in ResourceName]: z.ZodArray<(typeof resources)[Name]>
    },
  ),
  /** Ids of commands already applied, so a retried request changes nothing. */
  processed: z.array(z.string()),
})

export type Db = {
  rows: <Name extends ResourceName>(name: Name) => Row<Name>[]
  get: <Name extends ResourceName>(name: Name, key: string) => Row<Name> | undefined
  put: <Name extends ResourceName>(name: Name, row: Row<Name>) => void
  remove: (name: ResourceName, key: string) => void
  wasProcessed: (commandId: string) => boolean
  markProcessed: (commandId: string) => void
  /** Persist the current state. Called once per successful command. */
  commit: () => void
}

function emptyTables(): Tables {
  return Object.fromEntries(resourceNames.map((name) => [name, new Map()])) as Tables
}

function fill<Name extends ResourceName>(tables: Tables, name: Name, rows: Row<Name>[]): void {
  const table = tables[name] as Map<string, Row<Name>>
  for (const row of rows) table.set(rowKey(name, row), row)
}

export function createDb(options: { seed: () => Seed; storage?: BlobStorage }): Db {
  const tables = emptyTables()
  const processed = new Set<string>()

  /* Stored data from an older schema fails validation and is replaced by a fresh seed. */
  const stored = options.storage?.load() ?? null
  let snapshot: z.infer<typeof Snapshot> | undefined
  if (stored !== null) {
    try {
      const parsed = Snapshot.safeParse(JSON.parse(stored))
      if (parsed.success) snapshot = parsed.data
    } catch {
      snapshot = undefined
    }
  }
  const source = snapshot?.tables ?? options.seed()
  for (const name of resourceNames) fill(tables, name, source[name])
  for (const id of snapshot?.processed ?? []) processed.add(id)

  function commit(): void {
    if (!options.storage) return
    options.storage.save(
      JSON.stringify({
        tables: Object.fromEntries(resourceNames.map((name) => [name, [...tables[name].values()]])),
        processed: [...processed],
      }),
    )
  }
  if (!snapshot) commit()

  return {
    rows: (name) => [...tables[name].values()],
    get: (name, key) => tables[name].get(key),
    put(name, row) {
      ;(tables[name] as Map<string, typeof row>).set(rowKey(name, row), row)
    },
    remove(name, key) {
      tables[name].delete(key)
    },
    wasProcessed: (commandId) => processed.has(commandId),
    markProcessed(commandId) {
      processed.add(commandId)
    },
    commit,
  }
}
