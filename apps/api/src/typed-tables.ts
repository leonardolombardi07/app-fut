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
  players: { table: 'players', derived: [text('code', 'code')] },
  people: { table: 'people', derived: [text('code', 'code')] },
  venues: { table: 'venues', deletable: 'venue' },
  venueChanges: { table: 'venue_changes', derived: [venueId] },
  clubs: { table: 'clubs' },
  bookings: { table: 'bookings', derived: [venueId, groupId] },
  venueMedia: { table: 'venue_media', derived: [venueId] },
  groups: { table: 'groups', deletable: 'group', derived: [text('group_id', 'id')] },
  attributeChanges: {
    table: 'attribute_changes',

    appendOnly: true,
    derived: [groupId, text('membership_id', 'membershipId')],
  },
  invites: { table: 'invites', derived: [groupId] },
  sessions: {
    table: 'sessions',

    deletable: 'session',
    derived: [groupId, text('slug', 'slug')],
  },
  attendances: { table: 'attendances', derived: [sessionId, playerId] },
  teams: { table: 'teams', derived: [sessionId] },
  nextMatches: { table: 'next_matches', derived: [sessionId] },
  teamDrafts: {
    table: 'team_drafts',

    deletable: 'teamDraft',
    derived: [
      text('session_id', 'context,sessionId'),
      text('competition_id', 'context,competitionId'),
    ],
  },
  tallies: { table: 'tallies', appendOnly: true, derived: [sessionId] },
  ties: { table: 'ties', derived: [groupId] },
  matches: {
    table: 'matches',

    derived: [
      text('session_id', 'context,sessionId'),
      text('competition_id', 'context,competitionId'),
    ],
  },
  matchEvents: {
    table: 'match_events',

    appendOnly: true,
    derived: [text('match_id', 'matchId')],
  },
  ledger: {
    table: 'ledger',

    appendOnly: true,
    derived: [
      groupId,
      text('kind', 'kind'),
      { column: 'amount', from: `(body #>> '{amount}')::bigint`, type: 'bigint' },
    ],
  },
  attachments: { table: 'attachments', derived: [groupId] },
  photos: { table: 'photos', derived: [playerId] },
  mediaFiles: {
    table: 'media_files',

    derived: [text('group_id', 'owner,groupId'), text('venue_id', 'owner,venueId')],
  },
  media: { table: 'media', derived: [groupId] },
  mediaNotes: { table: 'media_notes', derived: [text('media_id', 'mediaId')] },
  pools: { table: 'pools', derived: [groupId] },
  /* Updated in place once (pending to decided): not append-only, unlike the ledger it feeds. */
  paymentClaims: { table: 'payment_claims', derived: [groupId, playerId] },
  competitions: {
    table: 'competitions',

    deletable: 'competition',
    derived: [groupId, text('slug', 'slug')],
  },
  rulings: { table: 'rulings', appendOnly: true, derived: [competitionId] },
  competitionLog: {
    table: 'competition_log',

    appendOnly: true,
    derived: [competitionId],
  },
  noticesSeen: { table: 'notices_seen', derived: [competitionId, playerId] },
  series: { table: 'series', derived: [groupId] },
  polls: { table: 'polls', derived: [sessionId] },
  competitionPolls: { table: 'competition_polls', derived: [competitionId] },
  vouches: { table: 'vouches', derived: [groupId, playerId] },
  openCalls: { table: 'open_calls', derived: [groupId] },
  /*
   * Whose post it is: a Person, `personId` since C30.15's write release
   * (`playerId` before); its scope check reads either name from the body, and
   * `availabilities_by_person` indexes the new one. `player_id` is empty on a
   * row of the new name and goes, with its index, once no build reads a post
   * stored as `playerId`.
   */
  availabilities: { table: 'availabilities', derived: [playerId] },
  reviews: { table: 'reviews', derived: [groupId, playerId] },
  overrides: { table: 'overrides', appendOnly: true, derived: [groupId] },
  groupInvitations: {
    table: 'group_invitations',

    derived: [groupId, playerId],
  },
  /* A log: a line is never changed, except re-pointed by a join (`app.rewrite`). */
  playerLinks: {
    table: 'player_links',

    appendOnly: true,
    derived: [groupId, playerId, text('person_id', 'personId')],
  },
  /*
   * A poll's ballots as rows (C30.11): placed by their context as a match is,
   * read by their poll. `group_id` is written through the day or championship.
   */
  ballots: {
    table: 'ballots',
    derived: [
      text('session_id', 'context,sessionId'),
      text('competition_id', 'context,competitionId'),
      text('poll_id', 'pollId'),
    ],
  },
  /*
   * A call's applications as rows (C30.12): its group's, read by their call;
   * who and in what state, so a hired reader's calls are found by key
   * (`hired` in subjects.ts) as `open_calls_by_accepted` finds an array's.
   */
  callApplications: {
    table: 'call_applications',
    derived: [
      groupId,
      text('call_id', 'callId'),
      text('applicant_id', 'applicantId'),
      text('status', 'status'),
    ],
  },
} as const satisfies Record<ResourceName, TableSpec>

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
