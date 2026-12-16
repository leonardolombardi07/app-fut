import {
  Instant,
  cupGameContent,
  historyDayContent,
  historyDayZone,
  historyFilterKeys,
  historyFilterPaths,
  historyRanged,
  historySettledKeys,
  historyOrder,
  hiredDays,
  withApplications,
  membershipOfPlayer,
  normalSlug,
  rowKey,
  type HistoryFilter,
  type HistoryResource,
  subjectContent,
  subjectOf,
  type MemberFact,
  type ResourceName,
  type Row,
  type SubjectKey,
  type SubjectKind,
  type SubjectLookup,
  type SubjectsAnswer,
  type SubjectsRequest,
  type Wrote,
} from '@repo/domain'
import {
  answerHistoryPage,
  answerQueryBySubject,
  answerSubjects,
  foldingRows,
  isHidden,
  ownRows,
  subjectReader,
  wroteForEach,
  type Hidden,
  type HistoryPageAnswer,
  type OwnRows,
  type SubjectChange,
  type SubjectContext,
  type SubjectReader,
  type SubjectSource,
  type TaggedQueryResponse,
  type WroteUncut,
} from '@repo/rules'
import { describeError, note, writeLine } from './context'
import { keepWorking } from './report'
import { StoreUnavailable } from './store'
import { database, text, whole, type Param, type Queryable } from './sql'
import { directorySubject } from './typed-store'
import { tables } from './typed-tables'

/*
 * Reading by subject from Postgres (docs/design/data-loading.md sections 4
 * and 14): every read of one request inside one read-only snapshot, one
 * indexed query per resource, never through the instance's in-memory copy
 * (decision 11: reads leave it). What travels and to whom is decided by the
 * same code the mock runs (`answerSubjects` in `@repo/rules`).
 */

/** A subject read that this store cannot answer: it is not on the typed tables. */
export class NotTyped extends StoreUnavailable {
  constructor() {
    super('notTyped', 'Subjects are read from the typed tables, and this store is on rows')
  }
}

function table(resource: ResourceName): string {
  return tables[resource].table
}

/**
 * A page's filter as SQL over the row's body, its values added to `params`
 * (`historyFilterPaths`, the mock's `historyRowMatches`): every key given
 * must match, a key with several fields on any. On the ledger a reversal
 * matches through the entry it takes back, a payment's pelada or
 * championship is its fee's, and a day range reads an expense's own date,
 * else the day it was recorded in `zone`. Each condition names the row it
 * reads (`h` the page's, `r` a reversed entry, `f` a settled fee), so a
 * subquery never reads the wrong one. The paths are the domain's
 * constants, never the request's text.
 */
function filterSql(resource: HistoryResource, filter: HistoryFilter, params: Param[]): string {
  const paths = historyFilterPaths[resource] ?? {}
  const source = table(resource)
  function placeholder(value: string): string {
    params.push(value)
    return `$${String(params.length)}`
  }
  const asked = historyFilterKeys.flatMap((key) => {
    const wanted = filter[key]
    const fields = paths[key]
    return wanted === undefined || fields === undefined
      ? []
      : [{ key, fields, at: placeholder(wanted) }]
  })
  const ranged = historyRanged.has(resource)
  const from = ranged && filter.from !== undefined ? placeholder(filter.from) : undefined
  const to = ranged && filter.to !== undefined ? placeholder(filter.to) : undefined
  const zone =
    from === undefined && to === undefined ? undefined : placeholder(filter.zone ?? historyDayZone)
  if (asked.length === 0 && zone === undefined) return ''

  function fieldsOn(row: string, fields: (typeof asked)[number]['fields'], at: string): string {
    const any = fields.map((field) =>
      'path' in field
        ? `(${row}.body #>> '{${field.path.join(',')}}') = ${at}`
        : `(${row}.body -> '${field.each}') @> jsonb_build_array(jsonb_build_object('${field.field}', ${at}::text))`,
    )
    return `(${any.join(' OR ')})`
  }
  function feeOf(row: string): string {
    return `FROM ${source} f WHERE f.key = (${row}.body ->> 'settles') AND f.group_id = $1 AND NOT f.gone`
  }
  function all(row: string): string {
    const parts = asked.map(({ key, fields, at }) =>
      resource === 'ledger' && historySettledKeys.has(key)
        ? `(CASE WHEN (${row}.body ->> 'kind') = 'payment' AND EXISTS (SELECT 1 ${feeOf(row)})
             THEN EXISTS (SELECT 1 ${feeOf(row)} AND ${fieldsOn('f', fields, at)})
             ELSE ${fieldsOn(row, fields, at)} END)`
        : fieldsOn(row, fields, at),
    )
    if (zone !== undefined) {
      const day = `(CASE WHEN (${row}.body ->> 'kind') IN ('expense', 'opening') AND (${row}.body ->> 'date') IS NOT NULL
        THEN ${row}.body ->> 'date'
        ELSE to_char(((${row}.body ->> 'at')::timestamptz) AT TIME ZONE ${zone}, 'YYYY-MM-DD') END)`
      if (from !== undefined) parts.push(`${day} >= ${from}`)
      if (to !== undefined) parts.push(`${day} <= ${to}`)
    }
    return parts.join(' AND ')
  }
  if (resource !== 'ledger') return `AND ${all('h')}`
  /* A version an edit replaced is left out; the new one is judged on its own (historyRowMatches). */
  return `AND NOT EXISTS (SELECT 1 FROM ${source} x
      WHERE (x.body ->> 'replacesId') = h.key AND x.group_id = $1 AND NOT x.gone)
    AND (((h.body ->> 'kind') IS DISTINCT FROM 'reversal' AND ${all('h')})
    OR ((h.body ->> 'kind') = 'reversal' AND EXISTS (SELECT 1 FROM ${source} r
      WHERE r.key = (h.body ->> 'reversesId') AND r.group_id = $1 AND NOT r.gone AND ${all('r')})))`
}

