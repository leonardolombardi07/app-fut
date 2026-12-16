import { type CommandName } from './contract'

/*
 * What each command is, for a model that will call it as a tool and for
 * whoever lists or guards commands: the server, the MCP endpoint and the
 * OpenAPI document. Kept apart from `contract.ts` so the browser, which
 * imports the contract for every write, never loads these words.
 *
 * Every command has an entry (`satisfies` below fails to compile without
 * one), and every `undoneBy` names a command.
 */

export type CommandDoc = {
  /**
   * In English: what it does and changes, when to use it, who may, what
   * refuses it, and which ids of the input the caller makes new. Written from
   * the handler's behaviour: an agent chooses a command by this text.
   */
  description: string
  /**
   * It writes to the caixa or changes what people are charged or what
   * something costs. The ledger only records: no money moves through the app.
   */
  money?: true
  /**
   * It changes who belongs or who may do what, or what is asserted about a
   * person (a vouch, a review, a verification, their contact or code).
   */
  trust?: true
  /** It takes away or invalidates something that exists: a delete, a removal, a cancellation, a void. */
  destructive?: true
  /** The command that puts back what this one did. Absent: nothing in the contract does. */
  undoneBy?: CommandName
}

export const commandDocs = {
  createGroup: {
    description:
      'Creates a new group with its name, fees and usual days, and makes the caller its first organizer (admin, billing not set): a new player of the group, linked to them. Anyone signed in. Entry policy starts open. New ids: groupId, membershipId, playerId (absent: the membershipId stands for it), slots[].id.',
    undoneBy: 'deleteGroup',
  },
  addPlayers: {
    description:
      'Adds one or more people to a group as new guest-account players with memberships (role member unless given; billing as given, as updatePlayer takes it, else not set: no fee is charged until an organizer marks it). Someone with an account is invited instead (inviteToGroup). An entry may start from a player of another group the caller also organizes (from: the parts ticked are copied; never history, money, reviews or ties). Organizers only; starting attributes or playstyles also need ratings.edit. Refused when the main position is also among the other positions. New ids: playerId, membershipId.',
    money: true,
    trust: true,
  },
  removeMember: {
    description:
      "Removes a member from a group: their player there is marked as having left, with its history. Organizers only. Refused for the group's last organizer. Only the operator puts it back, on request. Name the member by playerId (membershipId is its old name, accepted until 2027-01-17).",
    trust: true,
    destructive: true,
  },
  restoreMember: {
    description:
      'Operator only, on request (backend.mjs restore): refused to assistants and to POST /commands. Puts back a member removed with removeMember, exactly as it was (role, billing, ratings), as an organizer of the group. Refused if the person is already in the group again. Name the member by playerId (membershipId is its old name, accepted until 2027-01-17).',
    trust: true,
    undoneBy: 'removeMember',
  },
  updatePerson: {
    description:
      'Edits the signed-in person: who they are (names, photo, birth date, country, body, club) and how they play (positions, foot, skills, display name), the same in every group; a group may override how they play inside it. Only fields sent change; null clears. Only the person themself. Refused for a main position also among the other positions.',
    trust: true,
  },
  updatePlayer: {
    description:
      "Edits how one group sees and records a player: role and billing, the name the group uses and how they play there (over the person's own values while linked; null follows the person again), and, while the player is linked to nobody, the group's record of who they are (names, photo, birth date, body, club). Organizers of the player's group only (roster.edit). Refuses who someone is on a linked player, and demoting the group's last organizer.",
    money: true,
    trust: true,
  },
  linkPlayer: {
    description:
      "The signed-in person takes a group's player record as theirs, accepting the group's offer: a pending invitation naming it (inviteToGroup's linkPlayerId; a claim link is claimProfile). The person's empty fields among take are filled from the record; history and money stay the player's. Refused without such an invitation or for a player already linked. When the person already has a player in that group the two are joined, refused if both appear on one day. Writes a line to the group's log of links (playerLinks), and one for the join.",
    trust: true,
    undoneBy: 'unlinkPlayer',
  },
  unlinkPlayer: {
    description:
      "Ends a link between a group's player and a person: by the person at any time, or by an organizer of the group (roster.edit) within 30 days of the link. The player keeps its history, money and the name the group recorded. Never the account's own profile from before (the player with the person's id), and never the group's last organizer. Writes a line to the group's log of links (playerLinks) naming the organizer who did it, which the person reads too.",
    trust: true,
    destructive: true,
  },
  forgetPlayer: {
    description:
      "Forgets a player of the group whom no person holds, for good: its name becomes the neutral 'Jogador N' (N numbered per group, fixed once given) and its last name, nickname, photo, contact, birth date, body, country, club and code go; position, attributes and playstyles stay, and so does every game, money row and opinion of the group. For a guest's family asking to remove them. Organizers only (roster.edit). The players joined into it earlier were the same person: the group's log of links names them by the label too. Refused for a player linked to a person or held for an erasure (the person erases their own account) and for one already forgotten, and with the code unavailable (nothing written) until erasures are open on this server, since their daily run finishes it. A balance still owed stays on 'Jogador N'. The reason field is the operator's alone (acting for a family by the contact): sent by anyone else it is refused.",
    trust: true,
    destructive: true,
  },
  mergePlayers: {
    description:
      "Joins two players of one group into one: every row of the group naming merge then names keep, and merge is gone. Organizers only (roster.edit). Refused when the two appear on one day (one pelada, one match, one poll), and when either is linked to a person (offer them the other player with inviteToGroup's linkPlayerId instead: accepting joins the two). Writes a line to the group's log of links (playerLinks) naming the merged player and who joined them; tells no one else.",
    trust: true,
    destructive: true,
  },
  setPersonCode: {
    description:
      'Gives the signed-in person a new code, which lets an organizer find and invite them, or null to have none; a new code ends the old one. The server makes the code and ignores the one sent: read it back from the person. Only the person themself.',
    trust: true,
    destructive: true,
  },
  setEntryPolicy: {
    description:
      'Sets how people may join the group (its entry policy), replacing the current one. Organizers only. Invites are an exception to the policy.',
    trust: true,
  },
  setKeeperView: {
    description:
      "Sets what a goalkeeper hired from outside the group reads of the pelada they were hired for: 'job', the default, their job alone (when, where, the fee, the organizers' contact); 'day', that pelada's tabs too (its overview, matches, teams, the day's numbers and its polls, where they vote too), never its money or media, nor the group's other peladas. Applies at once to every hire, past and to come. Organizers only.",
    trust: true,
  },
  setGroupTimeZone: {
    description:
      "Sets the time zone the group's days are kept in (an IANA name such as 'America/Manaus'; absent, America/Sao_Paulo): the day and month of its caixa's entries, its schedules, calendars and statistics, and the clock its times are shown on. A scheduled day keeps the day and time it was set for, now on the new clock; days begun or past and entries keep their instants and expenses their own dates, so a payment or charge may move to another day or month. Organizers only.",
    money: true,
  },
  setAttributes: {
    description:
      "Replaces one member's rating attributes in a group and appends a change record (before and after). Use saveAttributes to save many members at once. Organizers only. Name the member by playerId (membershipId is its old name, accepted until 2027-01-17). New ids: changeId.",
  },
  saveAttributes: {
    description:
      "Saves many members' rating attributes in one group at once, all or none, each logged as a change in one batch. Use setAttributes for a single member. Organizers only. Every member must belong to the group; name each by playerId (membershipId is its old name, accepted until 2027-01-17). New ids: batchId, entries[].changeId.",
  },
  setPlaystyles: {
    description:
      'Replaces the list of playstyles a member is known for in the group. Organizers only. Name the member by playerId (membershipId is its old name, accepted until 2027-01-17).',
  },
  setTie: {
    description:
      'Sets whether two players of a group should be kept together or apart when teams are made; kind none removes the tie. Organizers only. Both must be in the group and be two different people.',
    trust: true,
  },
  setGroupIdentity: {
    description:
      'Changes how the group shows itself: name, short name, icon, colour or picture. Only fields sent change; null clears. Organizers only. A new picture must be an image file owned by the group.',
  },
  setGroupRotation: {
    description:
      "Sets the group's usual rotation rules (who stays and who enters after a match, and the optional goal limit: a match ends when a team reaches goalLimit.goals, the day's first match at goalLimit.first when set), all at once; leaving goalLimit out removes it. Format and team size are the court's, set with setCourt. Organizers only.",
  },
  setGroupFees: {
    description:
      "Sets the group's monthly fee and drop-in fee prices in centavos; only fields sent change. Charges nothing and changes no balance; later charges use them. Organizers only.",
    money: true,
  },
  setGroupSlot: {
    description:
      'Adds a usual day (weekday, start time, optional length in minutes, venue, optional court, optional players per team that overrides the court size) to the group, or changes one in place by its id, whole. Organizers only. The venue must exist and the court be its; at most 14. New ids: slot.id when adding.',
  },
  removeGroupSlot: {
    description:
      "Removes one of the group's usual days. Organizers only. Refused for the last one: a group always keeps at least one usual day.",
    destructive: true,
    undoneBy: 'setGroupSlot',
  },
  setMainSlot: {
    description:
      "Makes one of the group's usual days the main one, which new sessions start from (moves it first). Organizers only.",
  },
  createVenue: {
    description:
      'Adds a venue not yet in the app, with its courts, address and map pin; it starts unclaimed with the caller as its adder. Anyone signed in. Refused if the venue id exists. New ids: venueId, changeId, courts[].id.',
    undoneBy: 'deleteVenue',
  },
  editVenue: {
    description:
      "Edits a venue's name, neighborhood, city, address, opening hours, amenities, contact or map pin; only fields sent change, null clears address or pin. Use setCourt for courts. Its adder or organizers of groups that play there while unclaimed; its club's managers once claimed. New ids: changeId.",
  },
  setVenueTimeZone: {
    description:
      "Sets the venue's time zone (an IANA name such as 'America/Manaus'), the clock its opening hours, prices, agenda and bookings are read on. The venue's own holds still ahead keep their day and time on the new clock; bookings a group asked for keep their instant, as do peladas and championships; a booking's price stays as it was asked. Whoever may edit the venue. New ids: changeId.",
  },
  setCourt: {
    description:
      'Adds a court to a venue or changes one in place (name, format, team size, surface, covered). Whoever may edit the venue (adder or organizers of groups playing there while unclaimed, club managers once claimed). New ids: changeId, court.id when adding.',
  },
  removeCourt: {
    description:
      'Removes a court from a venue. Whoever may edit the venue. Refused for the last court, a court used by any session, usual day, championship or match, one held by a booking, or one with its own prices. New ids: changeId.',
    destructive: true,
    undoneBy: 'setCourt',
  },
  setVenueStaff: {
    description:
      'Adds a person who works at the venue (name, role, phone) to its listing, or changes one in place. A contact listing only; grants no permissions (use addClubManager for that). Whoever may edit the venue. At most 40. New ids: changeId, staff.id when adding.',
    trust: true,
  },
  removeVenueStaff: {
    description:
      "Removes a person from a venue's staff listing. Whoever may edit the venue. New ids: changeId.",
    destructive: true,
    undoneBy: 'setVenueStaff',
  },
  setCourtRate: {
    description:
      "Adds a line to a venue's price list (hourly price in centavos for weekdays and a time span, for one court or all) or changes one in place. Bookings are priced from it. Whoever may edit the venue. At most 60 lines. New ids: changeId, rate.id when adding.",
    money: true,
  },
  removeCourtRate: {
    description:
      "Removes a line from a venue's price list. Whoever may edit the venue. New ids: changeId.",
    money: true,
    destructive: true,
    undoneBy: 'setCourtRate',
  },
  addClubManager: {
    description:
      'Makes another person a manager of a club, letting them edit its claimed venues and answer bookings. Only an existing manager of that club. No effect if they already are one. Name them by personId (playerId is its old name, accepted until 2027-01-17; a Player there stands for its Person).',
    trust: true,
    undoneBy: 'removeClubManager',
  },
  removeClubManager: {
    description:
      "Takes away a player's manager role at a club; a manager may also step down themself. Only a manager of that club. Refused when it would leave the club with no manager. Name them by personId (playerId is its old name, accepted until 2027-01-17; a Player there stands for its Person).",
    trust: true,
    destructive: true,
    undoneBy: 'addClubManager',
  },
  requestBooking: {
    description:
      "Books a court for one or more spans (weekly repeats), priced from the venue's list, for a group's session, championship or other use. A group organizer, or a venue manager for its own hold. Refused on a clash. Requested at a claimed venue unless a manager asks. Bookings are not open yet on the real API: refused there (code unavailable) until they open. New ids: spans[].bookingId, seriesId.",
    money: true,
    undoneBy: 'cancelBooking',
  },
  decideBooking: {
    description:
      "The venue's answer to a requested booking: confirm it or decline it. Venue managers (managers of the club that claimed it) only. Refused once the booking was answered; a decline is final. Confirming is refused where bookings are not open (code unavailable); declining always works.",
    money: true,
  },
  cancelBooking: {
    description:
      "Gives up or takes back a booking that still holds its court; following also cancels the later bookings of its weekly series. The venue's managers, organizers of the booking's group, or whoever requested it. Always open, even where new bookings are refused.",
    money: true,
    destructive: true,
  },
  addVenueMedia: {
    description:
      "Shows an uploaded photo or video on a venue's page, optionally tied to a court, with a caption. Whoever may edit the venue. The file must be uploaded for this venue and not already shown; a video needs a poster image. New ids: mediaId.",
    undoneBy: 'removeVenueMedia',
  },
  editVenueMedia: {
    description:
      "Changes a venue photo or video's court or caption; null clears either. Whoever may edit the venue.",
  },
  removeVenueMedia: {
    description:
      'Hides a venue photo or video (marked removed, kept). Whoever may edit the venue. Only the operator brings it back, on request.',
    destructive: true,
  },
  restoreVenueMedia: {
    description:
      'Operator only, on request (backend.mjs restore): refused to assistants and to POST /commands. Brings back a venue photo or video hidden with removeVenueMedia, as someone who may edit the venue.',
    undoneBy: 'removeVenueMedia',
  },
  createInvite: {
    description:
      "Creates an invite link to join the group, optionally for one of the group's sessions, asking for nothing, a confirmed phone or identity. Bypasses the entry policy; 30 uses, expires in 7 days. Organizers only. New ids: inviteId, a code (inviteCodeFrom: 16 random bytes as 32 hex). Send up to 7 more codes in spares: if inviteId is taken, the first free spare is used, so read the group's invites to learn the code; without spares a taken code is refused (conflict).",
    trust: true,
    undoneBy: 'revokeInvite',
  },
  joinByInvite: {
    description:
      "Joins a group through an open invite: creates a new player and a membership (role member, billing not set), and answers in or out for the invite's session or a given one. Anyone, even signed out. Refused if the invite expired or is used up, if the session is not one of the invite's group, or if it asks for a phone not confirmed; on the real API, which sends no codes, a signed-in account stands for the phone and phoneConfirmed is not trusted. New ids: playerId, membershipId, attendanceId.",
    trust: true,
  },
  createSession: {
    description:
      "Schedules a new session (pelada) for a group: venue, court, extra places, team size, match length, start time, duration in minutes (a day is a start and a duration; endsAt is the deprecated way, ignored when durationMinutes is sent), capacity and court cost. Organizers only. The court must be the venue's. New ids: sessionId.",
    money: true,
    undoneBy: 'deleteSession',
  },
  updateSession: {
    description:
      "Deprecated: use setSessionTiming, setSessionPlaces and setSessionCapacity; removed after 2027-01-15. Changes a scheduled session's start time, capacity (null lifts the limit) or venue and court. Organizers only. Refused once the session started, finished or was cancelled.",
    destructive: true,
  },
  setSessionTiming: {
    description:
      'Sets when a session is: its start and its duration in minutes (null: not said), compare-and-set against the given before values. A day is a start and a duration, never a start and an end; both may change before or after it is played. Organizers only. Refused for a cancelled session or if they changed meanwhile.',
  },
  setSessionTimes: {
    description:
      'Deprecated: use setSessionTiming. The previous form, four times (planned start and end, real start and end) compared against those the session row still holds; stored as one start (the real one when given, else the planned one) and the duration of that same pair. Organizers only. Refused for a cancelled session or if times changed meanwhile.',
  },
  renameSession: {
    description:
      'Sets or clears (null) the display name of a session (pelada). Organizers only. Refused once the session is cancelled.',
  },
  setSessionAddress: {
    description:
      'Gives a session (pelada) its own public address /p/{slug}, or removes it with null; the old slug keeps leading to it. Organizers only. Refused if the slug is taken, reserved or malformed; a cancelled session can only lose its address.',
  },
  setSessionDescription: {
    description:
      'Sets or clears (null) the Markdown description of a session (pelada): what to know before the day or how it went. Organizers only. Refused once the session is cancelled.',
  },
  setSessionRules: {
    description:
      "Deprecated: use setSessionTeamSize, setSessionMatchLength, setSessionCapacity and setSessionRotation; removed after 2027-01-15. Changes how a session is played: players per team, match minutes, capacity (null lifts the limit) and rotation rules (null returns to the group's). Absent fields stay. Organizers only. Refused once cancelled.",
  },
  setSessionTeamSize: {
    description:
      'Sets how many players each side of a session has, compare-and-set against before. Works before, during and after the day. Organizers only. Refused once cancelled or if someone changed it meanwhile.',
  },
  setSessionMatchLength: {
    description:
      'Sets how many minutes a match of a session lasts, compare-and-set against before. Works before, during and after the day. Organizers only. Refused once cancelled or if someone changed it meanwhile.',
  },
  setSessionCapacity: {
    description:
      'Sets how many places a session has (null: no limit), compare-and-set against before (null when it had none). Places decide who waits. Works before, during and after the day. Organizers only. Refused once cancelled or if someone changed it meanwhile.',
  },
  setSessionRotation: {
    description:
      "Sets a session's own rules for its next match (who stays, draws, limits), compare-and-set against before; null on either side means the group's rules. Organizers only. Refused once cancelled or if someone changed them meanwhile.",
  },
  setSessionPlaces: {
    description:
      'Sets the venues and courts a session uses and its default place, compare-and-set against before. Organizers only. The default place moves only while the session is scheduled; refused once cancelled or if someone changed the places meanwhile.',
  },
  saveTally: {
    description:
      "Appends a new version of a session's tally (total goals and scorers, for a day logged without matches); retracted: true takes the tally back. Organizers only. Refused on a cancelled session or if a scorer is not of the session. New ids: tallyId.",
    destructive: true,
  },
  cancelSession: {
    description:
      'Calls off a scheduled session (pelada) and gives back any court booked for it. Organizers only. Only a scheduled session can be cancelled; to remove a session entirely use deleteSession. reinstateSession puts it back on the schedule.',
    destructive: true,
    undoneBy: 'reinstateSession',
  },
  reinstateSession: {
    description:
      'Puts a cancelled session (pelada) back on the schedule, with the answers it had. A court given back on cancelling stays given back. Organizers only. Refused unless cancelled (no-op if already scheduled).',
    undoneBy: 'cancelSession',
  },
  answerSession: {
    description:
      "Records a player's in or out answer for a session. The player themself while the session is scheduled; an organizer may answer for anyone, also on a live or finished day. Refused on a cancelled session, for non-members, or when the entry policy refuses the player answering in. New ids: attendanceId.",
  },
  markPresence: {
    description:
      'Marks whether a player who answered actually came to the session (true, false, or null for not checked yet), by attendance id. Organizers only.',
  },
  startSession: {
    description:
      'Marks a scheduled session (pelada) as live, stamping its real start if none. Organizers only. Refused unless scheduled (no-op if already live). Starting a match with startSessionMatch also does this.',
  },
  finishSession: {
    description:
      'Closes a session (pelada), stamping its start and end if missing, records the court price as a pot expense with an equal part for each one present, the parts of members billed monthly and of hired goalkeepers left to the pot (ledger, caixa), and opens the best-player poll. Organizers only. Refused while a match is live or if cancelled. New ids: pollId, courtEntryId. reopenSession plays it again.',
    money: true,
    undoneBy: 'reopenSession',
  },
  reopenSession: {
    description:
      'Reopens a finished session (pelada): it is live again, to add a match or put one right. Writes no money and leaves its best-player poll as it is; finishing again records no second court expense and opens no second poll. Organizers only. Refused unless finished (no-op if already live).',
    undoneBy: 'finishSession',
  },
  changeTeams: {
    description:
      "Adds, edits or removes (after null) a session's current teams, compare-and-set per team; all apply or none. Organizers only. Refused on a cancelled session, if a team changed meanwhile, or past the team limit. Use this, not drafts, for the real teams. New ids: id of each team added.",
    destructive: true,
  },
  planNextMatch: {
    description:
      "Sets or clears (null) the plan for a session's next match, compare-and-set against before. Organizers only. Refused once the session is finished or cancelled, or if the plan changed meanwhile.",
  },
  createTeamDraft: {
    description:
      "Creates a sketch of a session's teams (a team draft), or a copy of one, without changing the real teams; apply it with changeTeams. Organizers only. Refused on a cancelled session or past the draft limit. New ids: draftId.",
    undoneBy: 'removeTeamDraft',
  },
  createCompetitionTeamDraft: {
    description:
      "Creates a sketch of a championship's teams (a team draft), or a copy of one; apply it with changeCompetitionTeams. Championship organizers only (its group's admins). Refused once the championship is finished or past the draft limit. New ids: draftId.",
    undoneBy: 'removeTeamDraft',
  },
  changeTeamDraft: {
    description:
      'Adds, edits or removes teams inside a team draft, compare-and-set per team, as changeTeams does for real teams. Session or championship organizers only. Refused if the draft was removed, its session cancelled or championship finished, or it changed meanwhile.',
  },
  renameTeamDraft: {
    description:
      'Names a team draft, or with null returns it to being called by its number. Session or championship organizers only. Refused if the draft was removed or its session cancelled or championship finished.',
  },
  removeTeamDraft: {
    description:
      'Removes a team draft from every read (a tombstone, recoverable with restoreTeamDraft). Session or championship organizers only. Repeating it is a no-op.',
    destructive: true,
    undoneBy: 'restoreTeamDraft',
  },
  restoreTeamDraft: {
    description:
      'Brings back a team draft removed with removeTeamDraft, as it was. Session or championship organizers only. Refused past the draft limit; a no-op if not removed.',
    undoneBy: 'removeTeamDraft',
  },
  startSessionMatch: {
    description:
      'Creates and starts a live match in a session from two team sheets, making the session live and dropping its next-match plan; keepAsTeams makes the teams follow the lineups. The number of goals it is played to is stamped from the session rotation rules (the first match of the day takes goalLimit.first) unless goalLimit is sent (null: none). Organizers only. Refused if a match is already live or the session is finished or cancelled. New ids: matchId.',
  },
  recordMatch: {
    description:
      'Enters a session match after it was played, finished at once with its goals and optional extra time, shoot-out or decider. Each goal is a line as the match log stores it: type goal (teamId the team that scored, scorerId, assistId) or type ownGoal (teamId the team of whoever put it in, who is playerId; it counts for the other team). Organizers only. Refused on a cancelled session. For a live match use startSessionMatch. New ids: matchId, eventId of each goal, period, shootout, kick, decider.',
    undoneBy: 'discardMatch',
  },
  restoreMatch: {
    description:
      'Brings back a discarded match to the status it had (scheduled, live or finished); the opposite of discardMatch. Organizers of its session or championship. Refused if restoring would make a second live match, the session is over, or a championship game no longer fits.',
    undoneBy: 'discardMatch',
  },
  reopenMatch: {
    description:
      'Puts a finished session match back to live, clearing its end; the opposite of finishMatch. Organizers only. Only a session match that was played live, while its session is live and no other match is live.',
    undoneBy: 'finishMatch',
  },
  discardMatch: {
    description:
      'Discards a match (session match or championship game) so it no longer counts; recoverable with restoreMatch. Organizers of its session or championship. A championship game is refused when its plan does not allow discarding it.',
    destructive: true,
    undoneBy: 'restoreMatch',
  },
  resetGame: {
    description:
      'Returns a championship game to before kick-off: voids every standing line of its log and makes it scheduled again with no sides, keeping date and court. Championship organizers only. Refused for session matches or if voids do not name exactly the lines standing now. New ids: voids[].eventId.',
    destructive: true,
  },
  setMatchColours: {
    description:
      'Sets or clears (null) the colours one side wore in this match only, such as other shirts in a clash; the team keeps its own colours. Organizers of its session or championship. Refused for a discarded match or one without sides yet.',
  },
  setMatchPlace: {
    description:
      "Moves a session match to another of its session's places, compare-and-set against before. Organizers only. Refused for championship games (they move by planMatches), discarded matches, or if the place changed meanwhile.",
  },
  correctLineups: {
    description:
      'Corrects the starting lineups (and reforcos) of one or both sides of a match by appending lineup lines. Organizers of its session or championship. Refused for a discarded match, one without sides yet, a player on both sides, or a player not of the session or championship. New ids: changes[].eventId.',
  },
  setMatchTimes: {
    description:
      "Sets a match's scheduled start and end and its real start and end, compare-and-set on all four. Organizers of its session or championship. Refused if times changed meanwhile, for a real start before the match started, a real end before it finished, or a championship game's scheduled start.",
  },
  swapMatchSides: {
    description:
      'Swaps home and away of a session match, compare-and-set on who is home now; only how the score reads changes. Organizers only. Refused for championship games and discarded matches. Calling it again swaps back.',
  },
  setMatchGoalLimit: {
    description:
      'Sets the number of goals one live or scheduled session match is played to (null: none), compare-and-set against before; the session rules stay. Reaching it never ends the match by itself: the screens offer the end. Organizers only. Refused for championship games, finished or discarded matches, or if someone changed it meanwhile. Calling it with before and after swapped puts it back.',
    undoneBy: 'setMatchGoalLimit',
  },
  startMatch: {
    description:
      'Starts an existing scheduled match (status live, real start at). For a championship game it also fixes the sides from the teams, refused unless both teams have people. Organizers of its session or championship. A no-op if it is live already (two organizers starting it at once); refused (conflict) once finished or discarded. To create and start a session match use startSessionMatch.',
  },
  finishMatch: {
    description:
      'Ends a live match (status finished, real end at). Organizers of its session or championship. A no-op once finished; refused (conflict) for a match that never started: start it with startMatch first, then record its goals, or for a pelada write a played match with recordMatch. A championship knockout game finishing may schedule the next round or end the championship. Undo with reopenMatch (session matches played live only).',
    undoneBy: 'reopenMatch',
  },
  recordGoal: {
    description:
      "Appends a goal for one side of a match, with optional scorer, assist, penalty, extra time, minute and description. Organizers of its session or championship. Refused for a discarded match or one that has not started (start it first); in a championship only its two teams' people may be named. Own goals: recordOwnGoal. New ids: eventId.",
    undoneBy: 'voidEvent',
  },
  recordOwnGoal: {
    description:
      'Appends an own goal: teamId is the team of whoever put it in, and it counts for the other side. Organizers of its session or championship. Refused for a discarded match or one that has not started (start it first); in a championship only people of the two teams may be named. New ids: eventId.',
    undoneBy: 'voidEvent',
  },
  recordMoment: {
    description:
      'Appends a commentary line to a match (a save, a miss, a foul, a comment) that counts in no score or rating. Organizers of its session or championship. Refused for a discarded match or one that has not started (start it first) or if it names nobody and says nothing. New ids: eventId.',
    undoneBy: 'voidEvent',
  },
  recordSubstitution: {
    description:
      'Appends a lineup change for one side during a match: a swap, a player in or joining, or a rearrangement in a formation. Organizers of its session or championship. Refused for a discarded match, one without sides, or a player on the pitch for the other side. New ids: eventId.',
    undoneBy: 'voidEvent',
  },
  recordCard: {
    description:
      'Appends a card shown to a player of one side of a match, with optional minute and description. Organizers of its session or championship. Refused for a discarded match or one that has not started (start it first); in a championship only people of the two teams may be named. New ids: eventId.',
    undoneBy: 'voidEvent',
  },
  voidEvent: {
    description:
      'Takes back a line of a match log (goal, own goal, card, substitution, moment, walkover, decider, extra time, shoot-out or kick) by appending a void. Organizers of its session or championship. Refused for other kinds or another match. To change a line use amendEvent. New ids: eventId.',
    destructive: true,
  },
  amendEvent: {
    description:
      'Replaces a line of play (goal, own goal, card or moment), maybe of another kind, by voiding it and appending the new version. Organizers of its session or championship. Refused for substitutions, a line already changed, or a claimed goal made non-goal. New ids: eventId, replacementId.',
    destructive: true,
  },
  recordDecider: {
    description:
      "Appends a decider event saying which of the two teams won a level match, by penalties (default) or by lots, when no shoot-out score is kept. Organizers of the match's group only. Refused on a discarded match or a team not in it. New ids: eventId.",
    undoneBy: 'voidEvent',
  },
  claimGoal: {
    description:
      'The signed-in player claims a goal with no scorer as theirs, appending a pending claim others confirm or reject. Only a player of the scoring side (or, with no lineups, someone at the session). Refused if the goal has a scorer or an open claim. New ids: eventId.',
  },
  confirmClaim: {
    description:
      'Confirms a pending goal claim, appending a confirm event; the claimant then counts as the scorer. Anyone else who played in the match (or was at the session when there are no lineups), or an organizer; never the claimant. Refused if the claim is already settled. New ids: eventId.',
  },
  rejectClaim: {
    description:
      'Rejects a pending goal claim, appending a reject event; the goal stays without a scorer and can be claimed again. Organizers only (whoever operates the board). Refused if the claim is already settled; use confirmClaim to accept it instead. New ids: eventId.',
    destructive: true,
  },
  setLedgerSettings: {
    description:
      "Sets the group's ledger (caixa) settings: whether members may record their own expenses and payments, and how much of the ledger members see. Organizers only. Replaces both settings at once.",
    trust: true,
  },
  registerPayment: {
    description:
      'Records a payment to or from the pot or between two players in the ledger (caixa); it only records, no money moves. Use settles to mark a charge paid, replacesId to edit a payment. Organizers; a member when the group lets members record, only their own payments to another player. A player confirming their own Pix to the pot is simulated: the real API refuses it (code simulated); an organizer records what reached the pot. New ids: entryId.',
    money: true,
    undoneBy: 'reverseEntry',
  },
  claimPayment: {
    description:
      "Says that the signed-in player paid the group's pot an amount, by Pix or cash, optionally one of their own fees in full (settles) and with their own receipts. It is a pending claim, not money: nothing enters the ledger (caixa) and no balance moves until an organizer confirms it (confirmPaymentClaim). Anyone the group knows (organizer, member, guest); refused for a fee that is not theirs, already paid, reversed or already claimed. New ids: claimId.",
    money: true,
    undoneBy: 'withdrawPaymentClaim',
  },
  confirmPaymentClaim: {
    description:
      "Confirms a player's pending payment claim: writes the one payment to the pot it describes (marking its fee paid when it names one) and closes the claim as confirmed with that entry. Organizers only. Refused when the claim is no longer pending, or the fee was paid or reversed meanwhile (refuse the claim instead). New ids: entryId.",
    money: true,
    undoneBy: 'reverseEntry',
  },
  refusePaymentClaim: {
    description:
      "Refuses a player's pending payment claim, optionally saying why: nothing enters the ledger (caixa) and the player sees the refusal. Organizers only; refused when the claim is no longer pending.",
    money: true,
  },
  withdrawPaymentClaim: {
    description:
      'Takes back a payment claim the signed-in player made, while nobody has confirmed or refused it. The claimant only.',
    money: true,
  },
  addCharge: {
    description:
      'Records in the ledger (caixa) that a player owes the group an amount (monthly fee, drop-in or other), optionally tied to a session or competition; it only records, no money moves. Organizers only. For the regular fees in bulk use chargeMonthly or chargeDropIns. New ids: entryId.',
    money: true,
    undoneBy: 'reverseEntry',
  },
  recordExpense: {
    description:
      'Records an expense in the ledger (caixa): who paid, the amount and how it is split (the server resolves shares), and optionally who outside the group received it (payee, a name only, never a party); with replacesId it edits an earlier expense. It only records, no money moves. Organizers; a member when allowed, only what they paid themselves, never involving the pot. New ids: entryId.',
    money: true,
    undoneBy: 'reverseEntry',
  },
  recordOpening: {
    description:
      "Records the group's opening balance in the ledger (caixa): what the pot already held when the group began keeping its caixa in the app, on a date. It adds to the pot's cash and is nobody's debt; it only records, no money moves. One stands at a time: a second is refused while one stands, and replacesId corrects the standing one. Organizers only. New ids: entryId.",
    money: true,
    undoneBy: 'reverseEntry',
  },
  createPool: {
    description:
      'Creates a pool (rateio): a named set of parties who share its expenses in the ledger (caixa). Organizers, or members when the group lets members record. Refused if the id is taken or a member is not known to the group. New ids: poolId.',
    money: true,
  },
  editPool: {
    description:
      'Renames a pool (rateio) and replaces its member list; entries already recorded in it stay. Organizers, or the member who created it when the group lets members record. Use createPool for a new one.',
    money: true,
  },
  reverseEntry: {
    description:
      'Appends a reversal that cancels an earlier ledger (caixa) entry, which then stops counting; it only records, no money moves. To correct a payment, expense or the opening balance, use registerPayment, recordExpense or recordOpening with replacesId. Organizers; a member only for non-charge entries they recorded. New ids: entryId.',
    money: true,
  },
  chargeDropIns: {
    description:
      "Records in the ledger (caixa) the group's drop-in fee for every player marked drop-in present at a session (never one whose billing is not set) who has no standing charge for it yet; it only records, no money moves. Organizers only. Does nothing if the group's drop-in fee is zero.",
    money: true,
    undoneBy: 'reverseEntry',
  },
  chargeMonthly: {
    description:
      "Records in the ledger (caixa) the group's monthly fee for a billing period for every member billed monthly who has no standing charge for that period; it only records, no money moves. Organizers only. Does nothing if the monthly fee is zero.",
    money: true,
    undoneBy: 'reverseEntry',
  },
  splitCourt: {
    description:
      "Records the session's court cost in the ledger (caixa) as an expense paid by the pot with an equal part for each one present; members billed monthly and hired goalkeepers are left out and their parts go to the pot, which carries all of it when nobody is left to charge; it only records, no money moves. Organizers only. Refused if already split for the session or nobody was present. New ids: entryId.",
    money: true,
    undoneBy: 'reverseEntry',
  },
  castVote: {
    description:
      "Casts, changes or takes back (choiceId null) the signed-in person's vote in an open best-goal poll; their earlier vote is replaced. Any member of the session's group, or someone hired from outside to play that day (a goalkeeper only where the group opens the day to its hired keepers). Refused for a ranking poll (use submitBallot) or a closed poll, including one past its deadline (48 hours after the session ends).",
  },
  submitBallot: {
    description:
      "Submits the signed-in person's whole ranking of the best players of a finished session, replacing their earlier ballot; an empty ranking takes it back. Players who were there (from outside the group, only someone hired to play that day, a goalkeeper only where the group opens the day to its hired keepers), or any organizer. Cannot rank yourself or anyone not there. Refused once the poll is closed or past its deadline, 48 hours after the session ends. New ids: pollId (only if the session has no poll yet).",
  },
  closePoll: {
    description:
      "Closes a finished session's poll (best player or best goal) before it closes by itself, 48 hours after the session ends; the votes it holds count from then on (best of the day, crowns, career). Organizers only. Does nothing if already closed; nothing reopens a poll.",
    destructive: true,
  },
  reviewPlayer: {
    description:
      "Adds the actor's review of a group player (overall score plus any attributes), overall or about a finished session, game or championship both took part in; only the latest counts. Members and guests who played with them, or organizers; Never oneself; minors by organizers only. New ids: reviewId.",
    trust: true,
    undoneBy: 'withdrawReview',
  },
  withdrawReview: {
    description:
      'Takes back a review: it is kept but counts nowhere. Only its author. Does nothing if already withdrawn.',
    trust: true,
    destructive: true,
  },
  vouchFor: {
    description:
      'The signed-in member vouches for a player in the group, recording that someone answers for them. Members and organizers only, not guests; never oneself. Does nothing if anyone already vouched for that player in the group. New ids: vouchId.',
    trust: true,
  },
  claimProfile: {
    description:
      "Marks a player profile as claimed (an account, identity not verified), how a guest who joined by link gets an account. A group's player starts a person with its id, who it says they are and how it plays, and is linked to it; the group keeps the names it recorded. Works without signing in; a signed-in caller may only claim their own profile. Does nothing if already claimed or linked.",
    trust: true,
  },
  requestErasure: {
    description:
      "The signed-in person asks to have their data erased. At once their players in every group read as unlinked and nobody finds them by their code or invites them, and the invitations waiting for them are withdrawn (a cancel sends them again), so groupIds names those groups too; after a grace of seven days the erasure itself may run. Signing in again within the grace cancels it. Refused to the only organizer of a group, who hands it over or deletes it first, except a group the operator names in orphaning (a request by the contact the person would not answer), which is left with no organizer until a member takes it over. Sent only by the account's own page (or the operator) after a sign-in in the last ten minutes, which also signs the person out everywhere; refused to assistants and to POST /commands.",
    trust: true,
    destructive: true,
  },
  cancelErasure: {
    description:
      "Cancels the person's waiting request to be erased: their players are linked again and their code comes back, everything as it was. Run by signing in again within the grace; refused to assistants and to POST /commands.",
    trust: true,
  },
  restoreOrganizer: {
    description:
      "Makes the person acting an organizer of the group, where they are a member: by the operator, with their agreement by the contact, for a group whose only organizer is erased or must be (a guardian's request). The reason is kept in the log and names no one. Refused with the code unavailable while erasures are not open on this server; refused to assistants and to POST /commands.",
    trust: true,
  },
  erasePerson: {
    description:
      "Carries out a person's request to be erased, past the seven days of grace (or earlier, by the operator, on a request made by the contact). Irreversible: their players stay in each group as the group recorded them, with every game, tally and money entry, and are unlinked for good; their profile, photos, availability, the vouches they gave, open invitations, pending applications and tags in media go. Their organizer role ends with the link: a group they alone organized has none. The operator's early erasure keeps a reason in the log that names no one. Run by the server's daily job; refused to assistants and to POST /commands.",
    trust: true,
    destructive: true,
  },
  verifyIdentity: {
    description:
      "Marks the signed-in player's own profile as claimed with identity verified, recording only the result of the check, never the document. The player themself only. The check is simulated: the real API refuses it (code simulated) until a provider makes it.",
    trust: true,
  },
  openCall: {
    description:
      'Opens a call asking the network for players for a scheduled session (optionally paid, e.g. hiring a goalkeeper) or a championship team, or for teams to enter a championship, with an entry policy and number of spots. Organizers only. New ids: callId.',
    money: true,
    trust: true,
    undoneBy: 'closeCall',
  },
  closeCall: {
    description:
      'Closes an open call so nobody else can apply or be invited; answers already given stand. Organizers only.',
    trust: true,
    destructive: true,
  },
  applyToCall: {
    description:
      "The signed-in player asks to join an open call; for a team-entry call they give a team name, for a paid session call they may ask their own price. Anyone signed in who meets the call's entry policy. Does nothing if they already have an answer other than withdrawn.",
    money: true,
    trust: true,
    undoneBy: 'withdrawApplication',
  },
  decideApplication: {
    description:
      "Accepts or declines a pending application to a call. Accepting books a session place, puts the player on the team's bench, or enters their team, making them a group guest if needed. Organizers only. Refused if full, already answered, or the price changed. Name the applicant by applicantId, as the call lists them (playerId is its old name, accepted until 2027-01-17). New ids: attendanceId, membershipId, teamId.",
    money: true,
    trust: true,
    undoneBy: 'withdrawApplication',
  },
  inviteToCall: {
    description:
      'Invites a player to a call for players, adding an invitation they answer with answerInvitation. Organizers only. Only players with an open availability post; never minors; refused on a closed call or a call for teams. Does nothing if the player already applied or was invited. Name the person by personId, as their post does (playerId is its old name, accepted until 2027-01-17; a Player there stands for its Person).',
    trust: true,
    undoneBy: 'withdrawApplication',
  },
  answerInvitation: {
    description:
      'The invited player accepts or declines an invitation to a call. Accepting books the place as an accepted application would; accepting with asks at another price turns it into a pending request for the group to decide. The invited player only. New ids: attendanceId, membershipId.',
    money: true,
    trust: true,
    undoneBy: 'withdrawApplication',
  },
  withdrawApplication: {
    description:
      'Takes back a pending request (the player themself), an invitation (organizers), or an accepted session place before the session starts (either); the spot reopens and a booked attendance becomes out. Money already recorded stays. Not for team entries or championship rosters. Name the applicant by applicantId, as the call lists them (playerId is its old name, accepted until 2027-01-17).',
    trust: true,
    destructive: true,
    undoneBy: 'applyToCall',
  },
  setContact: {
    description:
      "Sets or removes (entry null) one contact channel (whatsapp, phone or instagram) on the signed-in player's own profile, with who may see it. The player themself only, organizers never. Refused for a minor.",
    trust: true,
  },
  postAvailability: {
    description:
      'Posts that the signed-in player is free to play (role, weekdays, periods, area), visible to the network for a fixed number of days, so organizers can invite them. Replaces their earlier open post. Anyone signed in except minors. New ids: availabilityId.',
    undoneBy: 'withdrawAvailability',
  },
  withdrawAvailability: {
    description:
      "Withdraws one of the signed-in player's availability posts, so they are no longer shown to the network or invitable. The poster only.",
    destructive: true,
  },
  createCompetition: {
    description:
      'Creates a championship with its format, stages, dates, venues and seeded teams, optionally with signed-up players of the group and an address (which publishes its page). Organizers of the group. Without a group, anyone signed in, with newGroup and an address: a group is made for it, with the caller as its organizer, and the championship is published from the start. Refused with neither groupId nor newGroup, with both, if dates do not fit, the address is taken, or a player is not in the group. New ids: competitionId, teams[].teamId; with newGroup, its groupId, membershipId and playerId (absent: the membershipId stands for it).',
    undoneBy: 'deleteCompetition',
  },
  changeCompetitionPlayers: {
    description:
      'Signs players up for a championship or takes them off the sign-up list, before or between placing them on teams. Organizers only. Refused if the championship is finished, a player added is not in the group, or a player removed is on a team (use changeCompetitionTeams first).',
    destructive: true,
  },
  changeCompetitionTeams: {
    description:
      "Edits a championship's teams and rosters, compare-and-set per team: change a team, add one while entries are open, or delete one (after null) only before it has games, otherwise use issueRuling with a withdrawal. Organizers only. Refused if a team changed meanwhile or is the wrong size.",
    destructive: true,
  },
  scheduleCompetitionMatch: {
    description:
      'Adds a game by hand to a championship stage that takes manual games, with its pairing, round and plan (date, court, referee). Organizers only. Refused if the stage takes no manual games or the date falls outside the championship. New ids: matchId.',
    undoneBy: 'discardMatch',
  },
  planMatches: {
    description:
      "Changes when, where or between whom championship games are played (one game or a whole round, postponed included), all or nothing and compare-and-set against each game's before. Organizers only. Refused if any game changed meanwhile, or its pairing is decided or it was already played.",
  },
  recordWalkover: {
    description:
      "Records a walkover (W.O.) in a championship game: which side, or both, did not show; the stage's rule gives the score. Organizers only. Refused for a non-competition match or a game already played. Taken back with voidEvent. New ids: eventId.",
    undoneBy: 'voidEvent',
  },
  abandonMatch: {
    description:
      'Records that a championship game stopped before its end and what it is worth (pending, resume, replay, stands, awarded); a later call replaces the decision. Resume puts it back on the schedule, else it is finished. Organizers only. Refused before kick-off or once finished. New ids: eventId.',
    destructive: true,
  },
  issueRuling: {
    description:
      "Issues a championship ruling others act on: a team's withdrawal, points taken, a suspension, a late entry, a draw of lots for a table, or the void of an earlier standing ruling (the only way to take one back). Organizers only. New ids: rulingId.",
    destructive: true,
  },
  changeStages: {
    description:
      "Replaces a championship's list of stages (its format), compare-and-set against before. Unplayed games of removed stages are set aside as discarded. Organizers only. Refused if a removed stage has played games or a played game would stop counting.",
    destructive: true,
  },
  changeCompetitionSettings: {
    description:
      "Replaces a championship's settings (timing, time zone, discipline, registration, availability, referees) at once, compare-and-set against before. Organizers only. Referees and teams named must belong to it, courts to its venues; a referee taken off loses their unplayed games.",
    destructive: true,
  },
  setCompetitionDates: {
    description:
      'Sets when a championship starts and ends, compare-and-set. Planned games falling outside must be listed exactly in unschedule; they lose their date. Organizers only. Refused while a played or live game would fall outside the new dates.',
  },
  setCompetitionAddress: {
    description:
      "Gives a championship its public address /c/slug, or null to have none. A group's championship is public only while it has one: without, its page opens to its group alone, by any link. A former slug stays its own and keeps leading to it. Organizers only. Refused if the slug is taken or not allowed, as with setSessionAddress.",
  },
  updateCompetition: {
    description:
      "Renames a championship, or changes its game format or players per team; only fields sent change, and a format sent alone keeps the size. Organizers only. The format and the size are refused once any of its games has a date or has been played. A new size keeps every team's formations for the size it leaves and lines each up in the one it kept for the new size, else the new size's usual formation.",
    destructive: true,
  },
  setCompetitionDescription: {
    description:
      "Sets the markdown description shown on a championship's overview, or clears it with null. Organizers only.",
  },
  submitCompetitionBallot: {
    description:
      "Casts or replaces the actor's ranking for one award of a finished championship; an empty ranking takes the ballot back. Anyone signed in who may vote: who played it, or an organizer. Refused unless the vote is open. pollId is new only when the award has no poll yet.",
  },
  closeCompetitionVote: {
    description:
      "Closes a finished championship's awards vote early; the result stands and no more ballots are taken. Organizers only. Refused if the championship has not finished or the vote is already closed. Nothing reopens it but the championship running again.",
    destructive: true,
  },
  setCompetitionPlaces: {
    description:
      "Sets a championship's main venue (null for none) and the venues and courts its games use, compare-and-set against before. Organizers only. Refused if a venue or court does not exist.",
  },
  addMedia: {
    description:
      "Puts an uploaded photo or video on a session (pelada) or championship, optionally linked to a match and tagging players. Any member, guest or organizer of its group. Files must be the group's, of that kind and unused; minors are never tagged. New ids: mediaId.",
    undoneBy: 'removeMedia',
  },
  editMedia: {
    description:
      "Changes a media item's title, description, linked match or tagged players; each field present is set and null clears it. Who added it or an organizer. Tagged players must be adults.",
  },
  removeMedia: {
    description:
      'Takes a media item down; it is kept and can be put back with restoreMedia. Who added it or an organizer.',
    destructive: true,
    undoneBy: 'restoreMedia',
  },
  restoreMedia: {
    description:
      'Puts back a media item taken down with removeMedia. Who added it or an organizer.',
    undoneBy: 'removeMedia',
  },
  addMediaNote: {
    description:
      "Pins a text note at a point of a photo or video, with an optional time span on a video. Any member, guest or organizer of the item's group. Refused on a taken-down item, or a span outside the video or on a photo. New ids: noteId.",
    undoneBy: 'removeMediaNote',
  },
  editMediaNote: {
    description:
      'Moves, retimes or rewrites a note on a media item; null clears a time. Its author or an organizer. The span must fit the video.',
  },
  removeMediaNote: {
    description:
      'Takes a note off a media item; it is kept, and only the operator puts it back, on request. Its author or an organizer.',
    destructive: true,
  },
  restoreMediaNote: {
    description:
      'Operator only, on request (backend.mjs restore): refused to assistants and to POST /commands. Puts back a note taken off with removeMediaNote, as its author or an organizer.',
    undoneBy: 'removeMediaNote',
  },
  markNoticesSeen: {
    description:
      "Records that the actor has read a championship's notices up to now, clearing their unread mark. Anyone signed in.",
  },
  createSeries: {
    description:
      "Links existing championships of one group as the divisions of a series' first season, best division first, with how many teams move up and down. Organizers of every championship named. Refused if one is already in a series. New ids: seriesId.",
  },
  startSeason: {
    description:
      "Starts the next season of a series: one new running championship per division, with the teams the last season's rankings send there and that division's format and settings. Organizers only. Refused until every division of the last season is finished. New ids: divisions[].competitionId.",
  },
  deleteSession: {
    description:
      'Deletes a session (pelada) with its matches, teams, answers, tallies and media, as a tombstone only the operator can bring back, on request. Courts booked for it are given back. Organizers only. Refused while its ledger (caixa) entries still count: reverse them first.',
    destructive: true,
  },
  restoreSession: {
    description:
      'Operator only, on request (backend.mjs restore): refused to assistants and to POST /commands. Brings back a session (pelada) deleted with deleteSession, with everything it had, as an organizer of its group. Refused if its group or its venue was deleted. Courts given back stay given back.',
    undoneBy: 'deleteSession',
  },
  deleteCompetition: {
    description:
      'Deletes a championship with its games, rulings and log, as a tombstone only the operator can bring back, on request. Courts booked for it are given back. Organizers only. Refused for a division of a series and while its ledger (caixa) entries still count.',
    destructive: true,
  },
  restoreCompetition: {
    description:
      'Operator only, on request (backend.mjs restore): refused to assistants and to POST /commands. Brings back a championship deleted with deleteCompetition, as one of its organizers. Refused if its group was deleted. Courts given back stay given back.',
    undoneBy: 'deleteCompetition',
  },
  deleteGroup: {
    description:
      'Deletes a whole group: members, sessions, championships, ledger (caixa) and media leave every screen, as a tombstone only the operator can bring back, on request. Courts it booked are given back. Organizers only. Players keep their profiles.',
    trust: true,
    destructive: true,
  },
  restoreGroup: {
    description:
      'Operator only, on request (backend.mjs restore): refused to assistants and to POST /commands. Brings back a group deleted with deleteGroup, with its members, sessions, championships and ledger (caixa) as they were, as an organizer of the group. Courts given back stay given back.',
    trust: true,
    undoneBy: 'deleteGroup',
  },
  deleteVenue: {
    description:
      'Deletes a venue nobody uses, as a tombstone only the operator can bring back, on request. Whoever added it or who may edit it (a manager of its club once claimed, else an organizer of a group playing there). Refused while any session, match, group slot, championship or booking that holds a court points at it; cancel such bookings first with cancelBooking.',
    destructive: true,
  },
  restoreVenue: {
    description:
      'Operator only, on request (backend.mjs restore): refused to assistants and to POST /commands. Brings back a venue deleted with deleteVenue, as whoever added it or may edit it.',
    undoneBy: 'deleteVenue',
  },
  revokeInvite: {
    description:
      'Ends an invite link now, so nobody else can join by it; who already joined stays. Organizers only. Has no effect on a link already expired.',
    trust: true,
    destructive: true,
  },
  setSessionCourtCost: {
    description:
      "Sets what a session's (pelada) court costs, in centavos, shared by those present; zero means no cost. Organizers only. Refused once the session is cancelled or its court expense stands in the ledger (caixa); then reverse that entry instead.",
    money: true,
  },
  inviteToGroup: {
    description:
      'Asks someone who has an account to join a group, as a member unless a role is given; they join only by accepting. Organizers only. Refused for someone without an account (added with addPlayers), anyone unreachable, while an invitation waits, or soon after they declined. Name them by personId (playerId is its old name, accepted until 2027-01-17). New ids: invitationId, membershipId.',
    trust: true,
    undoneBy: 'withdrawGroupInvitation',
  },
  answerGroupInvitation: {
    description:
      "Accepts or declines an invitation to join a group; accepting makes the person a member with the invited role, or links the player the invitation offers (joining it with a player they already have there), taking the fields in take where the person has none. Before answering, the person reads what comes with the player offered through linkOffer. A link writes a line to the group's log of links (playerLinks). Only the person invited. Refused if the invitation is no longer pending.",
    trust: true,
  },
  withdrawGroupInvitation: {
    description:
      'Withdraws a pending invitation to join a group. Organizers only. Refused once it was answered or withdrawn.',
    trust: true,
    destructive: true,
  },
  recordPeriod: {
    description:
      'Records that extra time began in a match, optionally golden goal or with goals untracked. Organizers (whoever may operate the match). Refused if the match was discarded or extra time already began. New ids: eventId.',
    undoneBy: 'voidEvent',
  },
  recordClock: {
    description:
      "Stops (running false) or restarts (running true) a live match's running clock; not play, the score ignores it. Organizers (whoever may operate the match). Refused unless the match is live. New ids: eventId.",
  },
  recordShootout: {
    description:
      'Records a penalty shoot-out: with neither score nor kicks it starts live (then use recordKick), with score it is written afterwards, with kicks all at once in order, which must decide it. Replaces any earlier decider. Organizers. New ids: eventId, kicks[].eventId.',
    undoneBy: 'voidEvent',
  },
  recordKick: {
    description:
      "Records one kick of the match's live shoot-out (scored or not, with optional taker and keeper). Organizers (whoever may operate the match). Refused unless that shoot-out is the standing one, undecided, and the order not yet taken. New ids: eventId.",
    undoneBy: 'voidEvent',
  },
  amendKick: {
    description:
      'Edits a recorded shoot-out kick by voiding it and appending its new version, which keeps its shoot-out and order. Organizers (whoever may operate the match). Refused if the target is not an official kick of this match or was already changed. New ids: eventId, replacementId.',
    destructive: true,
  },
} as const satisfies Record<CommandName, CommandDoc>

