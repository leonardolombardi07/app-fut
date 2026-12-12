import { type ResourceName, type Row } from '@repo/domain'
import { memoryFacts, rowsDb, type FactAnswer, type FactAsk } from '@repo/mocks'
import { load, type Loaded, type Read } from './scoped-load'
import { type Queryable } from './sql'
import { pgArray } from './typed-store'

/*
 * The facts of `@repo/rules` for the scoped runner (C22.8 part 2, decision
 * 15; docs/design/notes/w25-handlers-move.md section 8, "Facts"). Each reads
 * in SQL the rows its rule reads, and the same code as `memoryFacts` (the
 * domain's `trustProfileOf`, `networkCardOf`) answers over them alone: the
 * trust arithmetic is never written twice.
 */

function among(resources: readonly ResourceName[], condition: string) {
  const set = new Set<ResourceName>(resources)
  return (resource: ResourceName) => (set.has(resource) ? condition : null)
}

function answerOver(read: Read) {
  return memoryFacts(rowsDb(read.found, read.deletions))
}

function both(first: Read, second: Read): Read {
  return {
    found: [...first.found, ...second.found],
    deletions: [...first.deletions, ...second.deletions],
  }
}

export async function sqlFact(db: Queryable, loaded: Loaded, ask: FactAsk): Promise<FactAnswer> {
  switch (ask.name) {
    case 'trustProfile': {
      /* The group's days, games, tallies, presence, vouches and money, and the Person behind the Player. */
      const group = await load(
        db,
        loaded,
        among(
          ['sessions', 'matches', 'matchEvents', 'tallies', 'attendances', 'vouches', 'ledger'],
          'scope = $1',
        ),
        [`g:${ask.groupId}`],
        true,
      )
      const personId = ask.player.personId
      const person =
        personId === undefined
          ? { found: [], deletions: [] }
          : await load(db, loaded, among(['people'], 'key = $1'), [personId], true)
      return {
        name: ask.name,
        value: answerOver(both(group, person)).trustProfile(ask.groupId, ask.player),
      }
    }
    case 'attendees': {
      const read = await load(
        db,
        loaded,
        among(['sessions', 'attendances'], 'scope = $1'),
        [`g:${ask.groupId}`],
        true,
      )
      return { name: ask.name, value: [...answerOver(read).attendees(ask.groupId)] }
    }
    case 'networkCard': {
      /* Who they are (a Person and their Players, or one Player and its Person), then their own rows only. */
      const who = await load(
        db,
        loaded,
        (resource) =>
          resource === 'people'
            ? 'key = $1'
            : resource === 'players'
              ? `key = $1 OR body->>'personId' = $1`
              : null,
        [ask.id],
        true,
      )
      const ids = new Set<string>([ask.id])
      const linked = new Set<string>()
      for (const found of who.found) {
        if (found.resource !== 'players') continue
        const player = found.row as { id: string; personId?: string }
        ids.add(player.id)
        if (player.personId !== undefined) linked.add(player.personId)
      }
      const own = await load(
        db,
        loaded,
        (resource) =>
          resource === 'attendances' || resource === 'vouches'
            ? 'player_id = ANY($1::text[])'
            : resource === 'people'
              ? 'key = ANY($2::text[])'
              : null,
        [pgArray([...ids]), pgArray([...linked])],
        true,
      )
      const days = new Set<string>()
      for (const found of own.found) {
        if (found.resource === 'attendances')
          days.add((found.row as { sessionId: string }).sessionId)
      }
      const sessions = await load(
        db,
        loaded,
        among(['sessions'], 'key = ANY($1::text[])'),
        [pgArray([...days])],
        true,
      )
      return {
        name: ask.name,
        value: answerOver(both(both(who, own), sessions)).networkCard(ask.id, ask.at),
      }
    }
  }
}

/** The live rows of `resources` the run holds in `scope`, as a load with `live` reads them. */
function heldIn(loaded: Loaded, resources: readonly ResourceName[], scope: string): Read {
  const read: Read = { found: [], deletions: [] }
  for (const resource of resources) {
    for (const entry of loaded.get(resource)?.values() ?? []) {
      if (entry.row === undefined || entry.scope !== scope) continue
      read.found.push({ resource, row: entry.row as Row<ResourceName> })
      if (entry.deletion !== undefined) read.deletions.push(entry.deletion)
    }
  }
  return read
}

/**
 * A fact over a group's own rows when the run already read that group whole
 * (`isWhole`): the same answer, from the rows held, with no statement. Any
 * other fact, or one whose rows are not all held, is `undefined` (asked in
 * SQL).
 */
export function heldFact(
  loaded: Loaded,
  isWhole: (scope: string) => boolean,
  ask: FactAsk,
): FactAnswer | undefined {
  const scope = 'groupId' in ask ? `g:${ask.groupId}` : undefined
  if (scope === undefined || !isWhole(scope)) return undefined
  switch (ask.name) {
    case 'attendees':
      return {
        name: ask.name,
        value: [
          ...answerOver(heldIn(loaded, ['sessions', 'attendances'], scope)).attendees(ask.groupId),
        ],
      }
    case 'trustProfile': {
      const group = heldIn(
        loaded,
        ['sessions', 'matches', 'matchEvents', 'tallies', 'attendances', 'vouches', 'ledger'],
        scope,
      )
      const personId = ask.player.personId
      let person: Read = { found: [], deletions: [] }
      if (personId !== undefined) {
        const entry = loaded.get('people')?.get(personId)
        /* The Person is in their own scope: unless it was read, ask in SQL. */
        if (entry === undefined) return undefined
        if (entry.row !== undefined) {
          person = {
            found: [{ resource: 'people', row: entry.row as Row<'people'> }],
            deletions: entry.deletion === undefined ? [] : [entry.deletion],
          }
        }
      }
      return {
        name: ask.name,
        value: answerOver(both(group, person)).trustProfile(ask.groupId, ask.player),
      }
    }
    case 'networkCard':
      return undefined
  }
}