function deletable(resource: ResourceName): boolean {
  return 'deletable' in tables[resource]
}

function bodies(rows: readonly Readonly<Record<string, unknown>>[]): unknown[] {
  return rows.map((row) => row.body)
}

/**
 * Which rows of `resource` a subject holds, as one `WHERE` over indexed
 * columns (section 14), mirroring `placementOf` in `@repo/domain`: the
 * parity run checks the two agree.
 */
function where(kind: SubjectKind, resource: ResourceName): string {
  switch (kind) {
    case 'core':
      if (resource === 'groups') return 'key = $1'
      if (resource === 'players') return `group_id = $1 AND (body #>> '{standing,kind}') = 'member'`
      if (resource === 'sessions')
        return `group_id = $1 AND (body #>> '{status}') IN ('scheduled', 'live')`
      return 'group_id = $1'
    case 'day':
      return resource === 'sessions' ? 'key = $1' : byContext('session_id', 'sessionId', resource)
    case 'cup':
      return resource === 'competitions'
        ? 'key = $1'
        : byContext('competition_id', 'competitionId', resource)
    case 'history':
      if (resource === 'sessions') {
        return `group_id = $1 AND (body #>> '{status}') IN ('finished', 'cancelled')`
      }
      return 'group_id = $1'
    case 'me':
      if (resource === 'people') return 'key = $1'
      if (resource === 'players') {
        return `((body #>> '{personId}') = $1 OR (key = $1 AND group_id IS NULL))`
      }
      if (resource === 'photos') return `((body #>> '{personId}') = $1 OR player_id = $1)`
      if (resource === 'playerLinks') return 'person_id = $1'
      /* A post names its Person as `personId` from shape 18, `playerId` before (C30.15). */
      if (resource === 'availabilities') return `((body #>> '{personId}') = $1 OR player_id = $1)`
      return 'player_id = $1'
  }
}

/**
 * A day's or a championship's rows. A match event and a media note know only
 * their parent and are read through it, so a row written by any build, old
 * or new, is found (no column of their own to fill); a media item by its
 * context, on an expression index. The parents' keys are read as an array
 * (`= ANY(ARRAY(...))`), so each child is looked up in its index whatever
 * share of the table the planner guesses them to be.
 */
function byContext(
  column: 'session_id' | 'competition_id',
  field: string,
  resource: ResourceName,
): string {
  if (resource === 'matchEvents') {
    return `match_id = ANY(ARRAY(SELECT key FROM matches WHERE ${column} = $1 AND NOT gone))`
  }
  if (resource === 'media') return `(body #>> '{context,${field}}') = $1`
  if (resource === 'mediaNotes') {
    return `media_id = ANY(ARRAY(SELECT key FROM media WHERE (body #>> '{context,${field}}') = $1 AND NOT gone))`
  }
  return `${column} = $1`
}

/** The ids under a tombstone, of each kind a read hides by (`Hidden` in `@repo/rules`). */
/* As jsonb, read as every body is: a driver's text form of an array is never mistaken for none. */
const tombstoneColumns = `
  (SELECT COALESCE(jsonb_agg(key), '[]') FROM groups WHERE deleted_at IS NOT NULL) AS hidden_groups,
  (SELECT COALESCE(jsonb_agg(key), '[]') FROM sessions WHERE deleted_at IS NOT NULL) AS hidden_sessions,
  (SELECT COALESCE(jsonb_agg(key), '[]') FROM competitions WHERE deleted_at IS NOT NULL) AS hidden_competitions,
  (SELECT COALESCE(jsonb_agg(key), '[]') FROM venues WHERE deleted_at IS NOT NULL) AS hidden_venues,
  (SELECT COALESCE(jsonb_agg(key), '[]') FROM team_drafts WHERE deleted_at IS NOT NULL) AS hidden_drafts`

