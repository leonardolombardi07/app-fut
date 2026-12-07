import { database, text, type Queryable } from './sql'

/*
 * Whether the database has the tables this build was made for
 * (docs/backend.md, "Migrations and rollback").
 *
 * The build carries the names of the migrations in `apps/web/migrations` when
 * it was made (`vite.config.ts`); the database records the ones applied to it
 * (`scripts/migrate.mjs`, in Drizzle's table). They are compared as sets, not
 * as "the latest", because two pull requests may land in either order:
 *
 * - **behind**: a migration the build expects is not applied. The build must
 *   not run on tables that are not there: the API answers 503 until it is.
 * - **ahead**: the database has migrations this build does not know. Normal:
 *   it is the state between "migrate" and "deploy", and after every Instant
 *   Rollback. Migrations only add (rule 1), so the build serves.
 */

const defined: unknown = import.meta.env.VITE_BUILD_MIGRATIONS

/** The migrations this build expects, oldest first. */
export const expectedMigrations: readonly string[] = Array.isArray(defined)
  ? defined.filter((name): name is string => typeof name === 'string')
  : []

export type MigrationState = {
  state: 'current' | 'ahead' | 'behind'
  /** The newest migration applied to the database, if any. */
  applied: string | null
  /** The newest migration this build expects. */
  expected: string | null
  /** Expected by the build, not applied: what makes it `behind`. */
  missing: string[]
  /** Applied, unknown to the build: what makes it `ahead`. */
  unknown: string[]
}

/** Postgres's code of an error, whichever driver raised it. */
function codeOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  return typeof error.code === 'string' ? error.code : undefined
}

/** `undefined_table` and `invalid_schema_name`: no migration ever ran here. */
const neverMigrated = new Set(['42P01', '3F000'])

export async function migrationState(db: Queryable): Promise<MigrationState> {
  let applied: string[]
  try {
    const records = await db.query('SELECT name FROM drizzle.__drizzle_migrations ORDER BY name')
    applied = records.map((record) => text(record, 'name'))
  } catch (error) {
    if (!neverMigrated.has(codeOf(error) ?? '')) throw error
    applied = []
  }
  const known = new Set(expectedMigrations)
  const have = new Set(applied)
  const missing = expectedMigrations.filter((name) => !have.has(name))
  const unknown = applied.filter((name) => !known.has(name))
  return {
    state: missing.length > 0 ? 'behind' : unknown.length > 0 ? 'ahead' : 'current',
    applied: applied.at(-1) ?? null,
    expected: expectedMigrations.at(-1) ?? null,
    missing,
    unknown,
  }
}

/** Raised while the database lacks a migration this build expects. */
export class Behind extends Error {
  constructor(readonly missing: readonly string[]) {
    super(`The database is behind this build: ${missing.join(', ')} not applied`)
    this.name = 'Behind'
  }
}

/** A database never goes back on its own: once this instance saw it was not behind, it stays so. */
let caughtUp = false
/** While behind, the database is asked again at most this often. */
const askAgainAfter = 2000
let lastAsked = 0
let lastMissing: readonly string[] = []

/**
 * Throws `Behind` while a migration this build expects is not applied. One
 * query for the instance's first request, none afterwards.
 */
export async function ensureNotBehind(): Promise<void> {
  if (caughtUp) return
  if (lastMissing.length > 0 && Date.now() - lastAsked < askAgainAfter) {
    throw new Behind(lastMissing)
  }
  lastAsked = Date.now()
  const { missing } = await migrationState(database())
  lastMissing = missing
  if (missing.length > 0) throw new Behind(missing)
  caughtUp = true
}

/** After a restore the database may be an older one: look again. */
export function forgetMigrationState(): void {
  caughtUp = false
  lastMissing = []
}
