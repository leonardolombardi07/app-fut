import { describeError, writeLine } from './context'
import { database, text, textOrNull, whole, type Param, type Row } from './sql'

/*
 * The durable half of observability: `store_events` (what went wrong, and
 * what browsers report) and the reading side of `store_commands`. Vercel keeps
 * function logs for a short while only; these stay for 30 days in Postgres,
 * next to the data they are about, and the operator reads them through
 * `/api/admin/commands` and `/api/admin/events`.
 */

export type EventKind =
  /** A command or upload the contract refused (4xx). */
  | 'refused'
  /** The server failed (5xx). */
  | 'error'
  /** An error in a browser: uncaught, an unhandled rejection, or one an error boundary caught. */
  | 'client.error'
  /** A page's web vitals, once per page load. */
  | 'client.vitals'
  /** A step of signing in: asked, succeeded or failed, by which way in. Never an address or a token. */
  | 'signIn'
  /** An account met a player: one was made for it, a claim link was made, or one was used. */
  | 'account'

export type NewEvent = {
  kind: EventKind
  requestId: string | null
  traceId: string | null
  actor: string | null
  clientId: string | null
  route: string | null
  command: string | null
  commandId: string | null
  status: number | null
  code: string | null
  message: string | null
  /** Anything else, stored as JSON text and capped. */
  detail: unknown
}

/** How long an event is kept. */
const keepDays = 30
/** Old events are cleared at most this often per instance: one indexed delete, never per request. */
const pruneEvery = 60 * 60 * 1000
let prunedAt = 0

/** The longest a write of an event may take before the request it describes goes on without it. */
const writeWithin = 2000

export function within<Result>(ms: number, work: Promise<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Gave up after ${String(ms)} ms`))
    }, ms)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

function capped(value: string | null, length: number): string | null {
  return value === null ? null : value.slice(0, length)
}

/** Delete what is older than `keepDays`. Safe to call often: it runs at most once an hour. */
export async function pruneEvents(force = false): Promise<void> {
  if (!force && Date.now() - prunedAt < pruneEvery) return
  prunedAt = Date.now()
  await database().query(
    `DELETE FROM store_events WHERE at < now() - make_interval(days => $1::integer)`,
    [keepDays],
  )
}

/**
 * Keep an event. Never throws and never waits long: a failure to write one is
 * itself written to stdout, and the request it describes is answered anyway.
 */
export async function recordEvent(event: NewEvent): Promise<void> {
  try {
    const detail = event.detail === undefined ? null : JSON.stringify(event.detail)
    await within(
      writeWithin,
      database().query(
        `INSERT INTO store_events
           (kind, request_id, trace_id, actor, client_id, route, command, command_id, status, code, message, detail)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::integer, $10, $11, $12)`,
        [
          event.kind,
          event.requestId,
          event.traceId,
          event.actor,
          capped(event.clientId, 100),
          capped(event.route, 200),
          capped(event.command, 100),
          capped(event.commandId, 100),
          event.status,
          capped(event.code, 100),
          capped(event.message, 1000),
          capped(detail, 8000),
        ],
      ),
    )
    await within(writeWithin, pruneEvents())
  } catch (error) {
    writeLine({
      level: 'error',
      event: 'event.notStored',
      requestId: event.requestId ?? undefined,
      kind: event.kind,
      error: describeError(error),
    })
  }
}

/** Reports kept from one client, and from everyone, in the last ten minutes. */
export async function recentReports(clientId: string): Promise<{ mine: number; all: number }> {
  const [record] = await database().query(
    `SELECT count(*) FILTER (WHERE client_id = $1) AS mine, count(*) AS everyone
     FROM store_events
     WHERE kind LIKE 'client.%' AND at > now() - interval '10 minutes'`,
    [clientId],
  )
  return record
    ? { mine: whole(record, 'mine'), all: whole(record, 'everyone') }
    : { mine: 0, all: 0 }
}

/** What the operator narrows a search by. Every part is optional. */
export type Search = {
  from?: string | undefined
  to?: string | undefined
  actor?: string | undefined
  /** A command's name. */
  name?: string | undefined
  commandId?: string | undefined
  /** A request id, or its first characters (the code a failure notice shows). */
  request?: string | undefined
  /** Events only: `refused`, `error`, `client.error`, `client.vitals`, or `client` for both. */
  kind?: string | undefined
  limit: number
}

/** `WHERE` clauses and their parameters, numbered from 1. */
function where(
  search: Search,
  columns: { name: string; at: string },
): {
  clause: string
  params: Param[]
} {
  const conditions: string[] = []
  const params: Param[] = []
  function add(condition: (at: string) => string, value: Param) {
    params.push(value)
    conditions.push(condition(`$${String(params.length)}`))
  }
  if (search.from !== undefined) add((at) => `${columns.at} >= ${at}::timestamptz`, search.from)
  if (search.to !== undefined) add((at) => `${columns.at} <= ${at}::timestamptz`, search.to)
  if (search.actor !== undefined) add((at) => `actor = ${at}`, search.actor)
  if (search.name !== undefined) add((at) => `${columns.name} = ${at}`, search.name)
  if (search.commandId !== undefined) add((at) => `command_id = ${at}`, search.commandId)
  if (search.request !== undefined) {
    /* A prefix, as read out: case does not matter, and `%` or `_` in it mean themselves. */
    const prefix = search.request.toLowerCase().replace(/[\\%_]/g, (char) => `\\${char}`)
    add((at) => `lower(request_id) LIKE ${at} || '%'`, prefix)
  }
  if (search.kind === 'client') conditions.push(`kind LIKE 'client.%'`)
  else if (search.kind !== undefined) add((at) => `kind = ${at}`, search.kind)
  return {
    clause: conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`,
    params,
  }
}