function tombstonesOf(found: Readonly<Record<string, unknown>>): Hidden {
  function set(column: string): Set<string> {
    const value = found[column]
    /* Deleted rows shown by mistake would be worse than a failed read. */
    if (!Array.isArray(value)) throw new Error(`store_meta read: ${column} is not a list`)
    return new Set(value.map(String))
  }
  return {
    groups: set('hidden_groups'),
    sessions: set('hidden_sessions'),
    competitions: set('hidden_competitions'),
    venues: set('hidden_venues'),
    teamDrafts: set('hidden_drafts'),
    matches: new Set<string>(),
    media: new Set<string>(),
  }
}

/** A match or media item whose day or championship is deleted is hidden with it. */
function hideChildren(hidden: Hidden, rows: Map<ResourceName, unknown[]>): void {
  const matches = hidden.matches as Set<string>
  const media = hidden.media as Set<string>
  for (const match of (rows.get('matches') ?? []) as Row<'matches'>[]) {
    const context = match.context
    const gone =
      context.kind === 'session'
        ? hidden.sessions.has(context.sessionId)
        : hidden.competitions.has(context.competitionId)
    if (gone) matches.add(match.id)
  }
  for (const item of (rows.get('media') ?? []) as Row<'media'>[]) {
    const context = item.context
    const gone =
      hidden.groups.has(item.groupId) ||
      (context.kind === 'session'
        ? hidden.sessions.has(context.sessionId)
        : hidden.competitions.has(context.competitionId))
    if (gone) media.add(item.id)
  }
}

function visible(hidden: Hidden, resource: ResourceName, rows: readonly unknown[]): unknown[] {
  return rows.filter((row) => !isHidden(resource, row as never, hidden))
}

function textArray(values: Iterable<string>): string {
  return `{${[...values].map((value) => JSON.stringify(value)).join(',')}}`
}

/** Not deleted, for the resources a deletion hides. */
function live(resource: ResourceName): string {
  return deletable(resource) ? 'NOT gone AND deleted_at IS NULL' : 'NOT gone'
}

/** Rows read in one statement, tagged by `r` (and `a`, the ask they answer). */
function tagged(found: readonly Readonly<Record<string, unknown>>[]): Map<string, unknown[]> {
  const out = new Map<string, unknown[]>()
  for (const row of found) {
    const ask = typeof row.a === 'number' || typeof row.a === 'string' ? String(row.a) : ''
    const tag = `${ask}:${text(row, 'r')}`
    out.set(tag, [...(out.get(tag) ?? []), row.body])
  }
  return out
}

/**
 * Postgres as a `SubjectSource`, inside the read's snapshot. Each method is
 * one statement however many subjects or rows it is asked for: a round trip
 * to the database costs more than any of these queries.
 */
