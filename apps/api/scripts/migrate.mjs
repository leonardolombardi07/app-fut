#!/usr/bin/env node
/*
 * The one migrator, for every environment (docs/backend.md, "Migrations and rollback").
 *
 *   node scripts/migrate.mjs            apply the migrations the database lacks
 *   node scripts/migrate.mjs status     what is applied, pending or unknown here; changes nothing
 *   node scripts/migrate.mjs upgrade    run the row upgrades of the build at APP_URL
 *   ... --folder <path>                 another migrations folder (rehearsals, proofs)
 *
 * The files are Drizzle Kit's (`migrations/<timestamp>_<name>/migration.sql`),
 * read by Drizzle's own reader and recorded in Drizzle's own table
 * (`drizzle.__drizzle_migrations`), so Kit and this script agree on what is
 * applied. The applying is done here, because Drizzle's migrator runs every
 * pending file in one transaction, takes no lock and sets no timeouts:
 *
 * - one connection, to `DATABASE_URL_UNPOOLED` (a session lock and `SET` do
 *   not survive a pooler), or to a `pglite://` folder named by `DATABASE_URL`;
 * - `pg_advisory_lock`, so two runs never overlap: the second waits for the
 *   first (`MIGRATE_LOCK_WAIT` seconds, default 600) and then finds nothing to do;
 * - `lock_timeout` (5 s) and `statement_timeout` (60 s), so a migration waits
 *   behind nobody for long and fails instead of blocking the app;
 * - one transaction per file: a file that fails leaves nothing, the files
 *   before it stay;
 * - a file whose first line is `-- migrate:no-transaction` runs statement by
 *   statement outside a transaction, with no statement timeout: for what
 *   Postgres refuses inside one (`CREATE INDEX CONCURRENTLY`). Such a file must
 *   be safe to run again from its first statement. A concurrent build that
 *   fails leaves an INVALID index behind, which `IF NOT EXISTS` would then
 *   take for done: after such a file any invalid index fails the run, naming it;
 * - `MIGRATE_REDACT=1` (the rehearsal on a copy of production, whose output
 *   is posted on a pull request) leaves a failure's text out, which may quote
 *   a row's value, and keeps its SQLSTATE code;
 * - one JSON line per file applied.
 *
 * With no database configured (the prototype deployment) it does nothing and
 * exits 0. Row upgrades are code of the release, so `upgrade` asks the running
 * build to apply them (`POST /api/admin/upgrades`, with `ADMIN_TOKEN`).
 */

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const folderFlag = args.indexOf('--folder')
const folder = resolve(folderFlag === -1 ? join(here, '..', 'migrations') : args[folderFlag + 1])
/* The action is the argument that is neither a flag nor a flag's value. */
const action =
  args.find(
    (arg, index) => !arg.startsWith('--') && (folderFlag === -1 || index !== folderFlag + 1),
  ) ?? 'up'

/** A lock of its own: never the store's write lock, which a migration may wait behind. */
const migrationLock = 734_212
const noTransaction = '-- migrate:no-transaction'
const lockTimeout = process.env.MIGRATE_LOCK_TIMEOUT ?? '5s'
const statementTimeout = process.env.MIGRATE_STATEMENT_TIMEOUT ?? '60s'
const lockWait = Number(process.env.MIGRATE_LOCK_WAIT ?? 600)
const redact = process.env.MIGRATE_REDACT === '1'

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}

/** A message without the connection string a driver may have put in it. */
function messageOf(error) {
  if (redact && !(error instanceof Refused))
    return 'left out (MIGRATE_REDACT): run it again without, on a database you may read'
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/postgres(ql)?:\/\/\S+/g, 'postgres://...')
}

/** The SQLSTATE of a Postgres error: says what kind of failure, never a value. */
function codeOf(error) {
  return typeof error?.code === 'string' && /^[0-9A-Z]{5}$/.test(error.code)
    ? error.code
    : undefined
}

