import {
  Instant,
  LocalDate,
  ArchivedMembership,
  calendarDay,
  derivedDates,
  wholeDayDates,
  PlayerId,
  resourceNames,
  resources,
  rowKey,
  teamPalette,
  type ResourceName,
  type Row,
} from '@repo/domain'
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
  /** Removed memberships, for putting back. Stands in for soft deletion. */
  removed: z.array(ArchivedMembership).default([]),
  /** Tombstones: what was deleted, by whom and when. The rows stay in their tables. */
  deleted: z
    .array(
      z.object({
        kind: z.enum(['session', 'competition', 'group', 'venue', 'teamDraft']),
        id: z.string(),
        by: PlayerId,
        at: Instant,
      }),
    )
    .default([]),
})

export type Deletion = z.infer<typeof Snapshot>['deleted'][number]
export type DeletionKind = Deletion['kind']

export type Db = {
  rows: <Name extends ResourceName>(name: Name) => Row<Name>[]
  get: <Name extends ResourceName>(name: Name, key: string) => Row<Name> | undefined
  put: <Name extends ResourceName>(name: Name, row: Row<Name>) => void
  remove: (name: ResourceName, key: string) => void
  wasProcessed: (commandId: string) => boolean
  markProcessed: (commandId: string) => void
  archiveMembership: (membership: ArchivedMembership) => void
  archivedMembership: (id: string) => ArchivedMembership | undefined
  /**
   * One person's archived memberships, of every group they were removed from.
   * A restored membership keeps its archived row too: its live row wins.
   */
  archivedMembershipsOf: (playerId: string) => ArchivedMembership[]
  /** Drop an archived membership: only the row upgrade does, once a Player holds it (`fold.ts`). */
  forgetArchivedMembership: (id: string) => void
  /** Every tombstone, for reads to skip what they cover. */
  deletions: () => Deletion[]
  deletion: (kind: DeletionKind, id: string) => Deletion | undefined
  markDeleted: (deletion: Deletion) => void
  unmarkDeleted: (kind: DeletionKind, id: string) => void
  /** Take in what another tab saved. Every request starts here: the tabs share one storage. */
  sync: () => void
  /** Persist the current state. Called once per successful command. */
  commit: () => void
}

/**
 * Rewrites rows of a blob saved under an older shape, so saved data survives
 * the change. A team with a bib (`kit`): its one `colour` becomes its first, a
 * team with neither takes its bib's colour, and the bib goes. Teams sit in
 * sessions, competitions and match sides, so every object with a kit is looked at.
 */
function upgraded(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(upgraded)
  if (typeof value !== 'object' || value === null) return value
  const entries = Object.entries(value).map(([key, inner]): [string, unknown] => [
    key,
    upgraded(inner),
  ])
  const row = Object.fromEntries(entries)
  /* A review with a `sessionId`: its pelada becomes what it is about. */
  if ('reviewerId' in row && 'voice' in row && typeof row.sessionId === 'string') {
    const { sessionId, ...review } = row
    return { ...review, about: { kind: 'session', sessionId } }
  }
  /* A team draft with a `sessionId`: its pelada becomes its context. */
  if ('createdBy' in row && 'teams' in row && typeof row.sessionId === 'string') {
    const { sessionId, ...draft } = row
    return { ...draft, context: { kind: 'session', sessionId } }
  }
  if (!('kit' in row)) return row
  const { kit, colour, ...rest } = row
  if (Array.isArray(rest.colours)) return rest
  if (typeof colour === 'string') return { ...rest, colours: [colour] }
  const bib = teamPalette.find((entry) => entry.name === kit)
  return bib === undefined ? rest : { ...rest, colours: [bib.colour] }
}

/**
 * A blob saved before a resource existed has no table for it: it reads as an
 * empty one, so adding a resource never throws saved data away.
 */
function withEveryTable(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || !('tables' in value)) return value
  const { tables } = value
  if (typeof tables !== 'object' || tables === null) return value
  const missing = resourceNames.filter((name) => !(name in tables))
  if (missing.length === 0) return value
  return {
    ...value,
    tables: { ...tables, ...Object.fromEntries(missing.map((name) => [name, []])) },
  }
}

/** What the upgrade below reads of a stored row, loosely: the rest is checked by the parse. */
const StoredCompetition = z.looseObject({
  id: z.string(),
  timeZone: z.string().optional(),
  startsAt: z.string().optional(),
  /** The first and last day a championship had before it started and ended at a time. */
  startsOn: z.string().optional(),
  endsOn: z.string().optional(),
})
const StoredGame = z.looseObject({
  context: z.looseObject({ competitionId: z.string().optional() }),
  scheduledAt: z.string().optional(),
  startedAt: z.string().optional(),
})