function sqlSource(
  tx: Queryable,
  meta: { epoch: string; floor: number; seq: number },
  hidden: Hidden,
): SubjectSource {
  /* Ballot and application rows are folded into their parents wherever this hands rows out (C30.11, C30.12). */
  return foldingRows({
    epoch: meta.epoch,
    async heads(keys) {
      const rows = await tx.query(
        'SELECT subject, version FROM subject_heads WHERE subject = ANY($1::text[])',
        [textArray(keys)],
      )
      const found = new Map<SubjectKey, number>(
        rows.map((row) => [text(row, 'subject'), whole(row, 'version')]),
      )
      /* Below the floor the log does not reach: a device holding it reads whole. */
      return new Map(keys.map((key) => [key, Math.max(found.get(key) ?? 0, meta.floor)]))
    },
    async contexts(refs) {
      const groups = new Set<string>()
      const sessions = new Set<string>()
      const cups = new Set<string>()
      const people = new Set<string>()
      for (const ref of refs) {
        if (ref.kind === 'core' || ref.kind === 'history') groups.add(ref.id)
        else if (ref.kind === 'day') sessions.add(ref.id)
        else if (ref.kind === 'cup') cups.add(ref.id)
        else people.add(ref.id)
      }
      /* A day's or a championship's group is read with it. */
      const found = tagged(
        await tx.query(
          `SELECT 'groups' AS r, body FROM groups WHERE ${live('groups')} AND key = ANY(ARRAY(
             SELECT unnest($1::text[])
             UNION SELECT group_id FROM sessions WHERE key = ANY($2::text[]) AND NOT gone
             UNION SELECT group_id FROM competitions WHERE key = ANY($3::text[]) AND NOT gone))
           UNION ALL SELECT 'sessions', body FROM sessions WHERE key = ANY($2::text[]) AND ${live('sessions')}
           UNION ALL SELECT 'competitions', body FROM competitions
             WHERE key = ANY($3::text[]) AND ${live('competitions')}
           UNION ALL SELECT 'people', body FROM people WHERE key = ANY($4::text[]) AND ${live('people')}
           UNION ALL SELECT 'players', body FROM players WHERE key = ANY($4::text[]) AND ${live('players')}`,
          [textArray(groups), textArray(sessions), textArray(cups), textArray(people)],
        ),
      )
      function byId<Name extends ResourceName>(resource: Name): Map<string, Row<Name>> {
        return new Map(
          ((found.get(`:${resource}`) ?? []) as Row<Name>[]).map((row) => [
            rowKey(resource, row),
            row,
          ]),
        )
      }
      const groupRows = byId('groups')
      const sessionRows = byId('sessions')
      const cupRows = byId('competitions')
      const persons = new Set([...byId('people').keys(), ...byId('players').keys()])
      return refs.map((ref): SubjectContext | undefined => {
        if (ref.kind === 'me') return persons.has(ref.id) ? {} : undefined
        if (ref.kind === 'core' || ref.kind === 'history') {
          const group = groupRows.get(ref.id)
          return group === undefined ? undefined : { group }
        }
        if (ref.kind === 'day') {
          const session = sessionRows.get(ref.id)
          if (session === undefined || isHidden('sessions', session, hidden)) return undefined
          const group = groupRows.get(session.groupId)
          return group === undefined ? undefined : { group, session }
        }
        const competition = cupRows.get(ref.id)
        if (competition === undefined || isHidden('competitions', competition, hidden)) {
          return undefined
        }
        if (competition.groupId === undefined) return { competition }
        const group = groupRows.get(competition.groupId)
        return group === undefined ? undefined : { group, competition }
      })
    },
    async rows(refs) {
      if (refs.length === 0) return []
      /* Every resource of every subject asked, in one statement; `where` reads its id as $1. */
      const branches = refs.flatMap((ref, index) =>
        subjectContent[ref.kind].map(
          (resource) =>
            `SELECT ${String(index)} AS a, '${resource}' AS r, body FROM ${table(resource)}
             WHERE ${where(ref.kind, resource).replaceAll('$1', () => `$${String(index + 1)}`)} AND NOT gone`,
        ),
      )
      const found = tagged(
        await tx.query(
          branches.join('\nUNION ALL '),
          refs.map((ref) => ref.id),
        ),
      )
      return refs.map((ref, index) => {
        const rows = new Map<ResourceName, unknown[]>()
        for (const resource of subjectContent[ref.kind]) {
          const list = found.get(`${String(index)}:${resource}`)
          if (list !== undefined) rows.set(resource, list)
        }
        hideChildren(hidden, rows)
        for (const [resource, list] of rows) {
          const kept = visible(hidden, resource, list)
          if (kept.length > 0) rows.set(resource, kept)
          else rows.delete(resource)
        }
        return rows
      })
    },
    async history(resource, group, before, limit, filter) {
      /* Byte order, as the mock compares: the index is built on the same expression. */
      const at = `COALESCE(body #>> '{${historyOrder[resource]}}', '') COLLATE "C"`
      const params: Param[] = before === undefined ? [group] : [group, before.at, before.key]
      const narrowed = filterSql(resource, filter, params)
      const found = await tx.query(
        `SELECT h.body FROM ${table(resource)} AS h
         WHERE ${where('history', resource)} AND NOT gone
           ${before === undefined ? '' : `AND (${at}, key COLLATE "C") < ($2, $3)`}
           ${narrowed}
         ORDER BY ${at} DESC, key COLLATE "C" DESC LIMIT ${String(limit)}`,
        params,
      )
      const rows = new Map<ResourceName, unknown[]>([[resource, bodies(found)]])
      hideChildren(hidden, rows)
      return visible(hidden, resource, rows.get(resource) ?? [])
    },
    async changes(asks) {
      /* Before the log reaches, or ahead of the store (another timeline): whole. */
      const reached = asks.flatMap((ask, index) =>
        ask.since < meta.floor || ask.since > meta.seq ? [] : [{ ...ask, index }],
      )
      const out: (SubjectChange[] | undefined)[] = asks.map(() => undefined)
      if (reached.length === 0) return out
      for (const ask of reached) out[ask.index] = []
      const found = await tx.query(
        `SELECT DISTINCT ON (a.i, c.resource, c.key) a.i, c.resource, c.key, c.gone
         FROM unnest($1::text[], $2::bigint[], $3::integer[]) AS a(subject, since, i)
         JOIN subject_changes c ON c.subject = a.subject AND c.seq > a.since
         ORDER BY a.i, c.resource, c.key, c.seq DESC`,
        [
          textArray(reached.map((ask) => ask.key)),
          `{${reached.map((ask) => String(ask.since)).join(',')}}`,
          `{${reached.map((ask) => String(ask.index)).join(',')}}`,
        ],
      )
      for (const row of found) {
        out[whole(row, 'i')]?.push({
          resource: text(row, 'resource') as ResourceName,
          key: text(row, 'key'),
          gone: row.gone === true,
        })
      }
      return out
    },
    async byKeys(wanted) {
      const asked = [...wanted].filter(([, keys]) => keys.length > 0)
      const out = new Map<ResourceName, unknown[]>()
      if (asked.length === 0) return out
      const found = tagged(
        await tx.query(
          asked
            .map(
              ([resource], index) =>
                `SELECT '${resource}' AS r, body FROM ${table(resource)}
                 WHERE key = ANY($${String(index + 1)}::text[]) AND NOT gone`,
            )
            .join('\nUNION ALL '),
          asked.map(([, keys]) => textArray(keys)),
        ),
      )
      for (const [resource] of asked) {
        out.set(resource, visible(hidden, resource, found.get(`:${resource}`) ?? []))
      }
      return out
    },
    async ballotsOf(pollIds) {
      if (pollIds.length === 0) return []
      const found = await tx.query(
        'SELECT body FROM ballots WHERE poll_id = ANY($1::text[]) AND NOT gone',
        [textArray(pollIds)],
      )
      return visible(hidden, 'ballots', bodies(found)) as Row<'ballots'>[]
    },
    async applicationsOf(callIds) {
      if (callIds.length === 0) return []
      const found = await tx.query(
        'SELECT body FROM call_applications WHERE call_id = ANY($1::text[]) AND NOT gone',
        [textArray(callIds)],
      )
      return visible(hidden, 'callApplications', bodies(found)) as Row<'callApplications'>[]
    },
    async playersOf(persons) {
      const found = await tx.query(
        `SELECT body FROM players WHERE (body #>> '{personId}') = ANY($1::text[]) AND NOT gone`,
        [textArray(persons)],
      )
      return bodies(found) as Row<'players'>[]
    },
    async historyDays(group) {
      /* The finished days, read once as an array so each child is an index lookup. */
      const days = `ARRAY(SELECT key FROM sessions WHERE group_id = $1 AND NOT gone
        AND deleted_at IS NULL AND (body #>> '{status}') IN ('finished', 'cancelled'))`
      const found = tagged(
        await tx.query(
          historyDayContent
            .map((resource) =>
              resource === 'matchEvents'
                ? `SELECT 'matchEvents' AS r, body FROM match_events WHERE NOT gone
                   AND match_id = ANY(ARRAY(SELECT key FROM matches WHERE NOT gone
                     AND session_id = ANY(${days})))`
                : `SELECT '${resource}' AS r, body FROM ${table(resource)}
                   WHERE NOT gone AND session_id = ANY(${days})${
                     /* countsInHistory: a poll once closed */
                     resource === 'polls' ? ` AND (body #>> '{status}') = 'closed'` : ''
                   }`,
            )
            .join('\nUNION ALL '),
          [group],
        ),
      )
      const rows = new Map<ResourceName, unknown[]>()
      for (const resource of historyDayContent) {
        const list = found.get(`:${resource}`)
        if (list !== undefined) rows.set(resource, list)
      }
      hideChildren(hidden, rows)
      for (const [resource, list] of rows) {
        const kept = visible(hidden, resource, list)
        if (kept.length > 0) rows.set(resource, kept)
        else rows.delete(resource)
      }
      return rows
    },
    async cupGames(group) {
      /* The group's championships, read once as an array so each child is an index lookup. */
      const cups = `ARRAY(SELECT key FROM competitions WHERE group_id = $1 AND NOT gone
        AND deleted_at IS NULL)`
      const games = `ARRAY(SELECT key FROM matches WHERE NOT gone AND competition_id = ANY(${cups}))`
      const found = tagged(
        await tx.query(
          `SELECT 'competitions' AS r, body FROM competitions WHERE NOT gone AND key = ANY(${cups})
           UNION ALL SELECT 'matches' AS r, body FROM matches WHERE NOT gone AND key = ANY(${games})
           UNION ALL SELECT 'matchEvents' AS r, body FROM match_events WHERE NOT gone
             AND match_id = ANY(${games})
           UNION ALL SELECT 'rulings' AS r, body FROM rulings WHERE NOT gone
             AND competition_id = ANY(${cups})`,
          [group],
        ),
      )
      const rows = new Map<ResourceName, unknown[]>()
      for (const resource of cupGameContent) {
        const list = found.get(`:${resource}`)
        if (list !== undefined) rows.set(resource, list)
      }
      hideChildren(hidden, rows)
      for (const [resource, list] of rows) {
        const kept = visible(hidden, resource, list)
        if (kept.length > 0) rows.set(resource, kept)
        else rows.delete(resource)
      }
      return rows
    },
    async directorySince(since) {
      const found = await tx.query(
        `SELECT DISTINCT ON (resource, key) resource, key, gone FROM subject_changes
         WHERE subject = $1 AND seq > $2::bigint ORDER BY resource, key, seq DESC`,
        [directorySubject, since],
      )
      return found.map((row) => ({
        resource: text(row, 'resource') as ResourceName,
        key: text(row, 'key'),
        gone: row.gone === true,
      }))
    },
  })
}

/**
 * An open call's accepted applicants' ids, as a JSON array: the expression
 * `open_calls_by_accepted` indexes (migration `20261212183300_reader_calls_index`),
 * so a reader's hired calls are found by key, not by reading every call.
 */
const acceptedApplicants = `jsonb_path_query_array(body, '$.applications[*] ? (@.status == "accepted").playerId')`

/**
 * What a reader is made of, for one statement: their Players (linked to them
 * or with their id), their groups' Players, and the open calls that accepted
 * one of their selves, with those calls' groups (`hiredDays`). A call that
 * keeps its applications as rows (C30.12) is found by its accepted row
 * (`call_applications_by_accepted`) and read with its rows, folded in
 * `readerOver`.
 */
const readerRows = `mine AS (
    SELECT body FROM players WHERE NOT gone AND ((body #>> '{personId}') = $1 OR key = $1)),
  theirs AS (SELECT body #>> '{groupId}' AS g FROM mine),
  selves AS (SELECT $1::text AS id UNION SELECT body #>> '{id}' FROM mine),
  hired AS (
    SELECT key, body FROM open_calls WHERE NOT gone
      AND (${acceptedApplicants} ?| ARRAY(SELECT id FROM selves)
        OR key = ANY(ARRAY(SELECT call_id FROM call_applications
          WHERE NOT gone AND status = 'accepted' AND applicant_id = ANY(ARRAY(SELECT id FROM selves))))))`

const readerParts = `SELECT 'mine' AS r, body FROM mine
  UNION ALL SELECT 'players', body FROM players
    WHERE NOT gone AND group_id = ANY(ARRAY(SELECT g FROM theirs WHERE g IS NOT NULL))
  UNION ALL SELECT 'calls', body FROM hired
  UNION ALL SELECT 'applications', body FROM call_applications
    WHERE NOT gone AND call_id = ANY(ARRAY(SELECT key FROM hired))
  UNION ALL SELECT 'groups', body FROM groups
    WHERE NOT gone AND key = ANY(ARRAY(SELECT body #>> '{groupId}' FROM hired))`

/**
 * The reader from Postgres, in one statement: their Person, the Players
 * linked to them (or whose id is theirs); and for the read rules, the
 * standing members of their live groups (as `visibleMembershipsOf`), with
 * those Players' links to a Person, and the days they were hired for. From
 * P3b no membership row is read.
 */
async function readerFrom(
  tx: Queryable,
  actor: string,
  hidden: Hidden,
  at: Instant,
): Promise<SubjectReader> {
  return readerOver(
    tagged(await tx.query(`WITH ${readerRows} ${readerParts}`, [actor])),
    actor,
    hidden,
    at,
  )
}

/** A reader from the rows `readerRows` names, tagged by part. */
function readerOver(
  found: Map<string, unknown[]>,
  actor: string,
  hidden: Hidden,
  at: Instant,
): SubjectReader {
  const players = (found.get(':mine') ?? []) as Row<'players'>[]
  /* A deleted group's members are nobody's group-mates any more. */
  const groupPlayers = ((found.get(':players') ?? []) as Row<'players'>[]).filter(
    (row) => row.groupId === undefined || !hidden.groups.has(row.groupId),
  )
  const members: MemberFact[] = groupPlayers.flatMap((player) => membershipOfPlayer(player) ?? [])
  const selves = new Set<string>([actor, ...players.map((row) => row.id)])
  /*
   * The pelada days they were hired from outside to play (`hiredDays`, as
   * the lists have it): the calls that accepted one of their selves, and
   * those calls' groups for whether they open the day to a hired keeper.
   */
  const groups = ((found.get(':groups') ?? []) as Row<'groups'>[]).filter(
    (row) => !hidden.groups.has(row.id),
  )
  const live = new Set(groups.map((row) => row.id))
  const applications = (found.get(':applications') ?? []) as Row<'callApplications'>[]
  const calls = ((found.get(':calls') ?? []) as Row<'openCalls'>[])
    .filter((row) => live.has(row.groupId))
    .map((row) => withApplications(row, applications))
  const days = hiredDays({ selves, calls, groups })
  return subjectReader(actor, players, { members, links: groupPlayers, days }, at)
}

/** The most subjects one poll names; past it the device asks "since" for all it holds. */
export const movedLimit = 1000

/**
 * The subjects (and heads) whose version moved after `since` up to `head`,
 * at their versions now (section 7, the poll). Versions commit in order, so
 * nothing at or below `head` commits after this read. Undefined when more
 * than `movedLimit` moved: anything held may have moved. The rows engine
 * keeps no versions and answers none.
 */
export async function movedBetween(
  since: number,
  head: number,
): Promise<{ subject: string; version: number }[] | undefined> {
  const found = await database().query(
    `SELECT subject, version FROM subject_heads
     WHERE version > $1::bigint AND version <= $2::bigint
     ORDER BY version LIMIT $3`,
    [since, head, movedLimit + 1],
  )
  if (found.length > movedLimit) return undefined
  return found.map((row) => ({ subject: text(row, 'subject'), version: whole(row, 'version') }))
}

/* --------------------------- Listening, in SQL ---------------------------- */

/*
 * What the poll and a socket token need to know about who listens, read in
 * SQL instead of from the whole-store cache (performance review 2026-12-12,
 * finding 1; w25-handlers-move.md, step 9a): the same rules over the rows
 * that bear on the answer, so a cold instance answers without loading the
 * store. Each throws `NotTyped` on the rows engine, whose callers read the
 * cache as before.
 */

/** The reader a poll and a token are cut for: their selves, groups and hired days, as `readerOf` gives them. */
export async function listenerOf(actor: string): Promise<SubjectReader['rules']> {
  return await listenerIn(database(), actor)
}

/** `listenerOf` in `db`: inside a write's transaction, under its locks. */
export async function listenerIn(db: Queryable, actor: string): Promise<SubjectReader['rules']> {
  /* One statement sees one moment: no transaction is needed around it. */
  const found = tagged(
    await db.query(
      `WITH ${readerRows},
       meta AS (SELECT engine, ${tombstoneColumns} FROM store_meta WHERE id = 1)
       SELECT 'meta' AS r, to_jsonb(meta) AS body FROM meta
       UNION ALL ${readerParts}`,
      [actor],
    ),
  )
  const [meta] = found.get(':meta') ?? []
  if (typeof meta !== 'object' || meta === null || !('engine' in meta) || meta.engine !== 'typed') {
    throw new NotTyped()
  }
  return readerOver(found, actor, tombstonesOf(meta), nowInstant()).rules
}

/**
 * The days and championships the moved subjects name, by key, as the cache
 * holds them (a removed row is not held; a deleted one is): what
 * `channelsOfSubject` asks to place a day or a cup on its group.
 */
export async function movedLookup(
  moved: readonly { subject: string }[],
): Promise<Pick<SubjectLookup, 'get'>> {
  const days = new Set<string>()
  const cups = new Set<string>()
  for (const one of moved) {
    const parsed = subjectOf(one.subject)
    if (parsed?.kind === 'day') days.add(parsed.id)
    if (parsed?.kind === 'cup') cups.add(parsed.id)
  }
  const held = new Map<string, unknown>()
  if (days.size > 0 || cups.size > 0) {
    const found = await database().query(
      `SELECT 'sessions' AS r, key, body::text AS body FROM sessions WHERE NOT gone AND key = ANY($1::text[])
       UNION ALL SELECT 'competitions', key, body::text FROM competitions WHERE NOT gone AND key = ANY($2::text[])`,
      [textArray(days), textArray(cups)],
    )
    for (const row of found)
      held.set(`${text(row, 'r')}:${text(row, 'key')}`, JSON.parse(text(row, 'body')))
  }
  return {
    get: <Name extends ResourceName>(name: Name, key: string) =>
      held.get(`${name}:${key}`) as Row<Name> | undefined,
  }
}

/**
 * The championships an address may name (its id, its address, or one it
 * had), live and not hidden: every row `competitionAt` could pick, so the
 * same code picks among them as among every visible row.
 */
export async function competitionsAt(address: string): Promise<Row<'competitions'>[]> {
  return await snapshot(async (tx, _meta, hidden) => {
    const slug = normalSlug(address)
    const found = await tx.query(
      `SELECT body::text AS body FROM competitions WHERE NOT gone
         AND (key = $1 OR slug = $2 OR body -> 'formerSlugs' @> jsonb_build_array($2::text))`,
      [address, slug],
    )
    return found
      .map((row) => JSON.parse(text(row, 'body')) as Row<'competitions'>)
      .filter((row) => !isHidden('competitions', row, hidden))
  })
}

/** The moment a read is made, for what is shown as of a time. */
function nowInstant(): Instant {
  return Instant.parse(new Date().toISOString())
}

/** One read-only snapshot: every statement of `work` sees the store at one moment. */
async function snapshot<Result>(
  work: (
    tx: Queryable,
    meta: { epoch: string; floor: number; seq: number },
    hidden: Hidden,
  ) => Promise<Result>,
): Promise<Result> {
  return await database().transaction(async (tx) => {
    /* The head and what deletions hide, in one statement. */
    const [meta] = await tx.query(
      `SELECT epoch, engine, seq, subjects_floor, subjects_seq, ${tombstoneColumns}
       FROM store_meta WHERE id = 1`,
    )
    if (meta === undefined || text(meta, 'engine') !== 'typed') throw new NotTyped()
    const seq = whole(meta, 'seq')
    /* A write the log missed since its last entry: everything up to the head reads whole. */
    const floor = whole(meta, 'subjects_seq') < seq ? seq : whole(meta, 'subjects_floor')
    return await work(tx, { epoch: text(meta, 'epoch'), floor, seq }, tombstonesOf(meta))
  }, 'snapshot')
}

/**
 * `POST /api/v1/subjects`, for a signed-in person, with the sequence number it
 * was read at: the change feed's cursor starts there, as from a list.
 */
export async function readSubjects(
  request: SubjectsRequest,
  actor: string,
): Promise<{ answer: SubjectsAnswer; seq: number }> {
  const read = await snapshot(async (tx, meta, hidden) => {
    const reader = await readerFrom(tx, actor, hidden, nowInstant())
    const answer = await answerSubjects(sqlSource(tx, meta, hidden), reader, request)
    note({
      subjects: answer.subjects.map((subject) => `${subject.key}:${subject.kind}`).join(','),
      changeSeq: meta.seq,
    })
    return { answer, seq: meta.seq }
  })
  keepWorking(stampSubjectsRead())
  return read
}

/**
 * What a person downloads of themself (`ownRows`), read in one snapshot, with
 * their selves: the person and every Player linked to them.
 */
export async function readOwnRows(actor: string): Promise<{ rows: OwnRows; selves: string[] }> {
  return await snapshot(async (tx, meta, hidden) => {
    const reader = await readerFrom(tx, actor, hidden, nowInstant())
    return { rows: await ownRows(sqlSource(tx, meta, hidden), reader), selves: [...reader.selves] }
  })
}

/** When this instance last stamped `subjects_read_at`, in milliseconds. */
let stampedAt = 0
const stampEvery = 10 * 60_000

/*
 * A page read by subject: `move --back` refuses within a day of the last one
 * (`moveBack`), since such a page cannot read `store_rows`. At most once
 * every ten minutes per instance, and not at all when another instance did,
 * so the head row is barely touched; after the answer, never failing it.
 */
async function stampSubjectsRead(): Promise<void> {
  const now = Date.now()
  if (now - stampedAt < stampEvery) return
  stampedAt = now
  try {
    await database().query(
      `UPDATE store_meta SET subjects_read_at = now()
       WHERE id = 1 AND (subjects_read_at IS NULL OR subjects_read_at < now() - interval '10 minutes')`,
    )
  } catch (error) {
    stampedAt = 0
    writeLine({ level: 'warn', event: 'subjects.stamp', error: describeError(error) })
  }
}

/**
 * The `wrote` of each command of a batch, cut for the person who sent it
 * (`wroteFor`, the rules a read follows), read at one moment after the batch.
 * A batch that wrote no subject (the rows engine, repeated ids) reads nothing.
 */
export async function wroteForActor(
  written: readonly (readonly WroteUncut[])[],
  actor: string,
): Promise<Wrote[][]> {
  if (written.every((entries) => entries.length === 0)) return written.map(() => [])
  return await snapshot(async (tx, meta, hidden) => {
    const reader = await readerFrom(tx, actor, hidden, nowInstant())
    return await wroteForEach(sqlSource(tx, meta, hidden), reader, written)
  })
}

/* ------------------------------- Named queries ------------------------------ */

/**
 * A named query that names its subjects (`answerQueryBySubject`), read in one
 * snapshot: `304` from the versions and the reader when the device holds the
 * answer, else the answer from those subjects' rows, with its `ETag`.
 */
export async function readQuery(
  name: string,
  input: unknown,
  actor: string,
  ifNoneMatch: string | null,
): Promise<TaggedQueryResponse & { seq: number }> {
  return await snapshot(async (tx, meta, hidden) => {
    const at = nowInstant()
    const reader = await readerFrom(tx, actor, hidden, at)
    const answered = await answerQueryBySubject(
      sqlSource(tx, meta, hidden),
      reader,
      name,
      input,
      ifNoneMatch,
      new Date(at),
    )
    /* How far the store had got: the page's change cursor starts no later (`changeSeqHeader`). */
    return { ...answered, seq: meta.seq }
  })
}

/* ------------------------------ History pages ------------------------------ */

/** A page of a group's history (`answerHistoryPage`), read in one snapshot. */
export async function readHistoryPage(
  resource: string,
  subject: string,
  before: string | null,
  limit: number,
  actor: string,
  filter: HistoryFilter,
): Promise<HistoryPageAnswer> {
  return await snapshot(async (tx, meta, hidden) => {
    const reader = await readerFrom(tx, actor, hidden, nowInstant())
    return await answerHistoryPage(
      sqlSource(tx, meta, hidden),
      reader,
      resource,
      subject,
      before,
      limit,
      filter,
    )
  })
}

/* --------------------------------- Pruning --------------------------------- */

/** How long "since" reaches back (section 4): a device away longer reads its subjects whole. */
export const subjectLogDays = 30

/**
 * Drop the change log older than `subjectLogDays`, in batches, and raise the
 * floor to what was dropped, so a "since" from before it is answered whole.
 * Called daily by the scheduler (`POST /api/admin/subjects/prune`), never
 * inside a person's write.
 */
export async function pruneSubjectLog(batch = 5000): Promise<{ removed: number; floor: number }> {
  const [edge] = await database().query(
    `SELECT COALESCE(MAX(seq), 0) AS seq FROM store_changes WHERE at < now() - make_interval(days => $1::integer)`,
    [subjectLogDays],
  )
  const cut = edge === undefined ? 0 : whole(edge, 'seq')
  let removed = 0
  if (cut > 0) {
    await database().query(
      'UPDATE store_meta SET subjects_floor = GREATEST(subjects_floor, $1::bigint) WHERE id = 1',
      [cut],
    )
    for (;;) {
      const gone = await database().query(
        `DELETE FROM subject_changes WHERE ctid IN (
           SELECT ctid FROM subject_changes WHERE seq <= $1::bigint LIMIT ${String(batch)})
         RETURNING 1 AS gone`,
        [cut],
      )
      removed += gone.length
      if (gone.length < batch) break
    }
  }
  return { removed, floor: cut }
}