/** A failure this script found itself: its text holds no data and is never left out. */
class Refused extends Error {}

function fail(event, fields) {
  line(event, fields)
  process.exitCode = 1
}

/* ---- Row upgrades: asked of the running build ---- */

async function upgrade() {
  const site = (process.env.APP_URL ?? '').replace(/\/+$/, '')
  const token = process.env.ADMIN_TOKEN ?? ''
  if (site === '' || token === '') {
    line('upgrade.skipped', { reason: 'APP_URL or ADMIN_TOKEN is not set' })
    return
  }
  let response
  try {
    response = await fetch(`${site}/api/admin/upgrades`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        /* A release not yet promoted sits behind Vercel's deployment protection. */
        ...(process.env.VERCEL_AUTOMATION_BYPASS_SECRET
          ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET }
          : {}),
      },
    })
  } catch (error) {
    fail(
      'upgrade.failed',
      redact
        ? { error: error instanceof Error ? error.name : 'error' }
        : { error: messageOf(error) },
    )
    return
  }
  const text = await response.text()
  let answer
  try {
    answer = JSON.parse(text)
  } catch {
    answer = undefined
  }
  if (!response.ok || answer === undefined) {
    /* A rehearsal's log is read widely, and a refusal may quote a row: the status only. */
    if (redact) {
      fail('upgrade.failed', { status: response.status })
      return
    }
    fail('upgrade.failed', {
      status: response.status,
      error: String(answer?.error ?? text.slice(0, 300)),
    })
    return
  }
  for (const applied of answer.applied) line('upgrade.applied', applied)
  line('upgrade.done', { applied: answer.applied.length, known: answer.known })
}

/* ---- The connection: one, for the whole run ---- */

/** Postgres over the wire. One connection, so the lock and the settings stay with every statement. */
async function connectPostgres(url) {
  const { default: postgres } = await import('postgres')
  const sql = postgres(url, {
    max: 1,
    idle_timeout: 0,
    connect_timeout: 30,
    onnotice() {
      /* "already exists, skipping" is not news. */
    },
  })
  return {
    query: (text, params = []) => sql.unsafe(text, params),
    close: () => sql.end({ timeout: 5 }),
  }
}

/** Postgres in this process, in a folder. The server must not have the folder open. */
async function connectLocal(path) {
  const { PGlite } = await import('@electric-sql/pglite')
  await mkdir(path, { recursive: true })
  const local = await PGlite.create(path)
  return {
    query: async (text, params = []) => (await local.query(text, params)).rows,
    close: () => local.close(),
  }
}

async function connect() {
  const pooled = process.env.DATABASE_URL ?? ''
  if (pooled.startsWith('pglite://')) return await connectLocal(pooled.slice('pglite://'.length))
  const direct = process.env.DATABASE_URL_UNPOOLED ?? ''
  if (direct === '') {
    if (pooled !== '') {
      throw new Error(
        'DATABASE_URL is set but DATABASE_URL_UNPOOLED is not: migrations never run through the pooler',
      )
    }
    return undefined
  }
  if (/-pooler\./.test(direct)) {
    throw new Error('DATABASE_URL_UNPOOLED names a pooled endpoint (-pooler)')
  }
  return await connectPostgres(direct)
}

/* ---- The files and the record ---- */

const recordTable = '"drizzle"."__drizzle_migrations"'

async function localMigrations() {
  if (!existsSync(folder)) throw new Error(`No migrations folder at ${folder}`)
  const { readMigrationFiles } = await import('drizzle-orm/migrator')
  return readMigrationFiles({ migrationsFolder: folder }).map((migration) => {
    /* Line endings out first: a checkout on Windows must record the hash CI records. */
    const whole = migration.sql.join('--> statement-breakpoint').replaceAll('\r\n', '\n')
    const outside = whole.trimStart().startsWith(noTransaction)
    const statements = whole
      .split('--> statement-breakpoint')
      .map((part) => part.trim())
      .filter((part) => part !== '')
    return {
      name: migration.name,
      millis: migration.folderMillis,
      hash: createHash('sha256').update(whole).digest('hex'),
      outside,
      statements,
    }
  })
}

