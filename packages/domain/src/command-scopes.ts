import { type CommandData, type CommandName, type ResourceName } from './contract'
import { renamedValue } from './renamed-input'

/*
 * What each command reads, from its input alone (C22.8 part 2,
 * docs/design/notes/w25-handlers-move.md section 3). Beside the contract,
 * like `command-permissions.ts`: a fact about a command that needs no
 * database, so the API's loader, the scope guard and the browser (a prefetch,
 * the outbox) can all ask it. Every command has an entry (`satisfies` below
 * fails to compile without one).
 *
 * The vocabulary is the subjects' (data-loading.md section 14): a group's
 * `core`, a `game` (one day or one championship), a group's `history` cut in
 * three parts, the directory's venues, other people, and probes (yes-or-no
 * questions about the whole store, each answered by an index). Who acts (the
 * actor's own Person, Players, memberships and availabilities) is read by
 * every command and is never declared. Any row whose key is in the input is
 * read by key, fresh, whatever its scope: a taken id, a venue named in a
 * place, a photo.
 */

/** A row the loader resolves to the group, the day or championship, or the venue it sits in, by its parents. */
export type ScopeRef =
  | { readonly group: string }
  | { readonly row: ResourceName; readonly id: string }
  /** A membership by its id or its Player's: the Player that holds it (`players.membership_id`). */
  | { readonly membership: string }

/**
 * A group's history, in three parts because no command needs all of it:
 * `money` (the ledger, payment claims, attachments), `media` (media, notes,
 * files) and `record` (its finished days and everything in them, attribute
 * changes, reviews, overrides: the only part that grows without bound).
 */
export const historyParts = ['money', 'media', 'record'] as const
export type HistoryPart = (typeof historyParts)[number]

/** A question about the whole store, answered by an index (section 3, the hard cases). */
export const scopeProbes = [
  /** [a] A session or championship address (or a former one) is free across every group. */
  'addressFree',
  /** [b] A Person's or Player's code is free. */
  'codeFree',
  /** [e] A venue or one court is in use by any session, championship, match, group or booking. */
  'venueInUse',
  /** [g] The bookings a session, championship or group holds, and a court's bookings. */
  'courtsHeld',
  /** [f] Who may edit a venue: the groups the actor runs, the clubs they manage. */
  'venueReach',
  /** [k] The days the actor was hired for, from the open calls. */
  'hiredDays',
  /** [n] The championships of a series. */
  'seriesCups',
] as const
export type ScopeProbe = (typeof scopeProbes)[number]

/**
 * An answer a command asks by name instead of reading rows (decision 15):
 * computed from a narrow query with the same `@repo/domain` function, and
 * never handed over as rows (section 8, "Facts").
 */
export const scopeFacts = [
  /** [s] What an entry policy asks about one person in one group: games, show-up rate, vouch, debt. */
  'trustProfile',
  /** [r] Everyone who ever answered a day of the group: with its members, who may be a party in its caixa. */
  'attendees',
  /** [h] What the network may know about someone, across groups. */
  'networkCard',
] as const
export type ScopeFact = (typeof scopeFacts)[number]

/**
 * A stored scope a command writes that its input's rows do not place, so the
 * scoped runner locks it before planning (`guessScopes` in `apps/api`);
 * without it the plan finds the scope unlocked and runs again holding it.
 * The groups a declaration's `core` and `whole` name, and a membership's
 * group, are locked from the declaration itself and need no entry here.
 * `me`: the actor's own Person. `people`: the Persons of the people it names
 * (a person named only to be read, such as a payer, is not locked).
 * `address`: the one address lock (a day or championship gets or changes an
 * address).
 */
export type ScopeWrite = 'me' | 'people' | 'address'

