import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  integer,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumnBuilder,
} from 'drizzle-orm/pg-core'
import { processedTable, removedTable, retiredMemberships, tables, type Derived, type TableSpec } from './typed-tables'

/*
 * The typed store's tables (docs/backend.md, "Typed store"), declared from
 * `typed-tables.ts`. Read by Drizzle Kit only, like `schema.ts`.
 *
 * Every table has the same frame: the row's key, whose it is (`scope`,
 * `group_id`), a version raised by every write, `gone` for a removal (rows
 * are never deleted), and the contract's row as `jsonb`. What the database
 * enforces beside that are generated columns of the row, so they cannot drift
 * from it. Foreign keys (deferred to commit) and the append-only triggers are
 * written by hand in their own migration, since Drizzle Kit does not declare
 * a deferrable key or a trigger.
 */

function derivedColumn(derived: Derived) {
  const generated = sql.raw(derived.from)
  return derived.type === 'bigint'
    ? bigint(derived.column, { mode: 'number' }).generatedAlwaysAs(generated)
    : text(derived.column).generatedAlwaysAs(generated)
}

function frame(spec: TableSpec) {
  const derived = spec.derived ?? []
  const columns: Record<string, AnyPgColumnBuilder> = {
    key: text('key').primaryKey(),
    scope: text('scope').notNull(),
    version: integer('version').notNull().default(1),
    gone: boolean('gone').notNull().default(false),
    body: jsonb('body').notNull(),
  }
  if (!derived.some((column) => column.column === 'group_id')) columns.groupId = text('group_id')
  for (const column of derived) columns[column.column] = derivedColumn(column)
  if (spec.deletable !== undefined) {
    columns.deletedBy = text('deleted_by')
    columns.deletedAt = timestamp('deleted_at', { withTimezone: true })
  }
  return columns
}

/** Whose a row is, tied to what the row says: a scope can never name another owner. */
function scopeCheck(name: string, scope: string) {
  return check(`${name}_scope_check`, sql.raw(`scope IS NOT DISTINCT FROM (${scope})`))
}

const byGroup = `'g:' || group_id`
/** A championship run by no group (an open one) is a scope of its own, `k:<competition>`. */
const byCompetition = `COALESCE('g:' || group_id, 'k:' || competition_id)`

function tombstoneCheck(name: string) {
  return check(`${name}_tombstone_check`, sql.raw('(deleted_by IS NULL) = (deleted_at IS NULL)'))
}

/* One per resource. Written out so Drizzle Kit sees each as a named export. */

/*
 * A Player is its group's once it says its group (docs/design/person-player.md,
 * from P2); a row of today's shape names none and is its own person's. "One
 * Player per group and Person" is a unique index made apart, `CONCURRENTLY`
 * (migration `20261211025605_person_player_indexes`), so Kit does not declare it.
 */