/** What cannot be applied as written, found before anything runs. */
function problemsOf(migrations) {
  const problems = []
  for (const migration of migrations) {
    const text = migration.statements.join('\n')
    if (!migration.outside && /\bconcurrently\b/i.test(text)) {
      problems.push(
        `${migration.name} uses CONCURRENTLY, which Postgres refuses in a transaction: put it in a file of its own whose first line is "${noTransaction}"`,
      )
    }
    if (migration.outside && /^\s*(begin|commit|start transaction)\b/im.test(text)) {
      problems.push(`${migration.name} is marked ${noTransaction} but opens a transaction`)
    }
  }
  return problems
}

async function recorded(db) {
  const [table] = await db.query(
    `SELECT 1 AS found FROM information_schema.tables
     WHERE table_schema = 'drizzle' AND table_name = '__drizzle_migrations'`,
  )
  if (!table) return []
  return await db.query(`SELECT name, hash FROM ${recordTable} ORDER BY created_at, name`)
}

/** Applied, pending, and what the database has that this checkout does not know. */
function compare(local, applied) {
  const byName = new Map(applied.map((row) => [row.name, row.hash]))
  const known = new Set(local.map((migration) => migration.name))
  return {
    pending: local.filter((migration) => !byName.has(migration.name)),
    changed: local.filter(
      (migration) => byName.has(migration.name) && byName.get(migration.name) !== migration.hash,
    ),
    unknown: applied.map((row) => row.name).filter((name) => !known.has(name)),
  }
}

async function takeLock(db) {
  const started = Date.now()
  let told = false
  for (;;) {
    const [row] = await db.query('SELECT pg_try_advisory_lock($1::bigint) AS locked', [
      migrationLock,
    ])
    if (row?.locked === true) return true
    if (!told) {
      line('migrate.waiting', { reason: 'another migrator holds the lock' })
      told = true
    }
    if ((Date.now() - started) / 1000 >= lockWait) return false
    await wait(1000)
  }
}

async function record(db, migration) {
  await db.query(`INSERT INTO ${recordTable} ("hash", "created_at", "name") VALUES ($1, $2, $3)`, [
    migration.hash,
    migration.millis,
    migration.name,
  ])
}

/** A connection that was replaced lost the lock: nothing may run on it. */
async function sameSession(db, session) {
  const [row] = await db.query('SELECT pg_backend_pid() AS pid')
  if (row?.pid !== session) throw new Refused('The connection changed: the lock is gone')
}

/** Indexes a failed concurrent build left behind: they exist, and are of no use. */
async function invalidIndexes(db) {
  const rows = await db.query(
    `SELECT n.nspname AS schema, c.relname AS name
     FROM pg_index i
     JOIN pg_class c ON c.oid = i.indexrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE NOT i.indisvalid`,
  )
  return rows.map((row) => `"${row.schema}"."${row.name}"`)
}

/** Apply one file. Throws with `statement` set to the number of the one that failed. */
async function apply(db, migration, session) {
  let at = 0
  try {
    if (migration.outside) {
      /* An index built while the table stays writable takes as long as it takes. */
      await db.query('SET statement_timeout = 0')
      try {
        for (const statement of migration.statements) {
          at += 1
          /* No transaction holds these together: each one is checked to run under the lock. */
          await sameSession(db, session)
          await db.query(statement)
        }
      } finally {
        await db.query(`SET statement_timeout = '${statementTimeout}'`).catch(() => undefined)
      }
      at = 0
      /* `IF NOT EXISTS` is satisfied by an index that exists and is invalid: not recorded as done. */
      const invalid = await invalidIndexes(db)
      if (invalid.length > 0) {
        throw new Refused(
          `Invalid indexes are left: ${invalid.join(', ')}. Drop each one (DROP INDEX CONCURRENTLY IF EXISTS ...), then run the migrator again`,
        )
      }
      await sameSession(db, session)
      await record(db, migration)
      return
    }
    await db.query('BEGIN')
    await sameSession(db, session)
    for (const statement of migration.statements) {
      at += 1
      await db.query(statement)
    }
    at = 0
    await record(db, migration)
    await db.query('COMMIT')
  } catch (error) {
    if (!migration.outside) await db.query('ROLLBACK').catch(() => undefined)
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), {
      statement: at === 0 ? undefined : at,
    })
  }
}