export type ScopeAsk = {
  /** Groups whose core is read: the group, its Players and memberships, invites, ties, pools, series, vouches, open calls, competitions, open sessions. */
  readonly core?: readonly ScopeRef[]
  /** Days or championships read whole: a session or competition, or a match, draft, poll, call or row of one. */
  readonly game?: readonly ScopeRef[]
  /** Parts of a group's history. */
  readonly history?: readonly { readonly of: ScopeRef; readonly parts: readonly HistoryPart[] }[]
  /** Groups read and written whole: every part of them (a Player folded into another, `repointGroup`). */
  readonly whole?: readonly ScopeRef[]
  /** Venues read whole: the venue, its changes, media, clubs and bookings. A venue, or a court's booking, media or club row. */
  readonly venues?: readonly ScopeRef[]
  /** Other people (Persons or Players of any group, or a membership's Player), read by key with their own rows. */
  readonly people?: readonly (string | ScopeRef)[]
  readonly probes?: readonly ScopeProbe[]
  readonly facts?: readonly ScopeFact[]
  /** Stored scopes it writes that neither its input's rows nor its groups place. */
  readonly writes?: readonly ScopeWrite[]
}

function group(id: string): ScopeRef {
  return { group: id }
}

function row(resource: ResourceName, id: string): ScopeRef {
  return { row: resource, id }
}

function membership(id: string): ScopeRef {
  return { membership: id }
}

/** A member named by their Player (C30.15) or, by older builds, their membership. */
function member(input: {
  playerId?: string | undefined
  membershipId?: string | undefined
}): ScopeRef {
  return input.playerId === undefined
    ? membership(renamedValue(undefined, input.membershipId))
    : row('players', input.playerId)
}

/** The refs given, without the absent ones (an optional id in the input). */
function refs(...given: readonly (ScopeRef | undefined)[]): ScopeRef[] {
  return given.filter((ref): ref is ScopeRef => ref !== undefined)
}

function optional(resource: ResourceName, id: string | undefined): ScopeRef | undefined {
  return id === undefined ? undefined : row(resource, id)
}

function ids(...given: readonly (string | undefined | null)[]): string[] {
  return given.filter((id): id is string => typeof id === 'string')
}

/** A group's core and nothing else of it. */
function coreOf(ref: ScopeRef): ScopeAsk {
  return { core: [ref] }
}

/** A group's core and one day or championship of it. */
function gameOf(ref: ScopeRef): ScopeAsk {
  return { core: [ref], game: [ref] }
}

/** A group's core and parts of its history. */
function historyOf(ref: ScopeRef, ...parts: HistoryPart[]): ScopeAsk {
  return { core: [ref], history: [{ of: ref, parts }] }
}

/** A venue and who may edit it. */
function venueOf(ref: ScopeRef): ScopeAsk {
  return { venues: [ref], probes: ['venueReach'] }
}

function session(id: string): ScopeRef {
  return row('sessions', id)
}

function competition(id: string): ScopeRef {
  return row('competitions', id)
}

function match(id: string): ScopeRef {
  return row('matches', id)
}

function call(id: string): ScopeRef {
  return row('openCalls', id)
}

/** The day or championship of what a review is about. */
function reviewed(about: CommandData<'reviewPlayer'>['about']): ScopeRef | undefined {
  if (about === undefined) return undefined
  switch (about.kind) {
    case 'session':
      return session(about.sessionId)
    case 'match':
      return match(about.matchId)
    case 'competition':
    case 'day':
      return competition(about.competitionId)
  }
}

/** The day or championship a media item belongs to. */
function mediaContext(context: CommandData<'addMedia'>['context']): ScopeRef {
  return context.kind === 'session'
    ? session(context.sessionId)
    : competition(context.competitionId)
}

