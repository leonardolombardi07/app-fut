import { type CommandName } from './contract'
import { type Action } from './permissions'

/*
 * Who may send each command: the command-to-permission map, beside the
 * contract (C22.8). The handlers in `@repo/rules`, which the API runs, still
 * name the group actions they check; this map bounds them: an `allow` for an
 * action the command's entry does not name fails loudly instead of refusing.
 *
 * An entry says how the handler decides, not every rule it applies: a
 * command that passes its gate can still be refused by the domain's own
 * rules on what it names (a closed match, a taken id, a minor). Kept apart
 * from `contract.ts`, like `command-docs.ts`, so the browser's contract stays
 * small; every command has an entry (`satisfies` below fails to compile
 * without one).
 */

/** The rules a command's gate is, where it is not one group action. */
export type CommandRule =
  /** Their own profile, or `roster.edit` in a group where the Player is (`playerEdit`). */
  | 'profile'
  /** A court: `session.manage` in the group that books it, or the venue's own staff (`mayCancelBooking`). */
  | 'booking'
  /** Who may claim a goal, and confirm or reject a claim (`claimPermissions`). */
  | 'goalClaim'
  /** The group and who was hired for the day vote. */
  | 'vote'
  /** Who may review whom (`reviewRefusal`). */
  | 'review'
  /** Members vouch, never for themselves. */
  | 'vouch'
  /** The person whose profile it is, by the claim's code. */
  | 'profileClaim'
  /** An open call's entry policy (`evaluateEntry`). */
  | 'callEntry'
  /** The group's entry policy for an answer to a day (`evaluateEntry`). */
  | 'groupEntry'
  /** An open invite link, and a confirmed phone where it asks for one (`inviteState`). */
  | 'invite'
  /** Who votes for a championship's awards (`awardBallotRefusal`). */
  | 'awardBallot'

export type CommandPermission =
  /**
   * The actor holds `action` in the group the command reaches. `also` is
   * checked too when the input asks for it (ratings when adding players).
   * `source` is held in the group of another Player the input names to copy
   * from (`addPlayers` `from`): someone who runs both groups.
   */
  | { kind: 'group'; action: Action; also?: Action; source?: Action }
  /** `board.operate` for a pelada's match or draft, `competition.manage` for a championship's. */
  | { kind: 'match' }
  /** `competition.manage` in the group that hosts it. With a new group, any person creates both and organizes it; a championship of no group from before is managed by nobody. */
  | { kind: 'competition' }
  /** The caixa's rules (`ledgerAccess`, `mayRecordPayment`, `mayRecordExpense`). */
  | { kind: 'ledger' }
  /** The venue's staff and its club's managers (`mayEditVenue`). */
  | { kind: 'venue' }
  /** Their own media and notes, or `media.manage` (`mayEditMedia`). */
  | { kind: 'media' }
  /** A member acting as their own Player in the group (any person where there is no group). */
  | { kind: 'member' }
  /** Anyone signed in, on what is theirs. */
  | { kind: 'person' }
  | { kind: 'rule'; rule: CommandRule }

const ruleActions: Record<CommandRule, readonly Action[]> = {
  profile: ['roster.edit'],
  booking: ['session.manage'],
  goalClaim: [],
  vote: [],
  review: [],
  vouch: [],
  profileClaim: [],
  callEntry: [],
  groupEntry: [],
  invite: [],
  awardBallot: [],
}

/** The group actions a command's handler may check with `allow`; any other is a bug. */
export function actionsChecked(permission: CommandPermission): readonly Action[] {
  switch (permission.kind) {
    case 'group':
      return [
        ...new Set([
          permission.action,
          ...(permission.also === undefined ? [] : [permission.also]),
          ...(permission.source === undefined ? [] : [permission.source]),
        ]),
      ]
    case 'match':
      return ['board.operate', 'competition.manage']
    case 'competition':
      return ['competition.manage']
    case 'rule':
      return ruleActions[permission.rule]
    case 'ledger':
    case 'venue':
    case 'media':
    case 'member':
    case 'person':
      return []
  }
}