/**
 * A championship saved with `startsOn` / `endsOn` days gets 00:00 of the first
 * and 23:59 of the last, so every game it has stays inside. One saved with no
 * dates at all gets them from its games (`derivedDates`), as whole days too.
 */
function withCompetitionDates(value: unknown, today: LocalDate): unknown {
  const parsed = z
    .looseObject({
      tables: z.looseObject({ competitions: z.array(z.unknown()), matches: z.array(z.unknown()) }),
    })
    .safeParse(value)
  if (!parsed.success) return value
  const { tables } = parsed.data
  const games = tables.matches.flatMap((row) => {
    const game = StoredGame.safeParse(row)
    return game.success ? [game.data] : []
  })
  const competitions = tables.competitions.map((row) => {
    const competition = StoredCompetition.safeParse(row)
    if (!competition.success || competition.data.startsAt !== undefined) return row
    const { startsOn, endsOn, ...rest } = competition.data
    const first = LocalDate.safeParse(startsOn)
    const last = LocalDate.safeParse(endsOn)
    if (first.success && last.success) return { ...rest, ...wholeDayDates(first.data, last.data) }
    const { id, timeZone = 'America/Sao_Paulo' } = rest
    const own = games.flatMap((game) =>
      game.context.competitionId === id
        ? [
            {
              ...(game.scheduledAt === undefined
                ? {}
                : { scheduledAt: Instant.parse(game.scheduledAt) }),
              ...(game.startedAt === undefined ? {} : { startedAt: Instant.parse(game.startedAt) }),
            },
          ]
        : [],
    )
    return { ...rest, ...derivedDates(own, timeZone, today) }
  })
  return { ...parsed.data, tables: { ...tables, competitions } }
}

function deletionKey(kind: DeletionKind, id: string): string {
  return `${kind}:${id}`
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
  const removed = new Map<string, ArchivedMembership>()
  const deleted = new Map<string, Deletion>()
  /** The blob as this tab last saw it. */
  let seen: string | null = null

  /** Replace what is in memory with a blob. False if it is from another schema, or broken. */
  function read(blob: string): boolean {
    let snapshot: z.infer<typeof Snapshot>
    try {
      snapshot = Snapshot.parse(
        withCompetitionDates(
          withEveryTable(upgraded(JSON.parse(blob))),
          LocalDate.parse(calendarDay(Date.now(), 'America/Sao_Paulo')),
        ),
      )
    } catch {
      return false
    }
    for (const name of resourceNames) {
      tables[name].clear()
      fill(tables, name, snapshot.tables[name])
    }
    processed.clear()
    for (const id of snapshot.processed) processed.add(id)
    removed.clear()
    for (const membership of snapshot.removed) removed.set(membership.id, membership)
    deleted.clear()
    for (const deletion of snapshot.deleted)
      deleted.set(deletionKey(deletion.kind, deletion.id), deletion)
    return true
  }

  function commit(): void {
    if (!options.storage) return
    const blob = JSON.stringify({
      tables: Object.fromEntries(resourceNames.map((name) => [name, [...tables[name].values()]])),
      processed: [...processed],
      removed: [...removed.values()],
      deleted: [...deleted.values()],
    })
    options.storage.save(blob)
    seen = blob
  }

  /* Stored data from an older schema fails validation and is replaced by a fresh seed. */
  const stored = options.storage?.load() ?? null
  if (stored !== null && read(stored)) {
    seen = stored
  } else {
    const seed = options.seed()
    for (const name of resourceNames) fill(tables, name, seed[name])
    commit()
  }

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
    archiveMembership(membership) {
      removed.set(membership.id, membership)
    },
    archivedMembership: (id) => removed.get(id),
    forgetArchivedMembership(id) {
      removed.delete(id)
    },
    archivedMembershipsOf: (playerId) =>
      [...removed.values()].filter((membership) => membership.playerId === playerId),
    deletions: () => [...deleted.values()],
    deletion: (kind, id) => deleted.get(deletionKey(kind, id)),
    markDeleted(deletion) {
      deleted.set(deletionKey(deletion.kind, deletion.id), deletion)
    },
    unmarkDeleted(kind, id) {
      deleted.delete(deletionKey(kind, id))
    },
    sync() {
      const current = options.storage?.load() ?? null
      if (current === null || current === seen) return
      if (read(current)) seen = current
    },
    commit,
  }
}