export function commandDoc(name: CommandName): CommandDoc {
  return commandDocs[name]
}

function fieldOf(input: unknown, key: string): unknown {
  return typeof input === 'object' && input !== null ? Reflect.get(input, key) : undefined
}

/**
 * Commands whose flag holds for some inputs only: a pelada with no court
 * cost charges nobody, a tally that is not taken back removes nothing, and a
 * championship renamed or given a format keeps every team's formations.
 */
const flaggedWhen: Partial<Record<CommandName, (input: unknown) => boolean>> = {
  createSession: (input) => fieldOf(input, 'courtCost') !== 0,
  saveTally: (input) => fieldOf(input, 'retracted') === true,
  updateCompetition: (input) => fieldOf(input, 'playersPerTeam') !== undefined,
}

/**
 * Whether a command is one an agent may not apply in a single unreviewed
 * step: it concerns money or trust, or it takes something away. Such a
 * command is asked for as a dry run first and applied with its confirmation
 * (docs/backend.md, "Agents"). With its input, a command flagged only for
 * some inputs (`flaggedWhen`) is asked for one only then; without, it is.
 */
export function needsConfirmation(name: CommandName, input?: unknown): boolean {
  const doc = commandDoc(name)
  const flagged = doc.money === true || doc.trust === true || doc.destructive === true
  if (!flagged || input === undefined) return flagged
  return flaggedWhen[name]?.(input) ?? true
}