export const commandPermissions = {
  createGroup: { kind: 'person' },
  addPlayers: { kind: 'group', action: 'roster.edit', also: 'ratings.edit', source: 'roster.edit' },
  removeMember: { kind: 'group', action: 'roster.edit' },
  restoreMember: { kind: 'group', action: 'roster.edit' },
  updatePerson: { kind: 'person' },
  updatePlayer: { kind: 'rule', rule: 'profile' },
  linkPlayer: { kind: 'person' },
  unlinkPlayer: { kind: 'rule', rule: 'profile' },
  mergePlayers: { kind: 'group', action: 'roster.edit' },
  forgetPlayer: { kind: 'group', action: 'roster.edit' },
  /* The member who takes the group over, by the operator's hand (server only). */
  restoreOrganizer: { kind: 'member' },
  setPersonCode: { kind: 'person' },
  setEntryPolicy: { kind: 'group', action: 'policy.edit' },
  setKeeperView: { kind: 'group', action: 'policy.edit' },
  setGroupTimeZone: { kind: 'group', action: 'group.edit' },
  setAttributes: { kind: 'group', action: 'ratings.edit' },
  saveAttributes: { kind: 'group', action: 'ratings.edit' },
  setPlaystyles: { kind: 'group', action: 'ratings.edit' },
  setTie: { kind: 'group', action: 'ties.edit' },
  setGroupIdentity: { kind: 'group', action: 'group.edit' },
  setGroupRotation: { kind: 'group', action: 'session.manage' },
  setGroupFees: { kind: 'group', action: 'ledger.edit' },
  setGroupSlot: { kind: 'group', action: 'group.edit' },
  removeGroupSlot: { kind: 'group', action: 'group.edit' },
  setMainSlot: { kind: 'group', action: 'group.edit' },
  createVenue: { kind: 'person' },
  editVenue: { kind: 'venue' },
  setVenueTimeZone: { kind: 'venue' },
  setCourt: { kind: 'venue' },
  removeCourt: { kind: 'venue' },
  setVenueStaff: { kind: 'venue' },
  removeVenueStaff: { kind: 'venue' },
  setCourtRate: { kind: 'venue' },
  removeCourtRate: { kind: 'venue' },
  addClubManager: { kind: 'venue' },
  removeClubManager: { kind: 'venue' },
  requestBooking: { kind: 'rule', rule: 'booking' },
  decideBooking: { kind: 'venue' },
  cancelBooking: { kind: 'rule', rule: 'booking' },
  addVenueMedia: { kind: 'venue' },
  editVenueMedia: { kind: 'venue' },
  removeVenueMedia: { kind: 'venue' },
  restoreVenueMedia: { kind: 'venue' },
  createInvite: { kind: 'group', action: 'session.manage' },
  joinByInvite: { kind: 'rule', rule: 'invite' },
  createSession: { kind: 'group', action: 'session.manage' },
  updateSession: { kind: 'group', action: 'session.manage' },
  setSessionTiming: { kind: 'group', action: 'session.manage' },
  setSessionTimes: { kind: 'group', action: 'session.manage' },
  renameSession: { kind: 'group', action: 'session.manage' },
  setSessionAddress: { kind: 'group', action: 'session.manage' },
  setSessionDescription: { kind: 'group', action: 'session.manage' },
  setSessionRules: { kind: 'group', action: 'session.manage' },
  setSessionTeamSize: { kind: 'group', action: 'session.manage' },
  setSessionMatchLength: { kind: 'group', action: 'session.manage' },
  setSessionCapacity: { kind: 'group', action: 'session.manage' },
  setSessionRotation: { kind: 'group', action: 'session.manage' },
  setSessionPlaces: { kind: 'group', action: 'session.manage' },
  saveTally: { kind: 'group', action: 'board.operate' },
  cancelSession: { kind: 'group', action: 'session.manage' },
  reinstateSession: { kind: 'group', action: 'session.manage' },
  answerSession: { kind: 'rule', rule: 'groupEntry' },
  markPresence: { kind: 'group', action: 'board.operate' },
  startSession: { kind: 'group', action: 'board.operate' },
  finishSession: { kind: 'group', action: 'board.operate' },
  reopenSession: { kind: 'group', action: 'board.operate' },
  changeTeams: { kind: 'group', action: 'board.operate' },
  planNextMatch: { kind: 'group', action: 'board.operate' },
  createTeamDraft: { kind: 'match' },
  createCompetitionTeamDraft: { kind: 'match' },
  changeTeamDraft: { kind: 'match' },
  renameTeamDraft: { kind: 'match' },
  removeTeamDraft: { kind: 'match' },
  restoreTeamDraft: { kind: 'match' },
  startSessionMatch: { kind: 'group', action: 'board.operate' },
  recordMatch: { kind: 'group', action: 'board.operate' },
  restoreMatch: { kind: 'match' },
  reopenMatch: { kind: 'match' },
  discardMatch: { kind: 'match' },
  resetGame: { kind: 'match' },
  setMatchColours: { kind: 'match' },
  setMatchPlace: { kind: 'match' },
  correctLineups: { kind: 'match' },
  setMatchTimes: { kind: 'match' },
  swapMatchSides: { kind: 'match' },
  setMatchGoalLimit: { kind: 'match' },
  startMatch: { kind: 'match' },
  finishMatch: { kind: 'match' },
  recordGoal: { kind: 'match' },
  recordOwnGoal: { kind: 'match' },
  recordMoment: { kind: 'match' },
  recordSubstitution: { kind: 'match' },
  recordCard: { kind: 'match' },
  voidEvent: { kind: 'match' },
  amendEvent: { kind: 'match' },
  recordDecider: { kind: 'match' },
  claimGoal: { kind: 'rule', rule: 'goalClaim' },
  confirmClaim: { kind: 'rule', rule: 'goalClaim' },
  rejectClaim: { kind: 'rule', rule: 'goalClaim' },
  setLedgerSettings: { kind: 'group', action: 'ledger.edit' },
  registerPayment: { kind: 'ledger' },
  claimPayment: { kind: 'ledger' },
  confirmPaymentClaim: { kind: 'ledger' },
  refusePaymentClaim: { kind: 'ledger' },
  withdrawPaymentClaim: { kind: 'person' },
  addCharge: { kind: 'group', action: 'ledger.edit' },
  recordExpense: { kind: 'ledger' },
  recordOpening: { kind: 'group', action: 'ledger.edit' },
  createPool: { kind: 'ledger' },
  editPool: { kind: 'ledger' },
  reverseEntry: { kind: 'ledger' },
  chargeDropIns: { kind: 'group', action: 'ledger.edit' },
  chargeMonthly: { kind: 'group', action: 'ledger.edit' },
  splitCourt: { kind: 'group', action: 'ledger.edit' },
  castVote: { kind: 'rule', rule: 'vote' },
  submitBallot: { kind: 'rule', rule: 'vote' },
  closePoll: { kind: 'group', action: 'session.manage' },
  reviewPlayer: { kind: 'rule', rule: 'review' },
  withdrawReview: { kind: 'person' },
  vouchFor: { kind: 'rule', rule: 'vouch' },
  claimProfile: { kind: 'rule', rule: 'profileClaim' },
  verifyIdentity: { kind: 'person' },
  requestErasure: { kind: 'person' },
  cancelErasure: { kind: 'person' },
  erasePerson: { kind: 'person' },
  openCall: { kind: 'group', action: 'call.manage' },
  closeCall: { kind: 'group', action: 'call.manage' },
  applyToCall: { kind: 'rule', rule: 'callEntry' },
  decideApplication: { kind: 'group', action: 'call.manage' },
  inviteToCall: { kind: 'group', action: 'call.manage' },
  answerInvitation: { kind: 'person' },
  withdrawApplication: { kind: 'person' },
  setContact: { kind: 'person' },
  postAvailability: { kind: 'person' },
  withdrawAvailability: { kind: 'person' },
  createCompetition: { kind: 'competition' },
  changeCompetitionPlayers: { kind: 'competition' },
  changeCompetitionTeams: { kind: 'competition' },
  scheduleCompetitionMatch: { kind: 'competition' },
  planMatches: { kind: 'competition' },
  recordWalkover: { kind: 'match' },
  abandonMatch: { kind: 'match' },
  issueRuling: { kind: 'competition' },
  changeStages: { kind: 'competition' },
  changeCompetitionSettings: { kind: 'competition' },
  setCompetitionDates: { kind: 'competition' },
  setCompetitionAddress: { kind: 'competition' },
  updateCompetition: { kind: 'competition' },
  setCompetitionDescription: { kind: 'competition' },
  submitCompetitionBallot: { kind: 'rule', rule: 'awardBallot' },
  closeCompetitionVote: { kind: 'competition' },
  setCompetitionPlaces: { kind: 'competition' },
  addMedia: { kind: 'group', action: 'media.add' },
  editMedia: { kind: 'media' },
  removeMedia: { kind: 'media' },
  restoreMedia: { kind: 'media' },
  addMediaNote: { kind: 'group', action: 'media.add' },
  editMediaNote: { kind: 'media' },
  removeMediaNote: { kind: 'media' },
  restoreMediaNote: { kind: 'media' },
  markNoticesSeen: { kind: 'member' },
  createSeries: { kind: 'competition' },
  startSeason: { kind: 'competition' },
  deleteSession: { kind: 'group', action: 'session.manage' },
  restoreSession: { kind: 'group', action: 'session.manage' },
  deleteCompetition: { kind: 'competition' },
  restoreCompetition: { kind: 'competition' },
  deleteGroup: { kind: 'group', action: 'group.edit' },
  restoreGroup: { kind: 'group', action: 'group.edit' },
  deleteVenue: { kind: 'venue' },
  restoreVenue: { kind: 'venue' },
  revokeInvite: { kind: 'group', action: 'session.manage' },
  setSessionCourtCost: { kind: 'group', action: 'session.manage' },
  inviteToGroup: { kind: 'group', action: 'roster.edit' },
  answerGroupInvitation: { kind: 'person' },
  withdrawGroupInvitation: { kind: 'group', action: 'roster.edit' },
  recordPeriod: { kind: 'match' },
  recordClock: { kind: 'match' },
  recordShootout: { kind: 'match' },
  recordKick: { kind: 'match' },
  amendKick: { kind: 'match' },
} as const satisfies Record<CommandName, CommandPermission>
