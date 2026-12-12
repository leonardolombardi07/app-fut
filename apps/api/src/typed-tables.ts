import { type ResourceName } from '@repo/domain'

/*
 * The typed store's tables, one per resource of the contract, described once
 * for both sides: `typed-schema.ts` (read by Drizzle Kit only) declares them
 * from this, and the typed engine (`typed-store.ts`) reads and writes them by
 * it. Plain data, no Drizzle: the server never imports the schema.
 *
 * docs/backend.md, "Typed store", says why the rows stay JSON and which
 * columns the database enforces.
 */

/** A column the database derives from the row itself, so it can never disagree with it. */
export type Derived = {
  column: string
  /** The SQL expression over `body`. */
  from: string
  type: 'text' | 'bigint'
}

export type TableSpec = {
  table: string
  /** Kept as the history it is: the database refuses to change or delete a row (`app.rewrite` aside). */
  appendOnly?: true
  /** One of the five things that can be deleted: the tombstone is two columns of its row. */
  deletable?: DeletionKind
  /**
   * Columns derived from the row. Where `group_id` is among them the row says
   * its group; elsewhere the store writes `group_id` (through the parent, or
   * none for a shared thing).
   */
  derived?: readonly Derived[]
  /**
   * Whose a row is. `group`: the row says it (`groupId`); `self`: the row is
   * the group; `parent`: through the row it belongs to (`scopeOfRow`); the
   * rest are shared things, each its own scope.
   */
  owner: 'group' | 'self' | 'parent' | 'player' | 'venue' | 'club'
}

/** What `markDeleted` can name, and the table that holds its tombstone. */
export type DeletionKind = 'session' | 'competition' | 'group' | 'venue' | 'teamDraft'

function text(column: string, path: string): Derived {
  return { column, from: `body #>> '{${path}}'`, type: 'text' }
}

const groupId = text('group_id', 'groupId')
const sessionId = text('session_id', 'sessionId')
const competitionId = text('competition_id', 'competitionId')
const playerId = text('player_id', 'playerId')
const venueId = text('venue_id', 'venueId')