export const players = pgTable('players', frame(tables.players), () => [
  scopeCheck('players', `COALESCE('g:' || (body #>> '{groupId}'), 'p:' || key)`),
  uniqueIndex('players_code')
    .on(sql`code`)
    .where(sql`NOT gone AND code IS NOT NULL`),
])
/** Who someone is, the same in every group: only someone with an account has one. Its own scope. */
export const people = pgTable('people', frame(tables.people), () => [
  scopeCheck('people', `'p:' || key`),
  uniqueIndex('people_code')
    .on(sql`code`)
    .where(sql`NOT gone AND code IS NOT NULL`),
])
export const venues = pgTable('venues', frame(tables.venues), () => [
  scopeCheck('venues', `'v:' || key`),
  tombstoneCheck('venues'),
])
export const venueChanges = pgTable('venue_changes', frame(tables.venueChanges), () => [
  scopeCheck('venue_changes', `'v:' || venue_id`),
])
export const clubs = pgTable('clubs', frame(tables.clubs), () => [
  scopeCheck('clubs', `'c:' || key`),
])
export const bookings = pgTable('bookings', frame(tables.bookings), () => [
  scopeCheck('bookings', `'v:' || venue_id`),
])
export const venueMedia = pgTable('venue_media', frame(tables.venueMedia), () => [
  scopeCheck('venue_media', `'v:' || venue_id`),
])
export const groups = pgTable('groups', frame(tables.groups), () => [
  scopeCheck('groups', byGroup),
  tombstoneCheck('groups'),
])
/** Read by nothing since P3d; declared until P3e drops it (`retiredMemberships`). */
export const memberships = pgTable('memberships', frame(retiredMemberships), () => [
  scopeCheck('memberships', byGroup),
  uniqueIndex('memberships_person_once')
    .on(sql`group_id`, sql`player_id`)
    .where(sql`NOT gone`),
])
export const attributeChanges = pgTable('attribute_changes', frame(tables.attributeChanges), () => [
  scopeCheck('attribute_changes', byGroup),
])
export const invites = pgTable('invites', frame(tables.invites), () => [
  scopeCheck('invites', byGroup),
])
export const sessions = pgTable('sessions', frame(tables.sessions), () => [
  scopeCheck('sessions', byGroup),
  tombstoneCheck('sessions'),
  uniqueIndex('sessions_slug')
    .on(sql`slug`)
    .where(sql`NOT gone AND slug IS NOT NULL`),
])
export const attendances = pgTable('attendances', frame(tables.attendances), () => [
  scopeCheck('attendances', byGroup),
  uniqueIndex('attendances_answer_once')
    .on(sql`session_id`, sql`player_id`)
    .where(sql`NOT gone`),
])
export const teams = pgTable('teams', frame(tables.teams), () => [scopeCheck('teams', byGroup)])
export const nextMatches = pgTable('next_matches', frame(tables.nextMatches), () => [
  scopeCheck('next_matches', byGroup),
])
export const teamDrafts = pgTable('team_drafts', frame(tables.teamDrafts), () => [
  scopeCheck('team_drafts', byCompetition),
  tombstoneCheck('team_drafts'),
])
export const tallies = pgTable('tallies', frame(tables.tallies), () => [
  scopeCheck('tallies', byGroup),
])
export const ties = pgTable('ties', frame(tables.ties), () => [scopeCheck('ties', byGroup)])
export const matches = pgTable('matches', frame(tables.matches), () => [
  scopeCheck('matches', byCompetition),
  check('matches_one_context', sql`(session_id IS NULL) <> (competition_id IS NULL)`),
])
export const matchEvents = pgTable('match_events', frame(tables.matchEvents), () => [
  scopeCheck(
    'match_events',
    `CASE WHEN group_id IS NULL THEN 'k:' || substr(scope, 3) ELSE 'g:' || group_id END`,
  ),
])
export const ledger = pgTable('ledger', frame(tables.ledger), () => [
  scopeCheck('ledger', byGroup),
  check('ledger_amount_positive', sql`amount IS NULL OR amount > 0`),
  check('ledger_amount_unless_reversal', sql`(kind = 'reversal') = (amount IS NULL)`),
])
export const attachments = pgTable('attachments', frame(tables.attachments), () => [
  scopeCheck('attachments', byGroup),
])
export const photos = pgTable('photos', frame(tables.photos), () => [
  scopeCheck('photos', `'p:' || player_id`),
])
export const mediaFiles = pgTable('media_files', frame(tables.mediaFiles), () => [
  scopeCheck('media_files', `COALESCE('g:' || group_id, 'v:' || venue_id)`),
])
export const media = pgTable('media', frame(tables.media), () => [scopeCheck('media', byGroup)])
export const mediaNotes = pgTable('media_notes', frame(tables.mediaNotes), () => [
  scopeCheck('media_notes', byGroup),
])
export const pools = pgTable('pools', frame(tables.pools), () => [scopeCheck('pools', byGroup)])
export const paymentClaims = pgTable('payment_claims', frame(tables.paymentClaims), () => [
  scopeCheck('payment_claims', byGroup),
])
export const competitions = pgTable('competitions', frame(tables.competitions), () => [
  scopeCheck('competitions', `COALESCE('g:' || group_id, 'k:' || key)`),
  tombstoneCheck('competitions'),
  uniqueIndex('competitions_slug')
    .on(sql`slug`)
    .where(sql`NOT gone AND slug IS NOT NULL`),
])
export const rulings = pgTable('rulings', frame(tables.rulings), () => [
  scopeCheck('rulings', byCompetition),
])
export const competitionLog = pgTable('competition_log', frame(tables.competitionLog), () => [
  scopeCheck('competition_log', byCompetition),
])
export const noticesSeen = pgTable('notices_seen', frame(tables.noticesSeen), () => [
  scopeCheck('notices_seen', byCompetition),
])
export const series = pgTable('series', frame(tables.series), () => [
  scopeCheck('series', `COALESCE('g:' || group_id, 's:' || key)`),
])
export const polls = pgTable('polls', frame(tables.polls), () => [scopeCheck('polls', byGroup)])
export const competitionPolls = pgTable('competition_polls', frame(tables.competitionPolls), () => [
  scopeCheck('competition_polls', byCompetition),
])
export const vouches = pgTable('vouches', frame(tables.vouches), () => [
  scopeCheck('vouches', byGroup),
])
export const openCalls = pgTable('open_calls', frame(tables.openCalls), () => [
  scopeCheck('open_calls', byGroup),
])
export const availabilities = pgTable('availabilities', frame(tables.availabilities), () => [
  scopeCheck('availabilities', `'p:' || player_id`),
])
export const reviews = pgTable('reviews', frame(tables.reviews), () => [
  scopeCheck('reviews', byGroup),
])
export const overrides = pgTable('overrides', frame(tables.overrides), () => [
  scopeCheck('overrides', byGroup),
])
export const groupInvitations = pgTable('group_invitations', frame(tables.groupInvitations), () => [
  scopeCheck('group_invitations', byGroup),
])
export const playerLinks = pgTable('player_links', frame(tables.playerLinks), () => [
  scopeCheck('player_links', byGroup),
])

