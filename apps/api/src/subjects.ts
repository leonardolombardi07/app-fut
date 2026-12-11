import {
  Instant,
  historyDayZone,
  historyFilterKeys,
  historyFilterPaths,
  historyRanged,
  historySettledKeys,
  historyOrder,
  membershipOfPlayer,
  type HistoryFilter,
  type HistoryResource,
  subjectContent,
  type MemberFact,
  type ResourceName,
  type Row,
  type SubjectKey,
  type SubjectKind,
  type SubjectsAnswer,
  type SubjectsRequest,
  type Wrote,
} from '@repo/domain'
import {
  answerHistoryPage,
  answerSubjects,
  isHidden,
  subjectReader,
  wroteFor,
  type Hidden,
  type HistoryPageAnswer,
  type SubjectContext,
  type SubjectReader,
  type SubjectSource,
  type WroteUncut,
} from '@repo/mocks'
import { note } from './context'
import { StoreUnavailable } from './store'
import { database, text, whole, type Param, type Queryable } from './sql'
import { directorySubject } from './typed-store'
import { tables } from './typed-tables'

/*
 * Reading by subject from Postgres (docs/design/data-loading.md sections 4
 * and 14): every read of one request inside one read-only snapshot, one
 * indexed query per resource, never through the instance's in-memory copy
 * (decision 11: reads leave it). What travels and to whom is decided by the
 * same code the mock runs (`answerSubjects` in `@repo/mocks`).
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
      const day = `(CASE WHEN (${row}.body ->> 'kind') = 'expense' AND (${row}.body ->> 'date') IS NOT NULL
        THEN ${row}.body ->> 'date'
        ELSE to_char(((${row}.body ->> 'at')::timestamptz) AT TIME ZONE ${zone}, 'YYYY-MM-DD') END)`
      if (from !== undefined) parts.push(`${day} >= ${from}`)
      if (to !== undefined) parts.push(`${day} <= ${to}`)
    }
    return parts.join(' AND ')
  }
  if (resource !== 'ledger') return `AND ${all('h')}`
  return `AND (((h.body ->> 'kind') IS DISTINCT FROM 'reversal' AND ${all('h')})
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
      return 'player_id = $1'
  }
}

/**
 * A day's or a championship's rows. A match event and a media note know only
 * their parent and are read through it, so a row written by any build, old
 * or new, is found (no column of their own to fill); a media item by its
 * context, on an expression index.
 */
function byContext(
  column: 'session_id' | 'competition_id',
  field: string,
  resource: ResourceName,
): string {
  if (resource === 'matchEvents') {
    return `match_id IN (SELECT key FROM matches WHERE ${column} = $1 AND NOT gone)`
  }
  if (resource === 'media') return `(body #>> '{context,${field}}') = $1`
  if (resource === 'mediaNotes') {
    return `media_id IN (SELECT key FROM media WHERE (body #>> '{context,${field}}') = $1 AND NOT gone)`
  }
  return `${column} = $1`
}