async function run() {
  if (action === 'upgrade') return await upgrade()
  if (action !== 'up' && action !== 'status') {
    fail('migrate.failed', { error: `Unknown action ${action}: up, status or upgrade` })
    return
  }
  let db
  try {
    db = await connect()
  } catch (error) {
    fail('migrate.failed', { error: messageOf(error) })
    return
  }
  if (db === undefined) {
    line('migrate.skipped', { reason: 'no database configured' })
    return
  }
  try {
    const local = await localMigrations()
    const problems = problemsOf(local)
    if (problems.length > 0) {
      fail('migrate.failed', { error: problems.join('; ') })
      return
    }
    if (action === 'status') {
      const { pending, changed, unknown } = compare(local, await recorded(db))
      line('migrate.status', {
        applied: local.length - pending.length,
        pending: pending.map((migration) => migration.name),
        changed: changed.map((migration) => migration.name),
        unknown,
        invalidIndexes: await invalidIndexes(db),
      })
      if (changed.length > 0) process.exitCode = 1
      return
    }
    if (!(await takeLock(db))) {
      fail('migrate.failed', { error: `Another migrator held the lock for ${String(lockWait)} s` })
      return
    }
    try {
      const [row] = await db.query('SELECT pg_backend_pid() AS pid')
      const session = row?.pid
      await db.query(`SET lock_timeout = '${lockTimeout}'`)
      await db.query(`SET statement_timeout = '${statementTimeout}'`)
      await db.query('CREATE SCHEMA IF NOT EXISTS "drizzle"')
      await db.query(
        `CREATE TABLE IF NOT EXISTS ${recordTable} (
           id SERIAL PRIMARY KEY,
           hash text NOT NULL,
           created_at bigint,
           name text,
           applied_at timestamp with time zone DEFAULT now()
         )`,
      )
      /* Read under the lock: what a run before this one applied is not applied again. */
      const { pending, changed, unknown } = compare(local, await recorded(db))
      if (changed.length > 0) {
        /* Rule 4: a file never changes once applied. A mistake is a new file. */
        fail('migrate.failed', {
          error: `Applied migrations differ from their files: ${changed.map((migration) => migration.name).join(', ')}`,
        })
        return
      }
      if (unknown.length > 0) line('migrate.ahead', { unknown })
      for (const migration of pending) {
        const started = performance.now()
        try {
          await apply(db, migration, session)
        } catch (error) {
          fail('migrate.failed', {
            name: migration.name,
            statement: error.statement,
            transaction: !migration.outside,
            left: migration.outside
              ? 'the statements before this one, and maybe an invalid index (see: status)'
              : 'nothing',
            code: codeOf(error),
            error: messageOf(error),
          })
          return
        }
        line('migrate.applied', {
          name: migration.name,
          statements: migration.statements.length,
          transaction: !migration.outside,
          ms: Math.round(performance.now() - started),
        })
      }
      line('migrate.done', { applied: pending.length, head: local.at(-1)?.name ?? null })
    } finally {
      await db
        .query('SELECT pg_advisory_unlock($1::bigint)', [migrationLock])
        .catch(() => undefined)
    }
  } catch (error) {
    fail('migrate.failed', { error: messageOf(error) })
  } finally {
    await db.close().catch(() => undefined)
  }
}

await run()
