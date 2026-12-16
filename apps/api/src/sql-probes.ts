import { type ResourceName } from '@repo/domain'
import { memoryProbes, rowsDb, type ProbeAnswer, type ProbeAsk } from '@repo/rules'
import { load, type Loaded, type Read } from './scoped-load'
import { type Queryable } from './sql'
import { pgArray } from './typed-store'

/*
 * The probes of `@repo/rules` for the scoped runner (C22.8 part 2, step 5;
 * docs/design/notes/w25-handlers-move.md section 8, decision 17). Each reads
 * in SQL every live row that can bear on the answer, a superset, on the
 * indexes decision 17 measured where a frequent command asks; the same code
 * as `memoryProbes` then answers over those rows alone (`rowsDb`), so an
 * answer here is the answer over every row by construction, never a
 * re-derivation. What a candidate statement may not miss is said at each.
 */

/** A row names this id somewhere, as a JSON string: the superset of every field that holds it. */
const names = `strpos(body::text, '"' || $1 || '"') > 0`

function among(resources: readonly ResourceName[], condition: string) {
  const set = new Set<ResourceName>(resources)
  return (resource: ResourceName) => (set.has(resource) ? condition : null)
}

/** The fields that say what a row belongs to (`isHidden`): a candidate's parents are read with it. */
const ownerFields = new Set([
  'groupId',
  'sessionId',
  'competitionId',
  'venueId',
  'matchId',
  'mediaId',
])

function ownersNamed(read: Read): Set<string> {
  const ids = new Set<string>()
  function walk(value: unknown): void {
    if (Array.isArray(value)) {
      for (const inner of value) walk(inner)
    } else if (typeof value === 'object' && value !== null) {
      for (const [field, inner] of Object.entries(value)) {
        if (ownerFields.has(field) && typeof inner === 'string') ids.add(inner)
        walk(inner)
      }
    }
  }
  for (const found of read.found) walk(found.row)
  for (const deletion of read.deletions) ids.add(deletion.id)
  return ids
}

/**
 * The candidates and, up their parents (a match's day, a day's group), the
 * rows whose tombstones decide whether a candidate is hidden (`hiddenOf`):
 * a parent is read by key until none is new.
 */
async function withParents(db: Queryable, loaded: Loaded, candidates: Read): Promise<Read> {
  const all: Read = { found: [...candidates.found], deletions: [...candidates.deletions] }
  const seen = new Set<string>()
  let wanted = ownersNamed(candidates)
  while (wanted.size > 0) {
    const keys = [...wanted].filter((key) => !seen.has(key))
    if (keys.length === 0) break
    for (const key of keys) seen.add(key)
    const parents = await load(
      db,
      loaded,
      among(
        ['groups', 'sessions', 'competitions', 'venues', 'matches', 'media'],
        'key = ANY($1::text[])',
      ),
      [pgArray(keys)],
    )
    all.found.push(...parents.found)
    all.deletions.push(...parents.deletions)
    wanted = ownersNamed(parents)
  }
  return all
}

function answerOver(read: Read) {
  return memoryProbes(rowsDb(read.found, read.deletions))
}

export async function sqlProbe(db: Queryable, loaded: Loaded, ask: ProbeAsk): Promise<ProbeAnswer> {
  switch (ask.name) {
    case 'addressUsers': {
      /* Addresses are lowercase by their schema; an id may not be (`*_by_lower_id`, `*_by_former_address`). */
      const read = await load(
        db,
        loaded,
        among(
          ['sessions', 'competitions'],
          `lower(key) = $1 OR slug = $1 OR body->'formerSlugs' @> jsonb_build_array($1::text)`,
        ),
        [ask.address],
        true,
      )
      return { name: ask.name, value: answerOver(read).addressUsers(ask.address) }
    }
    case 'codeHolders': {
      const read = await load(
        db,
        loaded,
        among(['people', 'players'], 'code = $1'),
        [ask.code],
        true,
      )
      return { name: ask.name, value: answerOver(read).codeHolders(ask.code) }
    }
    case 'venueInUse': {
      /* Rare (deleting a venue): the uses are spread over JSON arrays of places and slots. */
      const candidates = await load(
        db,
        loaded,
        among(['sessions', 'competitions', 'matches', 'groups', 'bookings'], names),
        [ask.venueId],
        true,
      )
      const read = await withParents(db, loaded, candidates)
      return { name: ask.name, value: answerOver(read).venueInUse(ask.venueId) }
    }
    case 'courtInUse': {
      const read = await load(
        db,
        loaded,
        among(['sessions', 'competitions', 'matches', 'groups'], names),
        [ask.courtId],
        true,
      )
      return { name: ask.name, value: answerOver(read).courtInUse(ask.courtId) }
    }
    case 'bookingsFor': {
      const read = await load(
        db,
        loaded,
        among(
          ['bookings'],
          `group_id = $1 OR body#>>'{purpose,sessionId}' = ANY($2::text[])
           OR body#>>'{purpose,competitionId}' = ANY($3::text[])`,
        ),
        [
          ask.target.group ?? null,
          pgArray(ask.target.sessions ?? []),
          pgArray(ask.target.competitions ?? []),
        ],
        true,
      )
      return { name: ask.name, value: answerOver(read).bookingsFor(ask.target) }
    }
    case 'seriesCups': {
      const read = await load(
        db,
        loaded,
        among(['competitions'], `body#>>'{series,seriesId}' = $1`),
        [ask.seriesId],
        true,
      )
      return { name: ask.name, value: answerOver(read).seriesCups(ask.seriesId) }
    }
    case 'venueReach': {
      /* Their Players (each says its group and membership), those groups, the clubs naming them. */
      const players = await load(
        db,
        loaded,
        among(['players'], `key = $1 OR body->>'personId' = $1`),
        [ask.actor],
        true,
      )
      const groups = new Set<string>()
      for (const found of players.found) {
        for (const id of ownersNamed({ found: [found], deletions: [] })) groups.add(id)
      }
      const rest = await load(
        db,
        loaded,
        (resource) =>
          resource === 'groups' ? 'key = ANY($2::text[])' : resource === 'clubs' ? names : null,
        [ask.actor, pgArray([...groups])],
        true,
      )
      const read: Read = {
        found: [...players.found, ...rest.found],
        deletions: [...players.deletions, ...rest.deletions],
      }
      return { name: ask.name, value: answerOver(read).venueReach(ask.actor) }
    }
  }
}