/** The ids under a tombstone, of each kind a read hides by (`Hidden` in `@repo/mocks`). */
async function tombstones(tx: Queryable): Promise<Hidden> {
  const [found] = await tx.query(
    `SELECT
       ARRAY(SELECT key FROM groups WHERE deleted_at IS NOT NULL) AS groups,
       ARRAY(SELECT key FROM sessions WHERE deleted_at IS NOT NULL) AS sessions,
       ARRAY(SELECT key FROM competitions WHERE deleted_at IS NOT NULL) AS competitions,
       ARRAY(SELECT key FROM venues WHERE deleted_at IS NOT NULL) AS venues,
       ARRAY(SELECT key FROM team_drafts WHERE deleted_at IS NOT NULL) AS drafts`,
  )
  function set(column: string): Set<string> {
    const value = found?.[column]
    return new Set(Array.isArray(value) ? value.map(String) : [])
  }
  return {
    groups: set('groups'),
    sessions: set('sessions'),
    competitions: set('competitions'),
    venues: set('venues'),
    teamDrafts: set('drafts'),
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

async function one<Name extends ResourceName>(
  tx: Queryable,
  resource: Name,
  key: string,
): Promise<Row<Name> | undefined> {
  const [found] = await tx.query(
    `SELECT body FROM ${table(resource)} WHERE key = $1 AND NOT gone${deletable(resource) ? ' AND deleted_at IS NULL' : ''}`,
    [key],
  )
  return found?.body as Row<Name> | undefined
}

/** Postgres as a `SubjectSource`, inside the read's snapshot. */
function sqlSource(
  tx: Queryable,
  meta: { epoch: string; floor: number; seq: number },
  hidden: Hidden,
): SubjectSource {
  return {
    epoch: meta.epoch,
    async heads(keys) {
      const rows = await tx.query(
        'SELECT subject, version FROM subject_heads WHERE subject = ANY($1::text[])',
        [`{${keys.map((key) => JSON.stringify(key)).join(',')}}`],
      )
      const found = new Map<SubjectKey, number>(
        rows.map((row) => [text(row, 'subject'), whole(row, 'version')]),
      )
      /* Below the floor the log does not reach: a device holding it reads whole. */
      return new Map(keys.map((key) => [key, Math.max(found.get(key) ?? 0, meta.floor)]))
    },
    async context(kind, id): Promise<SubjectContext | undefined> {
      if (kind === 'me') {
        const person = (await one(tx, 'people', id)) ?? (await one(tx, 'players', id))
        return person === undefined ? undefined : {}
      }
      if (kind === 'core' || kind === 'history') {
        const group = await one(tx, 'groups', id)
        return group === undefined ? undefined : { group }
      }
      if (kind === 'day') {
        const session = await one(tx, 'sessions', id)
        if (session === undefined || isHidden('sessions', session, hidden)) return undefined
        const group = await one(tx, 'groups', session.groupId)
        return group === undefined ? undefined : { group, session }
      }
      const competition = await one(tx, 'competitions', id)
      if (competition === undefined || isHidden('competitions', competition, hidden)) {
        return undefined
      }
      if (competition.groupId === undefined) return { competition }
      const group = await one(tx, 'groups', competition.groupId)
      return group === undefined ? undefined : { group, competition }
    },
    async rows(kind, id) {
      const rows = new Map<ResourceName, unknown[]>()
      for (const resource of subjectContent[kind]) {
        const found = await tx.query(
          `SELECT body FROM ${table(resource)} WHERE ${where(kind, resource)} AND NOT gone`,
          [id],
        )
        if (found.length > 0) rows.set(resource, bodies(found))
      }
      hideChildren(hidden, rows)
      for (const [resource, list] of rows) {
        const kept = visible(hidden, resource, list)
        if (kept.length > 0) rows.set(resource, kept)
        else rows.delete(resource)
      }
      return rows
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
    async changes(key, since) {
      /* Before the log reaches, or ahead of the store (another timeline): whole. */
      if (since < meta.floor || since > meta.seq) return undefined
      const found = await tx.query(
        `SELECT DISTINCT ON (resource, key) resource, key, gone FROM subject_changes
         WHERE subject = $1 AND seq > $2::bigint ORDER BY resource, key, seq DESC`,
        [key, since],
      )
      return found.map((row) => ({
        resource: text(row, 'resource') as ResourceName,
        key: text(row, 'key'),
        gone: row.gone === true,
      }))
    },
    async byKeys(resource, keys) {
      if (keys.length === 0) return []
      const found = await tx.query(
        `SELECT body FROM ${table(resource)} WHERE key = ANY($1::text[]) AND NOT gone`,
        [`{${keys.map((key) => JSON.stringify(key)).join(',')}}`],
      )
      return visible(hidden, resource, bodies(found))
    },
    async playersOf(persons) {
      const found = await tx.query(
        `SELECT body FROM players WHERE (body #>> '{personId}') = ANY($1::text[]) AND NOT gone`,
        [`{${persons.map((person) => JSON.stringify(person)).join(',')}}`],
      )
      return bodies(found) as Row<'players'>[]
    },
    async playedOn(sessionId, selves) {
      const found = await tx.query(
        `SELECT 1 AS played FROM attendances
         WHERE session_id = $1 AND player_id = ANY($2::text[]) AND NOT gone LIMIT 1`,
        [sessionId, `{${[...selves].map((self) => JSON.stringify(self)).join(',')}}`],
      )
      return found.length > 0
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
  }
}

/**
 * The reader from Postgres: their Person (or the player of the old shape
 * they are), the Players linked to them and the memberships of the old shape;
 * and for the read rules, the standing members of their live groups, in both
 * shapes (as `visibleMembershipsOf`), with those Players' links to a Person.
 */
async function readerFrom(
  tx: Queryable,
  actor: string,
  hidden: Hidden,
  at: Instant,
): Promise<SubjectReader> {
  const players = bodies(
    await tx.query(
      `SELECT body FROM players WHERE NOT gone AND ((body #>> '{personId}') = $1 OR key = $1)`,
      [actor],
    ),
  ) as Row<'players'>[]
  const selves = [actor, ...players.map((player) => player.id)]
  const memberships = bodies(
    await tx.query('SELECT body FROM memberships WHERE NOT gone AND player_id = ANY($1::text[])', [
      `{${selves.map((self) => JSON.stringify(self)).join(',')}}`,
    ]),
  ) as Row<'memberships'>[]
  const groups = new Set<string>()
  for (const group of [
    ...players.map((player) => player.groupId),
    ...memberships.map((membership) => membership.groupId),
  ]) {
    if (group !== undefined && !hidden.groups.has(group)) groups.add(group)
  }
  const ofGroups = `{${[...groups].map((group) => JSON.stringify(group)).join(',')}}`
  const groupPlayers = bodies(
    await tx.query('SELECT body FROM players WHERE NOT gone AND group_id = ANY($1::text[])', [
      ofGroups,
    ]),
  ) as Row<'players'>[]
  const groupMemberships = bodies(
    await tx.query('SELECT body FROM memberships WHERE NOT gone AND group_id = ANY($1::text[])', [
      ofGroups,
    ]),
  ) as Row<'memberships'>[]
  /* A membership row wins over the one a Player of P2's shape holds as its standing, as in `membershipsOf`. */
  const held = new Set(groupMemberships.map((row) => `${row.groupId} ${row.playerId}`))
  const members: MemberFact[] = [...groupMemberships]
  for (const player of groupPlayers) {
    const membership = membershipOfPlayer(player)
    if (membership !== undefined && !held.has(`${membership.groupId} ${membership.playerId}`)) {
      members.push(membership)
    }
  }
  return subjectReader(actor, players, memberships, { members, links: groupPlayers }, at)
}

/** The moment a read is made, for what is shown as of a time. */
function nowInstant(): Instant {
  return Instant.parse(new Date().toISOString())
}

/** One read-only snapshot: every statement of `work` sees the store at one moment. */
async function snapshot<Result>(
  work: (tx: Queryable, meta: { epoch: string; floor: number; seq: number }) => Promise<Result>,
): Promise<Result> {
  return await database().transaction(async (tx) => {
    await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    const [meta] = await tx.query(
      'SELECT epoch, engine, seq, subjects_floor, subjects_seq FROM store_meta WHERE id = 1',
    )
    if (meta === undefined || text(meta, 'engine') !== 'typed') throw new NotTyped()
    const seq = whole(meta, 'seq')
    /* A write the log missed since its last entry: everything up to the head reads whole. */
    const floor = whole(meta, 'subjects_seq') < seq ? seq : whole(meta, 'subjects_floor')
    return await work(tx, { epoch: text(meta, 'epoch'), floor, seq })
  })
}

/** `POST /api/v1/subjects`, for a signed-in person. */
export async function readSubjects(
  request: SubjectsRequest,
  actor: string,
): Promise<SubjectsAnswer> {
  return await snapshot(async (tx, meta) => {
    const hidden = await tombstones(tx)
    const reader = await readerFrom(tx, actor, hidden, nowInstant())
    const answer = await answerSubjects(sqlSource(tx, meta, hidden), reader, request)
    note({
      subjects: answer.subjects.map((subject) => `${subject.key}:${subject.kind}`).join(','),
      changeSeq: meta.seq,
    })
    return answer
  })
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
  return await snapshot(async (tx, meta) => {
    const hidden = await tombstones(tx)
    const reader = await readerFrom(tx, actor, hidden, nowInstant())
    const source = sqlSource(tx, meta, hidden)
    const out: Wrote[][] = []
    for (const entries of written) out.push(await wroteFor(source, reader, entries))
    return out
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
  return await snapshot(async (tx, meta) => {
    const hidden = await tombstones(tx)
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
