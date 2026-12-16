import {
  Attachment,
  Ballot,
  CallApplication,
  Attendance,
  AttributeChange,
  Booking,
  Club,
  Competition,
  CompetitionPoll,
  Group,
  GroupInvitation,
  Invite,
  LedgerEntry,
  LogEntry,
  Match,
  MatchEvent,
  Media,
  MediaFile,
  MediaNote,
  NextMatchPlan,
  NoticesSeen,
  OpenCall,
  PaymentClaim,
  Person as PersonRow,
  Photo,
  Player,
  PlayerAvailability,
  PlayerLink,
  PolicyOverride,
  Poll,
  Pool,
  Review,
  Ruling,
  Series,
  Session,
  SessionTally,
  SessionTeam,
  TeamDraft,
  Tie,
  Venue,
  VenueChange,
  VenueMedia,
  Vouch,
} from '@repo/domain'
import { z } from 'zod'

/**
 * The store's whole shape: every resource as an array of its rows. The mock's
 * seed scenario fills it, and the in-memory `Db` holds it (C22.8 step 8: it
 * left `seed.ts` so the rules never import the mock).
 */
export const Seed = z.object({
  players: z.array(Player),
  /* Who someone is, a Person for each account (docs/design/person-player.md, `seed-people.ts`). */
  people: z.array(PersonRow),
  venues: z.array(Venue),
  venueChanges: z.array(VenueChange),
  clubs: z.array(Club),
  bookings: z.array(Booking),
  venueMedia: z.array(VenueMedia),
  groups: z.array(Group),
  attributeChanges: z.array(AttributeChange),
  invites: z.array(Invite),
  sessions: z.array(Session),
  attendances: z.array(Attendance),
  teams: z.array(SessionTeam),
  /* No day is seeded with something said about its next match. */
  nextMatches: z.array(NextMatchPlan).default([]),
  /* No day is seeded with drafts of its teams. */
  teamDrafts: z.array(TeamDraft).default([]),
  tallies: z.array(SessionTally),
  ties: z.array(Tie),
  matches: z.array(Match),
  matchEvents: z.array(MatchEvent),
  ledger: z.array(LedgerEntry),
  /* Optional so a store saved before claims existed still loads. */
  paymentClaims: z.array(PaymentClaim).default([]),
  pools: z.array(Pool),
  attachments: z.array(Attachment),
  photos: z.array(Photo),
  mediaFiles: z.array(MediaFile),
  media: z.array(Media),
  mediaNotes: z.array(MediaNote),
  competitions: z.array(Competition),
  rulings: z.array(Ruling),
  competitionLog: z.array(LogEntry),
  noticesSeen: z.array(NoticesSeen),
  series: z.array(Series),
  polls: z.array(Poll),
  competitionPolls: z.array(CompetitionPoll),
  vouches: z.array(Vouch),
  openCalls: z.array(OpenCall),
  availabilities: z.array(PlayerAvailability),
  reviews: z.array(Review),
  overrides: z.array(PolicyOverride),
  /* Nobody is seeded as invited: one tap in the add-player form makes one. */
  groupInvitations: z.array(GroupInvitation).default([]),
  /* Nobody is seeded as linked by hand: each line comes from a link, an unlink or a join. */
  playerLinks: z.array(PlayerLink).default([]),
  /* Every seeded poll keeps its ballots in its array (shape 15): no ballot row. */
  ballots: z.array(Ballot).default([]),
  /* Every seeded call keeps its applications in its array (shape 16): no application row. */
  callApplications: z.array(CallApplication).default([]),
})
export type Seed = z.infer<typeof Seed>
export type SeedInput = z.input<typeof Seed>