/** Memberships taken out of a group: read by nothing since P3d, declared until P3e drops it. */
export const removedMemberships = pgTable(removedTable, {
  key: text('key').primaryKey(),
  scope: text('scope').notNull(),
  groupId: text('group_id').generatedAlwaysAs(sql`body #>> '{groupId}'`),
  version: integer('version').notNull().default(1),
  gone: boolean('gone').notNull().default(false),
  body: jsonb('body').notNull(),
})

/** Every command id applied, once: a second apply of the same id cannot be stored. */
export const processedCommands = pgTable(processedTable, {
  commandId: text('command_id').primaryKey(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
})

/*
 * Subjects and versions (docs/design/data-loading.md sections 4 and 14). A
 * subject's version is the `seq` of the last write that moved it, kept by
 * that write's transaction after it took the head, so versions commit in
 * order. The indexes that read a subject's rows are made apart,
 * `CONCURRENTLY` (migration `..._subject_indexes`).
 */
export const subjectHeads = pgTable('subject_heads', {
  subject: text('subject').primaryKey(),
  version: bigint('version', { mode: 'number' }).notNull(),
})

/**
 * Each stored scope's head: the sequence number of the last write that
 * changed a row of it (C22.8 part 2, step 4; docs/design/notes/w25-handlers-move.md).
 * Written in the statement that writes the change row and `subject_heads`,
 * so it is whole up to `store_meta.scopes_seq`; a write that did not keep it
 * raises `scopes_floor`. The scoped runner will read it to know a group it
 * holds has not moved; nothing reads it yet.
 */
export const scopeHeads = pgTable('scope_heads', {
  scope: text('scope').primaryKey(),
  seq: bigint('seq', { mode: 'number' }).notNull(),
})

/** One row per write, subject and row it changed: `gone` when the row left the subject. */
export const subjectChanges = pgTable(
  'subject_changes',
  {
    subject: text('subject').notNull(),
    seq: bigint('seq', { mode: 'number' }).notNull(),
    resource: text('resource').notNull(),
    key: text('key').notNull(),
    gone: boolean('gone').notNull(),
  },
  (table) => [
    primaryKey({
      name: 'subject_changes_pkey',
      columns: [table.subject, table.seq, table.resource, table.key],
    }),
    index('subject_changes_seq').on(table.seq),
  ],
)
