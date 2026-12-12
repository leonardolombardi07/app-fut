import { rowKey, type ResourceName, type Row } from '@repo/domain'
import { type Db, type Deletion } from './db'
import { type Found } from './scoped-run'

/**
 * A read-only `Db` over the rows a driver found: the API's probes and facts
 * fetch the rows that can bear on an answer in SQL, a superset, and the same
 * code as `memoryProbes` and `memoryFacts` answers over them, so the scoped
 * runner and the whole store never answer differently by construction.
 * Writing to it is a bug.
 */
export function rowsDb(found: readonly Found[], deletions: readonly Deletion[]): Db {
  const tables = new Map<ResourceName, Map<string, Row<ResourceName>>>()
  for (const { resource, row } of found) {
    let table = tables.get(resource)
    if (table === undefined) tables.set(resource, (table = new Map<string, Row<ResourceName>>()))
    table.set(rowKey(resource, row), row)
  }
  const tombstones = new Map(deletions.map((row) => [`${row.kind}\u0000${row.id}`, row]))
  function readOnly(): never {
    throw new Error('A read-only store was written to')
  }
  return {
    rows: <Name extends ResourceName>(name: Name) =>
      [...(tables.get(name)?.values() ?? [])] as Row<Name>[],
    get: <Name extends ResourceName>(name: Name, key: string) =>
      tables.get(name)?.get(key) as Row<Name> | undefined,
    put: readOnly,
    remove: readOnly,
    wasProcessed: readOnly,
    markProcessed: readOnly,
    deletions: () => [...tombstones.values()],
    deletion: (kind, id) => tombstones.get(`${kind}\u0000${id}`),
    markDeleted: readOnly,
    unmarkDeleted: readOnly,
    sync() {
      /* Nothing to take in. */
    },
    commit: readOnly,
  }
}