export const commandScopes = {
  /* A person and a group: `p:` and `g:` together (section 3, [i]) */
  createGroup: (input) => coreOf(group(input.groupId)),
  addPlayers: (input) => ({
    core: [group(input.groupId)],
    people: ids(...input.players.map((player) => player.from?.playerId)),
  }),
  updatePlayer: (input) => ({ core: [row('players', input.playerId)], people: [input.playerId] }),
  claimProfile: (input) => ({
    core: [row('players', input.playerId)],
    people: [input.playerId],
    /* The claimant's own Person takes the profile. */
    writes: ['me'],
  }),
  joinByInvite: (input) => ({
    core: [row('invites', input.inviteId)],
    game: refs(row('invites', input.inviteId), optional('sessions', input.sessionId)),
  }),
  inviteToGroup: (input) => ({
    core: [group(input.groupId)],
    people: ids(input.personId, input.playerId, input.linkPlayerId),
  }),
  inviteToCall: (input) => ({
    ...gameOf(call(input.callId)),
    people: ids(input.personId, input.playerId),
  }),
  withdrawApplication: (input) => ({
    ...gameOf(call(input.callId)),
    people: ids(input.applicantId, input.playerId),
  }),
  decideApplication: (input) => ({
    ...gameOf(call(input.callId)),
    people: ids(input.applicantId, input.playerId),
  }),
  answerInvitation: (input) => gameOf(call(input.callId)),
  applyToCall: (input) => ({
    ...gameOf(call(input.callId)),
    facts: ['trustProfile', 'networkCard'],
  }),
  /* A Player folded into another: the one honest whole-group write ([j]) */
  linkPlayer: (input) => ({ whole: [row('players', input.playerId)], people: [input.playerId] }),
  mergePlayers: (input) => ({ whole: [group(input.groupId)] }),
  answerGroupInvitation: (input) => ({ whole: [row('groupInvitations', input.invitationId)] }),

  /* The actor alone */
  updatePerson: () => ({ writes: ['me'] }),
  setContact: () => ({ writes: ['me'] }),
  verifyIdentity: (input) => ({ people: [input.playerId], writes: ['people'] }),
  postAvailability: () => ({ writes: ['me'] }),
  withdrawAvailability: () => ({ writes: ['me'] }),
  setPersonCode: () => ({ probes: ['codeFree'], writes: ['me'] }),
  /* Each group's core: the person's Players there, and who else organizes it. */
  requestErasure: (input) => ({ core: input.groupIds.map(group), writes: ['me'] }),
  /* And whether the code held aside is still free to give back. */
  cancelErasure: (input) => ({
    core: input.groupIds.map(group),
    probes: ['codeFree'],
    writes: ['me'],
  }),
  /*
   * Every group where something of theirs is, whole: their Players, the
   * vouches they gave, invitations, applications and tags in media.
   */
  erasePerson: (input) => ({
    whole: [
      ...input.groupIds,
      ...input.unusedUploads.flatMap((upload) =>
        upload.kind === 'attachment'
          ? [upload.groupId]
          : upload.kind === 'mediaFile' && upload.owner.kind === 'group'
            ? [upload.owner.groupId]
            : [],
      ),
    ].map(group),
    /* An unused photo is kept under the Player it was taken for, who may not exist. */
    people: input.unusedUploads.flatMap((upload) =>
      upload.kind === 'photo' ? [upload.playerId] : [],
    ),
    venues: input.unusedUploads.flatMap((upload) =>
      upload.kind === 'mediaFile' && upload.owner.kind === 'venue'
        ? [row('venues', upload.owner.venueId)]
        : [],
    ),
    writes: ['me'],
  }),

  /* A group's core */
  removeMember: (input) => ({
    core: [member(input)],
    people: [member(input)],
  }),
  restoreMember: (input) => ({
    core: [member(input)],
    people: [member(input)],
  }),
  unlinkPlayer: (input) => ({ core: [row('players', input.playerId)], people: [input.playerId] }),
  /* The group whole: its Players and log of links give the next N; the Player's own scope for its photos. */
  restoreOrganizer: (input) => coreOf(group(input.groupId)),
  forgetPlayer: (input) => ({ whole: [group(input.groupId)], people: [input.playerId] }),
  setEntryPolicy: (input) => coreOf(group(input.groupId)),
  setGroupTimeZone: (input) => coreOf(group(input.groupId)),
  setKeeperView: (input) => coreOf(group(input.groupId)),
  setAttributes: (input) => ({
    core: [member(input)],
    people: [member(input)],
  }),
  saveAttributes: (input) => coreOf(group(input.groupId)),
  setPlaystyles: (input) => ({
    core: [member(input)],
    people: [member(input)],
  }),
  setTie: (input) => coreOf(group(input.groupId)),
  setGroupIdentity: (input) => coreOf(group(input.groupId)),
  setGroupRotation: (input) => coreOf(group(input.groupId)),
  setGroupFees: (input) => coreOf(group(input.groupId)),
  setGroupSlot: (input) => coreOf(group(input.groupId)),
  removeGroupSlot: (input) => coreOf(group(input.groupId)),
  setMainSlot: (input) => coreOf(group(input.groupId)),
  setLedgerSettings: (input) => coreOf(group(input.groupId)),
  createInvite: (input) => coreOf(group(input.groupId)),
  revokeInvite: (input) => coreOf(row('invites', input.inviteId)),
  vouchFor: (input) => coreOf(group(input.groupId)),
  closeCall: (input) => gameOf(call(input.callId)),
  openCall: (input) => ({
    core: [group(input.groupId)],
    game: [input.kind === 'session' ? session(input.sessionId) : competition(input.competitionId)],
  }),
  withdrawGroupInvitation: (input) => coreOf(row('groupInvitations', input.invitationId)),
  restoreGroup: (input) => ({ whole: [group(input.groupId)] }),
  createSession: (input) => ({
    core: [group(input.groupId)],
    game: [session(input.sessionId)],
    probes: ['addressFree'],
  }),

  /* A group's core and one day */
  updateSession: (input) => gameOf(session(input.sessionId)),
  setSessionTiming: (input) => gameOf(session(input.sessionId)),
  setSessionTimes: (input) => gameOf(session(input.sessionId)),
  renameSession: (input) => gameOf(session(input.sessionId)),
  setSessionAddress: (input) => ({ ...gameOf(session(input.sessionId)), probes: ['addressFree'] }),
  setSessionDescription: (input) => gameOf(session(input.sessionId)),
  setSessionRules: (input) => gameOf(session(input.sessionId)),
  setSessionTeamSize: (input) => gameOf(session(input.sessionId)),
  setSessionMatchLength: (input) => gameOf(session(input.sessionId)),
  setSessionCapacity: (input) => gameOf(session(input.sessionId)),
  setSessionRotation: (input) => gameOf(session(input.sessionId)),
  setSessionPlaces: (input) => gameOf(session(input.sessionId)),
  saveTally: (input) => gameOf(session(input.sessionId)),
  markPresence: (input) => gameOf(row('attendances', input.attendanceId)),
  startSession: (input) => gameOf(session(input.sessionId)),
  reopenSession: (input) => gameOf(session(input.sessionId)),
  reinstateSession: (input) => gameOf(session(input.sessionId)),
  changeTeams: (input) => gameOf(session(input.sessionId)),
  planNextMatch: (input) => gameOf(session(input.sessionId)),
  restoreSession: (input) => gameOf(session(input.sessionId)),
  startSessionMatch: (input) => gameOf(session(input.sessionId)),
  recordMatch: (input) => gameOf(session(input.sessionId)),
  castVote: (input) => ({ ...gameOf(row('polls', input.pollId)), probes: ['hiredDays'] }),
  submitBallot: (input) => ({ ...gameOf(session(input.sessionId)), probes: ['hiredDays'] }),
  closePoll: (input) => gameOf(row('polls', input.pollId)),

  /* A group's core and the day or championship of a match, draft or call */
  startMatch: (input) => gameOf(match(input.matchId)),
  finishMatch: (input) => gameOf(match(input.matchId)),
  restoreMatch: (input) => gameOf(match(input.matchId)),
  reopenMatch: (input) => gameOf(match(input.matchId)),
  discardMatch: (input) => gameOf(match(input.matchId)),
  resetGame: (input) => gameOf(match(input.matchId)),
  setMatchColours: (input) => gameOf(match(input.matchId)),
  setMatchPlace: (input) => gameOf(match(input.matchId)),
  setMatchTimes: (input) => gameOf(match(input.matchId)),
  swapMatchSides: (input) => gameOf(match(input.matchId)),
  setMatchGoalLimit: (input) => gameOf(match(input.matchId)),
  correctLineups: (input) => gameOf(match(input.matchId)),
  recordGoal: (input) => gameOf(match(input.matchId)),
  recordOwnGoal: (input) => gameOf(match(input.matchId)),
  recordMoment: (input) => gameOf(match(input.matchId)),
  recordSubstitution: (input) => gameOf(match(input.matchId)),
  recordCard: (input) => gameOf(match(input.matchId)),
  voidEvent: (input) => gameOf(match(input.matchId)),
  amendEvent: (input) => gameOf(match(input.matchId)),
  recordDecider: (input) => gameOf(match(input.matchId)),
  recordPeriod: (input) => gameOf(match(input.matchId)),
  recordClock: (input) => gameOf(match(input.matchId)),
  recordShootout: (input) => gameOf(match(input.matchId)),
  recordKick: (input) => gameOf(match(input.matchId)),
  amendKick: (input) => gameOf(match(input.matchId)),
  claimGoal: (input) => gameOf(match(input.matchId)),
  confirmClaim: (input) => gameOf(match(input.matchId)),
  rejectClaim: (input) => gameOf(match(input.matchId)),
  recordWalkover: (input) => gameOf(match(input.matchId)),
  abandonMatch: (input) => gameOf(match(input.matchId)),
  createTeamDraft: (input) => gameOf(session(input.sessionId)),
  createCompetitionTeamDraft: (input) => gameOf(competition(input.competitionId)),
  changeTeamDraft: (input) => gameOf(row('teamDrafts', input.draftId)),
  renameTeamDraft: (input) => gameOf(row('teamDrafts', input.draftId)),
  removeTeamDraft: (input) => gameOf(row('teamDrafts', input.draftId)),
  restoreTeamDraft: (input) => gameOf(row('teamDrafts', input.draftId)),

  /* A group's core and one championship; a new group's, as `createGroup` reads it */
  createCompetition: (input) => ({
    core: refs(
      input.groupId === undefined ? undefined : group(input.groupId),
      input.newGroup === undefined ? undefined : group(input.newGroup.groupId),
    ),
    game: [competition(input.competitionId)],
    probes: ['addressFree'],
    /* It always gets an address; a new group is locked from `core`. */
    writes: ['address'],
  }),
  changeCompetitionPlayers: (input) => gameOf(competition(input.competitionId)),
  changeCompetitionTeams: (input) => gameOf(competition(input.competitionId)),
  scheduleCompetitionMatch: (input) => gameOf(competition(input.competitionId)),
  planMatches: (input) => gameOf(competition(input.competitionId)),
  issueRuling: (input) => gameOf(competition(input.competitionId)),
  changeStages: (input) => gameOf(competition(input.competitionId)),
  changeCompetitionSettings: (input) => gameOf(competition(input.competitionId)),
  setCompetitionDates: (input) => gameOf(competition(input.competitionId)),
  setCompetitionAddress: (input) => ({
    ...gameOf(competition(input.competitionId)),
    probes: ['addressFree'],
  }),
  updateCompetition: (input) => gameOf(competition(input.competitionId)),
  setCompetitionDescription: (input) => gameOf(competition(input.competitionId)),
  submitCompetitionBallot: (input) => gameOf(competition(input.competitionId)),
  closeCompetitionVote: (input) => gameOf(competition(input.competitionId)),
  setCompetitionPlaces: (input) => gameOf(competition(input.competitionId)),
  markNoticesSeen: (input) => gameOf(competition(input.competitionId)),
  restoreCompetition: (input) => gameOf(competition(input.competitionId)),
  /* Several championships at once ([n]) */
  createSeries: (input) => ({
    core: input.divisions.map(competition),
    game: input.divisions.map(competition),
  }),
  startSeason: (input) => ({
    core: [row('series', input.seriesId)],
    game: input.divisions.map((division) => competition(division.competitionId)),
    probes: ['seriesCups', 'addressFree'],
  }),

  /* A group's core and its money */
  refusePaymentClaim: (input) => historyOf(row('paymentClaims', input.claimId), 'money'),
  withdrawPaymentClaim: (input) => historyOf(row('paymentClaims', input.claimId), 'money'),
  /* + who may be a party: the group's members and everyone who ever answered a day ([r], a fact) */
  registerPayment: (input) => ({
    ...historyOf(group(input.groupId), 'money'),
    game: refs(optional('competitions', input.competitionId)),
    facts: ['attendees'],
  }),
  claimPayment: (input) => ({
    ...historyOf(group(input.groupId), 'money'),
    game: refs(optional('competitions', input.competitionId)),
    facts: ['attendees'],
  }),
  confirmPaymentClaim: (input) => ({
    ...historyOf(row('paymentClaims', input.claimId), 'money'),
    facts: ['attendees'],
  }),
  addCharge: (input) => ({
    ...historyOf(group(input.groupId), 'money'),
    game: refs(optional('competitions', input.competitionId)),
    facts: ['attendees'],
  }),
  recordExpense: (input) => ({
    ...historyOf(group(input.groupId), 'money'),
    game: refs(optional('competitions', input.competitionId)),
    facts: ['attendees'],
  }),
  /* The standing opening, and the one it corrects, are the group's money */
  recordOpening: (input) => historyOf(group(input.groupId), 'money'),
  createPool: (input) => ({ ...historyOf(group(input.groupId), 'money'), facts: ['attendees'] }),
  editPool: (input) => ({
    ...historyOf(row('pools', input.poolId), 'money'),
    facts: ['attendees'],
  }),
  reverseEntry: (input) => historyOf(row('ledger', input.targetId), 'money'),
  chargeMonthly: (input) => historyOf(group(input.groupId), 'money'),
  /* + one day */
  chargeDropIns: (input) => ({
    ...historyOf(session(input.sessionId), 'money'),
    game: [session(input.sessionId)],
  }),
  splitCourt: (input) => ({
    ...historyOf(session(input.sessionId), 'money'),
    game: [session(input.sessionId)],
  }),
  setSessionCourtCost: (input) => ({
    ...historyOf(session(input.sessionId), 'money'),
    game: [session(input.sessionId)],
  }),
  finishSession: (input) => ({
    ...historyOf(session(input.sessionId), 'money'),
    game: [session(input.sessionId)],
  }),

  /* A group's core and its media */
  removeMedia: (input) => historyOf(row('media', input.mediaId), 'media'),
  restoreMedia: (input) => historyOf(row('media', input.mediaId), 'media'),
  addMediaNote: (input) => historyOf(row('media', input.mediaId), 'media'),
  editMediaNote: (input) => historyOf(row('mediaNotes', input.noteId), 'media'),
  removeMediaNote: (input) => historyOf(row('mediaNotes', input.noteId), 'media'),
  restoreMediaNote: (input) => historyOf(row('mediaNotes', input.noteId), 'media'),
  /* + the match and its events, in its day or championship */
  addMedia: (input) => ({
    ...historyOf(mediaContext(input.context), 'media'),
    game: [mediaContext(input.context)],
  }),
  editMedia: (input) => ({
    ...historyOf(row('media', input.mediaId), 'media'),
    game: [row('media', input.mediaId)],
  }),

  /* A group's core and its record */
  answerSession: (input) => ({ ...gameOf(session(input.sessionId)), facts: ['trustProfile'] }),
  reviewPlayer: (input) => ({
    ...historyOf(group(input.groupId), 'record'),
    game: refs(reviewed(input.about)),
  }),
  withdrawReview: (input) => historyOf(row('reviews', input.reviewId), 'record'),

  /* A venue (and the groups the actor runs, [f]) */
  createVenue: (input) => venueOf(row('venues', input.venueId)),
  editVenue: (input) => venueOf(row('venues', input.venueId)),
  setVenueTimeZone: (input) => venueOf(row('venues', input.venueId)),
  setCourt: (input) => venueOf(row('venues', input.venueId)),
  setVenueStaff: (input) => venueOf(row('venues', input.venueId)),
  removeVenueStaff: (input) => venueOf(row('venues', input.venueId)),
  setCourtRate: (input) => venueOf(row('venues', input.venueId)),
  removeCourtRate: (input) => venueOf(row('venues', input.venueId)),
  addClubManager: (input) => ({
    ...venueOf(row('clubs', input.clubId)),
    people: ids(input.personId, input.playerId),
  }),
  removeClubManager: (input) => ({
    ...venueOf(row('clubs', input.clubId)),
    people: ids(input.personId, input.playerId),
  }),
  /* A booking a group asked for sits in that group too: answering it writes there. */
  decideBooking: (input) => ({
    ...venueOf(row('bookings', input.bookingId)),
    core: [row('bookings', input.bookingId)],
  }),
  cancelBooking: (input) => ({
    ...venueOf(row('bookings', input.bookingId)),
    core: [row('bookings', input.bookingId)],
  }),
  addVenueMedia: (input) => venueOf(row('venues', input.venueId)),
  editVenueMedia: (input) => venueOf(row('venueMedia', input.mediaId)),
  removeVenueMedia: (input) => venueOf(row('venueMedia', input.mediaId)),
  restoreVenueMedia: (input) => venueOf(row('venueMedia', input.mediaId)),
  restoreVenue: (input) => venueOf(row('venues', input.venueId)),

  /* A venue and every group ([e]), or a group and every venue ([g]) */
  removeCourt: (input) => ({
    venues: [row('venues', input.venueId)],
    probes: ['venueReach', 'venueInUse', 'courtsHeld'],
  }),
  deleteVenue: (input) => ({
    venues: [row('venues', input.venueId)],
    probes: ['venueReach', 'venueInUse', 'courtsHeld'],
  }),
  requestBooking: (input) => ({
    core: refs(input.groupId === undefined ? undefined : group(input.groupId)),
    venues: [row('venues', input.venueId)],
    probes: ['venueReach', 'courtsHeld'],
  }),
  cancelSession: (input) => ({ ...gameOf(session(input.sessionId)), probes: ['courtsHeld'] }),
  /* Refused while the caixa still counts entries for it: the group's money is read. */
  deleteSession: (input) => ({
    ...gameOf(session(input.sessionId)),
    history: [{ of: session(input.sessionId), parts: ['money'] }],
    probes: ['courtsHeld'],
  }),
  deleteCompetition: (input) => ({
    ...gameOf(competition(input.competitionId)),
    history: [{ of: competition(input.competitionId), parts: ['money'] }],
    probes: ['courtsHeld'],
  }),
  deleteGroup: (input) => ({ whole: [group(input.groupId)], probes: ['courtsHeld'] }),
} satisfies { [Name in CommandName]: (input: CommandData<Name>) => ScopeAsk }

/** What a command reads, for an input already parsed by its schema. */
export function scopeOf<Name extends CommandName>(name: Name, input: CommandData<Name>): ScopeAsk {
  const entry = commandScopes[name] as (input: CommandData<Name>) => ScopeAsk
  return entry(input)
}