function timeOf(record: Row, column: string): string {
  const value = record[column]
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString()
}

function numberOrNull(record: Row, column: string): number | null {
  const value = record[column]
  return value === null || value === undefined ? null : whole(record, column)
}

function jsonOrNull(value: string | null): unknown {
  if (value === null) return null
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/** Applied commands, newest last. The input is included: the operator may need to see it. */
export async function listCommands(search: Search): Promise<unknown[]> {
  const { clause, params } = where(search, { name: 'name', at: 'at' })
  const records = await database().query(
    `SELECT seq, command_id, name, actor, at, request_id, duration_ms, body
     FROM store_commands ${clause}
     ORDER BY seq DESC LIMIT ${String(search.limit)}`,
    params,
  )
  return records.reverse().map((record) => ({
    seq: whole(record, 'seq'),
    at: timeOf(record, 'at'),
    name: text(record, 'name'),
    commandId: text(record, 'command_id'),
    actor: textOrNull(record, 'actor'),
    requestId: textOrNull(record, 'request_id'),
    durationMs: numberOrNull(record, 'duration_ms'),
    input: jsonOrNull(text(record, 'body')),
  }))
}

/** Failures and client reports, newest last. */
export async function listEvents(search: Search): Promise<unknown[]> {
  const { clause, params } = where(search, { name: 'command', at: 'at' })
  const records = await database().query(
    `SELECT id, at, kind, request_id, trace_id, actor, client_id, route, command, command_id,
            status, code, message, detail
     FROM store_events ${clause}
     ORDER BY id DESC LIMIT ${String(search.limit)}`,
    params,
  )
  return records.reverse().map((record) => ({
    id: whole(record, 'id'),
    at: timeOf(record, 'at'),
    kind: text(record, 'kind'),
    requestId: textOrNull(record, 'request_id'),
    traceId: textOrNull(record, 'trace_id'),
    actor: textOrNull(record, 'actor'),
    clientId: textOrNull(record, 'client_id'),
    route: textOrNull(record, 'route'),
    command: textOrNull(record, 'command'),
    commandId: textOrNull(record, 'command_id'),
    status: numberOrNull(record, 'status'),
    code: textOrNull(record, 'code'),
    message: textOrNull(record, 'message'),
    detail: jsonOrNull(textOrNull(record, 'detail')),
  }))
}