export const tables = {
  players: { table: 'players', owner: 'player', derived: [text('code', 'code')] },
  people: { table: 'people', owner: 'player', derived: [text('code', 'code')] },
  venues: { table: 'venues', owner: 'venue', deletable: 'venue' },
  venueChanges: { table: 'venue_changes', owner: 'venue', derived: [venueId] },
  clubs: { table: 'clubs', owner: 'club' },
  bookings: { table: 'bookings', owner: 'venue', derived: [venueId, groupId] },
  venueMedia: { table: 'venue_media', owner: 'venue', derived: [venueId] },
  groups: { table: 'groups', owner: 'self', deletable: 'group', derived: [text('group_id', 'id')] },
  attributeChanges: {
    table: 'attribute_changes',
    owner: 'group',
    appendOnly: true,
    derived: [groupId, text('membership_id', 'membershipId')],
  },
  invites: { table: 'invites', owner: 'group', derived: [groupId] },
  sessions: {
    table: 'sessions',
    owner: 'group',
    deletable: 'session',
    derived: [groupId, text('slug', 'slug')],
  },
  attendances: { table: 'attendances', owner: 'parent', derived: [sessionId, playerId] },
  teams: { table: 'teams', owner: 'parent', derived: [sessionId] },
  nextMatches: { table: 'next_matches', owner: 'parent', derived: [sessionId] },
  teamDrafts: {
    table: 'team_drafts',
    owner: 'parent',
    deletable: 'teamDraft',
    derived: [
      text('session_id', 'context,sessionId'),
      text('competition_id', 'context,competitionId'),
    ],
  },
  tallies: { table: 'tallies', owner: 'parent', appendOnly: true, derived: [sessionId] },
  ties: { table: 'ties', owner: 'group', derived: [groupId] },
  matches: {
    table: 'matches',
    owner: 'parent',
    derived: [
      text('session_id', 'context,sessionId'),
      text('competition_id', 'context,competitionId'),
    ],
  },
  matchEvents: {
    table: 'match_events',
    owner: 'parent',
    appendOnly: true,
    derived: [text('match_id', 'matchId')],
  },
  ledger: {
    table: 'ledger',
    owner: 'group',
    appendOnly: true,
    derived: [
      groupId,
      text('kind', 'kind'),
      { column: 'amount', from: `(body #>> '{amount}')::bigint`, type: 'bigint' },
    ],
  },
  attachments: { table: 'attachments', owner: 'group', derived: [groupId] },
  photos: { table: 'photos', owner: 'player', derived: [playerId] },
  mediaFiles: {
    table: 'media_files',
    owner: 'parent',
    derived: [text('group_id', 'owner,groupId'), text('venue_id', 'owner,venueId')],
  },
  media: { table: 'media', owner: 'group', derived: [groupId] },
  mediaNotes: { table: 'media_notes', owner: 'parent', derived: [text('media_id', 'mediaId')] },
  pools: { table: 'pools', owner: 'group', derived: [groupId] },
  /* Updated in place once (pending to decided): not append-only, unlike the ledger it feeds. */
  paymentClaims: { table: 'payment_claims', owner: 'group', derived: [groupId, playerId] },
  competitions: {
    table: 'competitions',
    owner: 'group',
    deletable: 'competition',
    derived: [groupId, text('slug', 'slug')],
  },
  rulings: { table: 'rulings', owner: 'parent', appendOnly: true, derived: [competitionId] },
  competitionLog: {
    table: 'competition_log',
    owner: 'parent',
    appendOnly: true,
    derived: [competitionId],
  },
  noticesSeen: { table: 'notices_seen', owner: 'parent', derived: [competitionId, playerId] },
  series: { table: 'series', owner: 'group', derived: [groupId] },
  polls: { table: 'polls', owner: 'parent', derived: [sessionId] },
  competitionPolls: { table: 'competition_polls', owner: 'parent', derived: [competitionId] },
  vouches: { table: 'vouches', owner: 'group', derived: [groupId, playerId] },
  openCalls: { table: 'open_calls', owner: 'group', derived: [groupId] },
  availabilities: { table: 'availabilities', owner: 'player', derived: [playerId] },
  reviews: { table: 'reviews', owner: 'group', derived: [groupId, playerId] },
  overrides: { table: 'overrides', owner: 'group', appendOnly: true, derived: [groupId] },
  groupInvitations: {
    table: 'group_invitations',
    owner: 'group',
    derived: [groupId, playerId],
  },
  /* A log: a line is never changed, except re-pointed by a join (`app.rewrite`). */
  playerLinks: {
    table: 'player_links',
    owner: 'group',
    appendOnly: true,
    derived: [groupId, playerId, text('person_id', 'personId')],
  },
} as const satisfies Record<ResourceName, TableSpec>

/*
 * The membership tables, read by nothing since P3d: a member's standing is
 * their Player's. Declared for Drizzle Kit alone, so that it knows the
 * database as it is, until the release after P3d drops them (P3e,
 * docs/design/person-player.md section 10d): P3c, P3d's rollback target,
 * still reads them.
 */
export const retiredMemberships = {
  table: 'memberships',
  owner: 'group',
  derived: [groupId, playerId],
} as const satisfies TableSpec
export const removedTable = 'removed_memberships'

/** Each subject's version: the sequence number of the last write that moved it. */
export const subjectHeadsTable = 'subject_heads'

/** Each stored scope's head: the sequence number of the last write that changed a row of it. */
export const scopeHeadsTable = 'scope_heads'

/** What each write did to each subject, for "since" (pruned after 30 days). */
export const subjectChangesTable = 'subject_changes'

/** Command ids applied: the key makes a second apply of one id impossible. */
export const processedTable = 'processed_commands'

export const deletionTables = {
  session: 'sessions',
  competition: 'competitions',
  group: 'groups',
  venue: 'venues',
  teamDraft: 'teamDrafts',
} as const satisfies Record<DeletionKind, ResourceName>
