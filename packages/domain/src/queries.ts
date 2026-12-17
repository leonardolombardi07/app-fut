import { z } from 'zod'
import {
  AttachmentId,
  CompetitionId,
  CourtId,
  GroupId,
  GroupInvitationId,
  Instant,
  InviteId,
  MatchId,
  MediaFileId,
  OpenCallId,
  PersonId,
  PhotoId,
  PlayerId,
  LocalDate,
  SeriesId,
  SessionId,
  StageId,
  TeamId,
  VenueId,
} from './ids'
import { Slug } from './address'
import { Competition, Ruling } from './competition'
import { Match, MatchEvent } from './match'
import { Series } from './series'
import { Club, Venue, VenueChange } from './venue'
import { Booking } from './booking'
import { VenueMedia } from './media'
import { VenueDirectoryAnswer, VenueDirectoryInput } from './venue-directory'
import { Session, SessionMinutes, TeamColours } from './session'
import { GameFormat } from './game-format'
import { Centavos } from './money'
import { LinkOfferSummary } from './player-link'
import { SkillScore } from './score'
import { ContactLink } from './contact'
import { GroupColour, GroupIcon, GroupTimeZone, InviteRequirement, UsualSlot } from './group'
import { Foot, PersonName, Player, Position } from './player'
import {
  CallRole,
  PlayerApplication,
  PlayerAvailability,
  PostNote,
  TeamApplication,
} from './community'
import { EntryRule } from './trust'
import { MemberRole } from './player-standing'
import { BillingPeriod } from './ledger'
import { LedgerView, QueryZone } from './ledger-view'
import { ExpenseCategory } from './expense-category'
import { PaymentClaim } from './payment-claim'
import { Attachment } from './attachment'
import { cupsHead, publicHead, subjectKey, type SubjectKey } from './subjects'
import { StatsPeriod } from './stats-period'
import { GroupStatsAnswer, PlayerHistoryDayAnswer, PlayerStatsAnswer } from './group-stats-view'
import { AttributeGroup } from './attributes'
import { AboutNames, Review, ReviewAbout } from './review'

/*
 * Named queries: what can be asked for without downloading whole lists.
 *
 * A query is a name, an input, an output and a description, like a command.
 * It is answered on the server from the same rows the lists come from,
 * through the projections of this package (rosters, scores, tables, balances,
 * statistics), and only with what its caller may see: nothing of a group the
 * caller is not in, the caixa by the group's own visibility setting, ties to
 * organizers alone, and to a caller with no session only what a public
 * championship page shows, and a pelada's when and where by its id. A result is small and names everything by id and
 * by name, so the next call can use it.
 *
 * Written for a model first: an agent reads these descriptions to choose a
 * query, so each says what it answers and when to use it. The web app may
 * use one too; the prototype's mock answers them with the same code.
 *
 * Outputs never hold a contact, a person code, an invite code, a birth date
 * or a token, with one exception: `keeperJob`, a page's own query, gives a
 * hired goalkeeper the organizers' contact through `visibleContact`, the same
 * rule every screen uses. Money is integer centavos.
 */

type QuerySpec<Input extends z.ZodType, Output extends z.ZodType> = {
  /** For a model: what it answers and when to use it. */
  description: string
  input: Input
  output: Output
  /** Answered without a session too, with what a public page shows and nothing more. */
  public?: true
  /** Asked by the web app's own pages: not offered to agents as a tool. */
  forPages?: true
  /**
   * The subjects whose rows the answer is made from (data-loading.md section
   * 15). A query that names them is answered from those rows alone, inside
   * one snapshot, and travels with an `ETag` of their versions: a device that
   * already holds the answer is told so (`304`) before any row is read. Only
   * for an answer the clock does not change.
   */
  reads?: (input: z.output<Input>, reader: QueryReader) => readonly SubjectKey[]
  /**
   * For an answer read by no subject, the same for every reader (a public
   * page's): it is tagged by its own content, and these heads say when it is
   * worth asking again. A move the heads do not cover (a renamed player)
   * shows when it is asked again for another reason.
   */
  follows?: (output: z.output<Output>) => readonly string[]
  /** Raised whenever how the answer is made changes, so every `ETag` held before changes with it. */
  revision?: number
  /**
   * Counts the finished days of the history it reads: their games, tallies
   * and presence (`historyDayContent`), which stay in each day. A query that
   * does not count them never reads them.
   */
  days?: true
  /**
   * What happens to a subject of `reads` the reader cannot open: `own`, read
   * for their own rows alone where they stand in its group (left, or played
   * there from outside: read rule 2), its version in the tag; `skip`, left
   * out. Absent: the query is refused, as by any other read.
   */
  unopened?: (input: z.output<Input>, reader: QueryReader) => 'own' | 'skip'
  /**
   * Asks who is a minor (`isMinorOn`), which turns with the calendar: its tag
   * holds the day an age rule reads (`ageDayOf`), so a birthday moves it.
   */
  ages?: true
}

/** Who asks, as far as which subjects a query reads: a query of the reader's own groups names them. */
export type QueryReader = {
  person: string
  /** Every group where one of their Players is. */
  groups: readonly string[]
}

function query<Input extends z.ZodType, Output extends z.ZodType>(
  spec: QuerySpec<Input, Output>,
): QuerySpec<Input, Output> {
  return spec
}

/** A query only the web app's pages ask: its mark is part of its type (`PageQueryName`). */
function pageQuery<Input extends z.ZodType, Output extends z.ZodType>(
  spec: QuerySpec<Input, Output> & { forPages: true },
): QuerySpec<Input, Output> & { forPages: true } {
  return spec
}

/** A page copy of a query agents are offered: the same spec, marked for pages. */
function onPage<Spec extends QuerySpec<z.ZodType, z.ZodType>>(
  spec: Spec,
): Spec & { forPages: true } {
  return { ...spec, forPages: true }
}

/** How many days one `dayLabels` question names by id. */
export const dayLabelsMax = 50

/** How many receipts one `receipts` question names by id. */
export const receiptsMax = 50

/** A person as a result names them: the id to use in a command, and what to call them. */
const person = z.object({ playerId: z.string(), name: z.string() })

/** One number as the reviewers see it, and how many of them said it. */
const consensus = z.object({ value: SkillScore, reviewers: z.number().int() })

/** Why a review would be refused (`reviewRefusal`). */
const reviewRefusalCode = z.enum([
  'self',
  'outsider',
  'notInGroup',
  'minor',
  'neverPlayedTogether',
  'notThere',
  'notFinished',
  'otherGroup',
])

const role = z.enum(['admin', 'member', 'guest'])

/** How many rows a list query returns unless asked otherwise, and at most. */
const defaultLimit = 20
const maxLimit = 100
const limit = z.number().int().min(1).max(maxLimit).default(defaultLimit)

/** A session (pelada) in a list: enough to choose one and to read it with `sessionDay`. */
const sessionBrief = z.object({
  sessionId: z.string(),
  /** Absent: the day has no name and is known by its date. */
  name: z.string().optional(),
  status: z.enum(['scheduled', 'live', 'finished', 'cancelled']),
  /** An instant, UTC. */
  startsAt: z.string(),
  venue: z.object({ venueId: z.string(), name: z.string() }),
  confirmed: z.number().int(),
  /** Of `confirmed`, how many hold a place booked through a call, on top of the capacity (`fillOf`). Absent: an API before it. */
  booked: z.number().int().optional(),
  waitlisted: z.number().int(),
  /** `null`: no limit on places. */
  capacity: z.number().int().nullable(),
  /** The caller's own answer. */
  myAnswer: z.enum(['confirmed', 'waitlisted', 'out', 'unanswered']),
})
export type SessionBrief = z.infer<typeof sessionBrief>

const score = z.object({ home: z.number().int(), away: z.number().int() })

const matchTeam = z.object({ teamId: z.string(), name: z.string() })

const matchBrief = z.object({
  matchId: z.string(),
  status: z.enum(['scheduled', 'live', 'finished', 'discarded']),
  home: matchTeam,
  away: matchTeam,
  /** `null`: not played yet, or its score is not known. */
  score: score.nullable(),
  /** An instant, UTC: when it started, else when it is meant to. */
  at: z.string().optional(),
  /** A pelada match played to this many goals. Absent: none. */
  goalLimit: z.number().int().optional(),
})
export type MatchBrief = z.infer<typeof matchBrief>

/** A side of a served match as the match remembers it: its label, never its picture or anyone in it. */
const servedTeam = z.object({
  name: z.string().optional(),
  ordinal: z.number().int().optional(),
  colours: TeamColours.optional(),
})

const count = z.number().int().nonnegative()

/**
 * One match of the asker's in a group they are not in, as their own history
 * reads it (`playerHistory`): the score and what they did, never who else
 * played or scored.
 */
const servedMatch = z.object({
  matchId: MatchId,
  homeTeamId: TeamId,
  awayTeamId: TeamId,
  scheduledAt: Instant.optional(),
  startedAt: Instant.optional(),
  endedAt: Instant.optional(),
  home: servedTeam,
  away: servedTeam,
  score: z.object({ home: count, away: count }),
  /**
   * Each side a lineup puts the asker on (two: in goal for both), and whether
   * they started in goal there. Empty: no lineup names them, and the match is
   * not one of their games.
   */
  lineups: z.array(z.object({ side: z.enum(['home', 'away']), keeper: z.boolean() })).max(2),
  /** With no lineup: the side their own lines were logged for, when the log says. */
  loggedSide: z.enum(['home', 'away']).optional(),
  goals: count,
  assists: count,
  ownGoals: count,
  cards: z.object({ yellow: count, red: count, blue: count, green: count, white: count }),
})
export type ServedMatch = z.infer<typeof servedMatch>

/** What the caller sees of a group's caixa: `none` is someone outside the group. */
const moneyVisibility = z.enum(['everything', 'spending', 'own', 'none'])

const playStats = z.object({
  games: z.number().int(),
  won: z.number().int(),
  drawn: z.number().int(),
  lost: z.number().int(),
  goals: z.number().int(),
  assists: z.number().int(),
  /** Days played: sessions and championship days. */
  days: z.number().int(),
})

/** The asker's own answer to a call: no id, and never who asked them for the group. */
const ownPlayerApplication = PlayerApplication.omit({ playerId: true, invitedBy: true })
const ownTeamApplication = TeamApplication.omit({ playerId: true })

/** A call as its card shows it: how many places are left, never who took them. */
const feedCallBase = {
  id: OpenCallId,
  groupId: GroupId,
  policy: EntryRule,
  status: z.enum(['open', 'filled', 'closed']),
  openedAt: Instant,
  note: PostNote.optional(),
  spots: z.number().int().positive(),
  /** Places not yet taken: a count. */
  left: z.number().int().nonnegative(),
}

/** A call for a player for one pelada, as a card shows it. */
const sessionFeedCall = z.object({
  ...feedCallBase,
  kind: z.literal('session'),
  sessionId: SessionId,
  role: CallRole,
  /** What the group pays a hired goalkeeper, as the call says. */
  pays: Centavos.optional(),
  mine: ownPlayerApplication.optional(),
})

/** A call for a player for one of a championship's teams, as a card shows it. */
const teamFeedCall = z.object({
  ...feedCallBase,
  kind: z.literal('competitionTeam'),
  competitionId: CompetitionId,
  teamId: TeamId,
  role: CallRole,
  mine: ownPlayerApplication.optional(),
})

/** One card of the network feed: the call, and the labels of what it is for. */
const feedItem = z.object({
  call: z.discriminatedUnion('kind', [
    sessionFeedCall,
    teamFeedCall,
    z.object({
      ...feedCallBase,
      kind: z.literal('competitionEntry'),
      competitionId: CompetitionId,
      mine: ownTeamApplication.optional(),
    }),
  ]),
  groupName: z.string(),
  /** The clock its times are on: a pelada's group's (`groupTimeZone`), a championship's own (`competitionTimeZone`); the page across groups shows them there. Absent from an API before it. */
  timeZone: GroupTimeZone.optional(),
  venue: z.object({ venueId: VenueId, name: z.string(), neighborhood: z.string() }).optional(),
  /** On a call for a pelada. */
  session: z
    .object({
      sessionId: SessionId,
      startsAt: Instant,
      status: Session.shape.status,
      playersPerTeam: z.number().int(),
    })
    .optional(),
  /** On a call for a championship. */
  competition: z
    .object({
      competitionId: CompetitionId,
      name: z.string(),
      status: Competition.shape.status,
      format: GameFormat,
      playersPerTeam: z.number().int(),
      /** What a team pays to enter, on a call for teams only. */
      entryFee: Centavos.optional(),
      /** The call's own team: its chosen name, else its place (1 for the first registered). */
      team: z
        .object({ teamId: TeamId, name: z.string().optional(), ordinal: z.number().int() })
        .optional(),
    })
    .optional(),
})
export type DiscoverFeedItem = z.infer<typeof feedItem>

/** A pelada day of a career: the day and their own matches. */
const careerPelada = z.object({
  sessionId: SessionId,
  groupId: GroupId,
  startsAt: Instant,
  name: Session.shape.name,
  venueId: VenueId,
  playersPerTeam: Session.shape.playersPerTeam,
  matchMinutes: Session.shape.matchMinutes,
  /** Marked there by the presence pass: a day played without a match. */
  present: z.boolean(),
  /** Their goals of the day as the statistics count them: the larger of its matches and its total. */
  dayGoals: count,
  /** The day's best-player and best-goal polls they won. */
  crowns: count,
  bestGoals: count,
  matches: z.array(servedMatch),
  /** The day's finished matches, theirs or not ("3 of 9"). Absent from an API before it. */
  dayMatches: count.optional(),
})

/** A championship of a career: its own games they played. */
const careerChampionship = z.object({
  competitionId: CompetitionId,
  groupId: GroupId,
  name: z.string(),
  /** What a game's date is read in, as the championship's own pages read it. */
  timeZone: z.string(),
  matches: z.array(servedMatch.extend({ stageId: StageId, round: z.number().int() })),
  /**
   * Per day they played (in `timeZone`; `null`: undated games), its first
   * game's start and its finished games, theirs or not ("3 of 9"). Absent
   * from an API before it.
   */
  days: z
    .array(
      z.object({ day: z.string().nullable(), startsAt: Instant.nullable(), dayMatches: count }),
    )
    .optional(),
})

/** A career's numbers, as a player's row of the statistics counts them. */
const careerNumbers = z.object({
  days: count,
  games: count,
  won: count,
  drawn: count,
  lost: count,
  points: count,
  goals: count,
  goalsInGames: count,
  assists: count,
  goalsFor: count,
  goalsAgainst: count,
  cleanGames: count,
  keeperGames: count,
  cleanSheets: count,
  conceded: count,
  yellow: count,
  red: count,
  crowns: count,
  bestGoals: count,
  bestRun: count,
  currentRun: count,
  hatTricks: count,
  sessions: count,
  competitions: count,
  minutes: count,
  timedGames: count,
  goalsTimed: count,
  assistsTimed: count,
  goalsAgainstTimed: count,
})

const ownQueries = {
  whoAmI: query({
    description:
      'Who the caller is and every group they belong to, with their role in each. Call this first: its groupId values are what most other queries and commands need.',
    input: z.object({}),
    output: z.object({
      playerId: z.string(),
      name: z.string(),
      groups: z.array(
        z.object({
          groupId: z.string(),
          name: z.string(),
          role,
          /** The caller's own membership in it. */
          membershipId: z.string(),
          /** The caller's own Player in it: a person has one per group (P2). */
          memberPlayerId: z.string().optional(),
          players: z.number().int(),
        }),
      ),
    }),
  }),

  groupOverview: query({
    description:
      "One group at a glance: the caller's role, its fees, how many players, the next and the latest session (pelada), a live one if any, its championships, and the money still open as far as the caller may see it. Use it to answer 'what is happening in my group' before reading details.",
    input: z.object({ groupId: GroupId }),
    output: z.object({
      groupId: z.string(),
      name: z.string(),
      myRole: role,
      /** In centavos: what the group charges, not a debt. */
      fees: z.object({ monthly: z.number().int(), dropIn: z.number().int() }),
      players: z.object({
        total: z.number().int(),
        admins: z.number().int(),
        members: z.number().int(),
        guests: z.number().int(),
      }),
      /** The session being played now. */
      liveSession: sessionBrief.nullable(),
      /** The nearest scheduled session still ahead. */
      nextSession: sessionBrief.nullable(),
      /** The latest finished session. */
      lastSession: sessionBrief.nullable(),
      championships: z.array(
        z.object({
          competitionId: z.string(),
          name: z.string(),
          status: z.enum(['running', 'finished']),
        }),
      ),
      money: z.object({
        sees: moneyVisibility,
        /** Centavos the caller owes (positive) or is owed (negative). */
        myBalance: z.number().int(),
        /** Everything players still owe the group. Only to who sees everyone's balances. */
        outstanding: z.number().int().optional(),
        debtors: z.number().int().optional(),
        /** What the pot should be holding. Only to who sees the pot's spending. */
        potCash: z.number().int().optional(),
      }),
    }),
  }),

  groupPlayers: query({
    description:
      "The people of a group with their playerId and membershipId, role and position, optionally only those whose name contains 'search'. Use it to turn a name into the ids a command needs (answerSession, addCharge, updatePlayer).",
    input: z.object({
      groupId: GroupId,
      search: z.string().trim().min(1).max(60).optional(),
      limit,
    }),
    output: z.object({
      total: z.number().int(),
      players: z.array(
        person.extend({
          membershipId: z.string(),
          role,
          /** One of the thirteen positions (GOL, ZAG, ...). Absent: not said. */
          position: z.string().optional(),
          /** A profile nobody claimed: the person has no account. */
          hasAccount: z.boolean(),
          /** How they pay: monthly, dropIn, hired, or unset (nobody said; no fee). Only to organizers. */
          billing: z.string().optional(),
        }),
      ),
    }),
  }),

  groupSessions: query({
    description:
      "A group's sessions (peladas): 'upcoming' lists scheduled and live ones, nearest first; 'past' lists finished and cancelled ones, latest first. Use it to find a sessionId by date.",
    input: z.object({ groupId: GroupId, when: z.enum(['upcoming', 'past']), limit }),
    output: z.object({ total: z.number().int(), sessions: z.array(sessionBrief) }),
  }),

  sessionDay: query({
    description:
      'One session (pelada) in full: when and where, who answered in (confirmed or waiting), who is out, who was marked present, the teams as they are now, and every match with its score. Use it before marking presence, starting a match or recording a result: it gives the attendanceId, teamId and matchId values those commands need.',
    input: z.object({ sessionId: SessionId }),
    output: z.object({
      session: sessionBrief.extend({
        groupId: z.string(),
        playersPerTeam: z.number().int(),
        /** `null`: no time limit. */
        matchMinutes: z.number().int().nullable(),
        /**
         * Its next match ends when a team reaches `goals` (the day's first at
         * `first`), with the clock when there is one, whichever comes first.
         * Absent: no goal limit. Each match keeps its own: `matches[].goalLimit`.
         */
        goalLimit: z
          .object({ goals: z.number().int(), first: z.number().int().optional() })
          .optional(),
        /** Centavos. */
        courtCost: z.number().int(),
      }),
      confirmed: z.array(
        person.extend({
          attendanceId: z.string(),
          /** `null`: not checked yet. */
          present: z.boolean().nullable(),
        }),
      ),
      waitlist: z.array(person.extend({ attendanceId: z.string() })),
      out: z.array(person.extend({ attendanceId: z.string() })),
      /** How many of the group have not answered. */
      unanswered: z.number().int(),
      /** The teams of the day as they are now. A match keeps its own lineups: read `match`. */
      teams: z.array(matchTeam.extend({ players: z.array(person) })),
      matches: z.array(matchBrief),
      /** The day's goals were written down without matches. */
      tallied: z.boolean(),
    }),
  }),

  match: query({
    description:
      'One match: its two sides with who played, the score, and its log line by line (goals, own goals, cards, substitutions) with each eventId. It also gives nextSeq, the seq to send with the next event command (recordGoal, recordCard). Answered without a session for a game of a public championship.',
    input: z.object({ matchId: MatchId }),
    public: true,
    output: z.object({
      matchId: z.string(),
      status: z.enum(['scheduled', 'live', 'finished', 'discarded']),
      /** What it belongs to: exactly one of the two. */
      sessionId: z.string().optional(),
      competitionId: z.string().optional(),
      home: matchTeam.extend({ players: z.array(person) }),
      away: matchTeam.extend({ players: z.array(person) }),
      score: score.nullable(),
      startedAt: z.string().optional(),
      endedAt: z.string().optional(),
      /** The lines that stand, in order. A voided line is left out. */
      events: z.array(
        z.object({
          eventId: z.string(),
          type: z.string(),
          teamId: z.string().optional(),
          minute: z.number().int().optional(),
          /** Who the line is about: the scorer, the carded player. */
          player: person.optional(),
          assist: person.optional(),
          /** A card's colour, or what a line says beyond its type. */
          detail: z.string().optional(),
        }),
      ),
      /** The `seq` for the next event written to this match. */
      nextSeq: z.number().int(),
    }),
  }),

  championship: query({
    description:
      "A championship by its id or its public address: stages with their tables (points, games, goals), every game with its date and score, the top scorers and the champion once decided. Answered without a session too, and to anyone outside its group, with what the championship's public page shows, once it is public (an open championship, or a group's one with an address): adults' names only, no contact and no money.",
    input: z.object({ competition: z.union([CompetitionId, z.string().min(1).max(80)]) }),
    public: true,
    output: z.object({
      competitionId: z.string(),
      name: z.string(),
      status: z.enum(['running', 'finished']),
      /** Local date and time, as the organizers typed them. */
      startsAt: z.string(),
      endsAt: z.string(),
      /** The clock `startsAt` and `endsAt` are on (IANA). */
      timeZone: z.string(),
      /** Its own chosen address (`/c/{address}`), if it has one. */
      address: z.string().nullable(),
      /** Asked for by an address it had: its page is now at `address`, or at its id. */
      formerAddress: z.boolean(),
      /** Where it is played, when it names one venue. */
      venueName: z.string().nullable(),
      teams: z.array(matchTeam),
      stages: z.array(
        z.object({
          stageId: z.string(),
          name: z.string(),
          kind: z.string(),
          complete: z.boolean(),
          /** One table for a league, one per group in a group stage; empty for a knockout. */
          tables: z.array(
            z.array(
              z.object({
                rank: z.number().int(),
                team: matchTeam,
                played: z.number().int(),
                won: z.number().int(),
                drawn: z.number().int(),
                lost: z.number().int(),
                goalsFor: z.number().int(),
                goalsAgainst: z.number().int(),
                points: z.number().int(),
              }),
            ),
          ),
        }),
      ),
      games: z.array(matchBrief.extend({ stageId: z.string(), round: z.number().int() })),
      scorers: z.array(person.extend({ goals: z.number().int(), assists: z.number().int() })),
      champion: matchTeam.nullable(),
    }),
  }),

  championshipPage: pageQuery({
    description:
      "The rows a published championship's public page is drawn from: the championship, its games and their events, its rulings, and the series, venues and players they name, as a visitor reads them (players by name only, venues without contact or prices). The same for every reader, signed in or not; refused for an unpublished championship or an unknown address.",
    input: z.object({ address: z.string().min(1).max(80) }),
    public: true,
    forPages: true,
    follows: (output) => [publicHead(output.competitionId)],
    output: z.object({
      competitionId: z.string(),
      rows: z.object({
        competitions: z.array(Competition),
        series: z.array(Series),
        matches: z.array(Match),
        matchEvents: z.array(MatchEvent),
        rulings: z.array(Ruling),
        venues: z.array(Venue),
        players: z.array(Player),
      }),
    }),
  }),

  playerProfile: query({
    description:
      "One person as the caller may know them: name, position, foot, and for each group both are in, their role and their numbers there (games, wins, goals, assists). Without playerId it is the caller's own profile. Nothing from a group the caller is not in.",
    input: z.object({ playerId: PlayerId.optional() }),
    output: z.object({
      playerId: z.string(),
      name: z.string(),
      position: z.string().optional(),
      foot: z.string().optional(),
      hasAccount: z.boolean(),
      groups: z.array(
        z.object({
          groupId: z.string(),
          name: z.string(),
          role,
          membershipId: z.string(),
          stats: playStats,
        }),
      ),
    }),
  }),

  groupStats: pageQuery({
    forPages: true,
    /*
     * The finished days are the history's, the championships' games the group's
     * cups head's; the core decides who may ask.
     */
    reads: (input) => [
      subjectKey('core', input.groupId),
      subjectKey('history', input.groupId),
      cupsHead(input.groupId),
    ],
    /* 2: an absent `zone` is the group's own (C25.14), no longer always Sao Paulo's. */
    /* 3: a championship's day carries its own clock (C25.14 decision 11). */
    /* 4: a player's match says where the line-up had them start (the retrospective). */
    revision: 4,
    days: true,
    description:
      "A group's statistics over a period: totals, each day, each player's numbers, line-up pairs, trios and fours, head-to-heads, assist links and records, counted from its finished peladas and championship games. The period is the device's days in its zone (the group's when unsaid); peladas, championships and days of the week can be picked. `players` answers the players' rows alone.",
    input: StatsPeriod.extend({
      groupId: GroupId,
      detail: z.enum(['full', 'players']).default('full'),
      /** A player of the group: their days in what counts come with the answer (`history`). */
      playerId: PlayerId.optional(),
    }),
    output: z.object({
      groupId: GroupId,
      stats: GroupStatsAnswer,
      /** The whole history's players, for a running total: only with a period and `full`. */
      allTime: z.array(PlayerStatsAnswer).optional(),
      /** Newest first. */
      years: z.array(z.number().int()),
      /** With `playerId`: that player's days, newest last, as their games list reads them. */
      history: z.array(PlayerHistoryDayAnswer).optional(),
      everPlayed: z.boolean(),
      hasCompetitions: z.boolean(),
      /** What can be picked in the period, whatever is picked. */
      options: z.object({
        /** `name`: what its group calls the day, when it has one. */
        sessions: z.array(
          z.object({ sessionId: SessionId, startsAt: Instant, name: z.string().optional() }),
        ),
        competitions: z.array(z.object({ competitionId: CompetitionId, name: z.string() })),
        weekdays: z.array(z.number().int().min(0).max(6)),
      }),
    }),
  }),
  groupForm: pageQuery({
    forPages: true,
    /* The finished days and their logs are the history's; who is a member, the core's. */
    reads: (input) => [subjectKey('core', input.groupId), subjectKey('history', input.groupId)],
    revision: 2,
    days: true,
    description:
      "How each player of a group stands over its finished days: their record, what reviewers say (from three reviewers), how reliably they come, the organizers' last change to their numbers, and which days they were at.",
    input: z.object({ groupId: GroupId }),
    output: z.object({
      groupId: GroupId,
      players: z.array(
        z.object({
          playerId: PlayerId,
          record: z
            .object({
              games: z.number().int(),
              won: z.number().int(),
              drawn: z.number().int(),
              lost: z.number().int(),
              goals: z.number().int(),
              assists: z.number().int(),
              sessions: z.number().int(),
              sessionIds: z.array(SessionId),
            })
            .optional(),
          /** The trimmed mean of the reviewers' scores and how many they are; absent under three. */
          peer: z.object({ mean: z.number(), count: z.number().int() }).optional(),
          /** Show-up rate in percent, for members with history. */
          reliability: z.number().optional(),
          overallChange: z
            .object({ from: SkillScore, to: SkillScore, delta: z.number().int(), at: Instant })
            .optional(),
          /** Each number known on both sides of the last change, by key. */
          attributeDiff: z
            .array(
              z.object({
                key: z.string(),
                from: SkillScore,
                to: SkillScore,
                delta: z.number().int(),
              }),
            )
            .optional(),
          /**
           * The finished days they were at, in id order: answered in and not
           * marked absent, or on the pitch in a finished game of the day
           * (`presentBySession`). Absent: none. Revision 2, additive.
           */
          present: z.array(SessionId).optional(),
        }),
      ),
    }),
  }),

  groupBonds: pageQuery({
    forPages: true,
    /* Who is in, who brought whom, vouches and ties are the core's; games and days together, the history's. */
    reads: (input) => [subjectKey('core', input.groupId), subjectKey('history', input.groupId)],
    revision: 3,
    days: true,
    description:
      "Every pair of a group's players with anything between them, over its finished days: games on the same side, days both came to, whether one brought the other in, whether one vouched for the other, and to organizers who may see ties, what was declared about the pair. Also which days were counted, so a screen counts the others (a day being played) itself.",
    input: z.object({ groupId: GroupId }),
    output: z.object({
      groupId: GroupId,
      pairs: z.array(
        z.object({
          /** The pair in id order. */
          a: PlayerId,
          b: PlayerId,
          teammateMatches: z.number().int(),
          sessionsTogether: z.number().int(),
          invited: z.boolean(),
          vouched: z.boolean(),
          /** What an organizer declared; only to readers with `ties.view`. */
          tie: z.enum(['together', 'apart']).optional(),
        }),
      ),
      /** The finished days counted, in id order: any other day of the group is not in these numbers. */
      sessionIds: z.array(SessionId),
    }),
  }),

  comingGames: query({
    /* Who is on which side, and the championships themselves, are each group's core; their games, its cups head. */
    reads: (_input, reader) =>
      reader.groups.flatMap((group) => [subjectKey('core', group), cupsHead(group)]),
    /* A group left, or played in from outside, has no coming game of theirs to show. */
    unopened: () => 'skip',
    revision: 1,
    description:
      "The asker's championship games still to play, in every group they are in: each dated game on the schedule of a running championship where a side they are on plays, with the championship, the group, when it is planned and its two sides (team ids; their names are the championship's). No clock: which are coming up is the device's to say. A championship of no group is not here.",
    input: z.object({}),
    output: z.object({
      games: z.array(
        z.object({
          matchId: MatchId,
          competitionId: CompetitionId,
          groupId: GroupId,
          scheduledAt: Instant,
          homeTeamId: TeamId,
          awayTeamId: TeamId,
        }),
      ),
    }),
  }),

  myGroups: pageQuery({
    forPages: true,
    /* Who they are and where they play is their own; each group's face and open days, its core; their balance, its history. */
    reads: (_input, reader) => [
      subjectKey('me', reader.person),
      ...reader.groups.flatMap((group) => [
        subjectKey('core', group),
        subjectKey('history', group),
      ]),
    ],
    /*
     * A group they left, or played in from outside (a day they were hired
     * for), is not one of theirs: its core does not open for them, and it is
     * left out rather than emptying every other group (C27.10).
     */
    unopened: () => 'skip',
    /* 3: each group's clock (C25.16). */
    revision: 3,
    description:
      "The asker's groups, in the order they joined: each one's face and clock, their role, its sessions still to play or being played, and what they owe there (positive) or are owed.",
    input: z.object({}),
    output: z.object({
      groups: z.array(
        z.object({
          groupId: GroupId,
          name: z.string(),
          shortName: z.string().optional(),
          icon: GroupIcon.optional(),
          avatar: MediaFileId.optional(),
          colour: GroupColour.optional(),
          /** The group's clock (`groupTimeZone`): its days are shown on it. Absent from an API before it. */
          timeZone: GroupTimeZone.optional(),
          role: MemberRole,
          /**
           * Every session still to play or being played, earliest first: which is
           * "next" is the device's to say by its clock (a day stays next a while after
           * kick-off), so the answer never goes stale while nothing moves.
           */
          open: z.array(
            z.object({
              sessionId: SessionId,
              startsAt: Instant,
              status: z.enum(['scheduled', 'live']),
            }),
          ),
          myBalance: z.number().int(),
          /** How many payment claims wait for the asker to confirm or refuse: only to who decides them. */
          toConfirm: z.number().int().optional(),
        }),
      ),
    }),
  }),

  groupFacts: pageQuery({
    forPages: true,
    /* Finished days are the history's; championships and their games and rulings, the cups head; who may ask, the core. */
    /* A later page holds days alone: the cups head is the first page's. */
    reads: (input) => [
      subjectKey('core', input.groupId),
      subjectKey('history', input.groupId),
      ...(input.before === undefined ? [cupsHead(input.groupId)] : []),
    ],
    revision: 4,
    days: true,
    description:
      "What a group's home and lists say about its latest finished days (who played, games, goals, scorers, the best player voted) and every championship it hosts (games, results so far, dates, goals, champion). No clock: what is today, still to come and the order shown are the device's; a day still open is read from its own subject. Paged like a history page: pass 'next' as 'before' for older days; null: no more. A later page holds no championships. A cursor this query did not give is refused as invalid.",
    input: z.object({
      groupId: GroupId,
      /** The latest finished days, newest first. */
      limit: z.number().int().min(1).max(100).default(8),
      /** A page's `next`: the days older than its last. */
      before: z.string().min(1).max(200).optional(),
    }),
    output: z.object({
      groupId: GroupId,
      /** Where the next page starts, as `before`; null: these are the oldest days. */
      next: z.string().nullable(),
      days: z.array(
        z.object({
          session: Session,
          /** Confirmed and not marked absent: who played. */
          players: z.array(PlayerId),
          confirmed: z.number().int(),
          /** Of `confirmed`, how many hold a place booked through a call, on top of the capacity (`fillOf`). Absent: an API before it. */
          booked: z.number().int().optional(),
          matches: z.number().int(),
          goals: z.number().int(),
          scorers: z.array(
            z.object({ playerId: PlayerId, goals: z.number().int(), assists: z.number().int() }),
          ),
          detail: z.enum(['none', 'total', 'scorers', 'matches', 'full']),
          /** The clear winner of the day's closed best-player poll. */
          mvp: PlayerId.optional(),
        }),
      ),
      /**
       * The venues these days and championships name, whole: a list names
       * where each was played however old, as a subject's named rows do.
       * Absent from an API before revision 4: none, and the web looks them
       * up by id as before (a newer web must read an older API's answer).
       */
      venues: z.array(Venue).default([]),
      championships: z.array(
        z.object({
          competitionId: CompetitionId,
          games: z.number().int(),
          played: z.number().int(),
          live: z.boolean(),
          span: z.object({ from: z.string(), to: z.string() }).optional(),
          last: z.string().optional(),
          /** Every dated game on the schedule, earliest first: the device picks the next. */
          scheduled: z.array(z.string()),
          /**
           * When each game still owed a result was planned (on the schedule or
           * under way, not postponed), earliest first: the device tells which
           * are late. Absent from an API before revision 3.
           */
          awaiting: z.array(z.string()).optional(),
          goals: z.number().int().optional(),
          champion: TeamId.optional(),
        }),
      ),
    }),
  }),

  groupMoney: query({
    /* Players and their names are the core's; the ledger is the history's. */
    reads: (input) => [subjectKey('core', input.groupId), subjectKey('history', input.groupId)],
    /* 4: an absent `zone` is the group's own (C25.14), no longer always Sao Paulo's. */
    revision: 4,
    description:
      "A group's caixa (ledger) as far as the caller may see it: their own balance and unpaid charges always; the pot's cash and totals when the group shows its spending; everyone's balances and unpaid charges to organizers or when the group shows everything. Amounts are centavos; positive is owed to the group. The ledger only records: no money moves through the app.",
    input: z.object({
      groupId: GroupId,
      /** A pelada, championship or rateio, a period, a person or a category: the caixa's own views. */
      view: LedgerView.optional(),
      /** The time zone a view's days and a recorded entry's day are read in. Absent: the group's own (`groupTimeZone`). */
      zone: QueryZone.optional(),
      /**
       * The asker's month (YYYY-MM): then `monthSpent` is that month's
       * spending, and `monthly` (and the older `monthlyDue`) its fee's state.
       */
      month: BillingPeriod.optional(),
    }),
    output: z.object({
      groupId: z.string(),
      sees: moneyVisibility,
      /**
       * Only with `month`, to who manages the caixa: whether the group charges a
       * monthly fee, someone pays monthly and that month is not charged yet.
       */
      monthlyDue: z.boolean().optional(),
      /**
       * Only with `month`, to who manages the caixa of a group with a monthly
       * fee: that month's fee and the next's, charged (`done`) or not (`due`).
       */
      monthly: z
        .array(z.object({ period: BillingPeriod, state: z.enum(['due', 'done']) }))
        .optional(),
      /**
       * Only with `month`: what the caixa itself paid that month, and every
       * expense of the month by category, of what the asker may see.
       */
      monthSpent: z
        .object({
          total: z.number().int(),
          byCategory: z.array(z.object({ category: ExpenseCategory, amount: z.number().int() })),
        })
        .optional(),
      /**
       * Each pelada, championship and rateio with spending or money owed: what
       * was spent there of what the asker may see, and, only to who sees
       * everyone's money, what players still miss there.
       */
      places: z
        .array(
          z.object({
            kind: z.enum(['session', 'competition', 'pool']),
            id: z.string(),
            spent: z.number().int(),
            pending: z.number().int().optional(),
          }),
        )
        .optional(),
      /**
       * Only with `view`: what counts in it, as the asker may see it. Balances
       * and debts are everyone's to who sees everything, else only the asker's.
       * With a `person`, their position in the whole caixa and the debts that
       * involve them, as the caixa shows a person.
       */
      inView: z
        .object({
          /** The entries the asker sees in the view. */
          entries: z.number().int(),
          spent: z.number().int(),
          positions: z.array(z.object({ party: z.string(), amount: z.number().int() })),
          balances: z.array(z.object({ playerId: PlayerId, balance: z.number().int() })),
          pairwiseDebts: z.array(
            z.object({ from: z.string(), to: z.string(), amount: z.number().int() }),
          ),
          /**
           * The fees the asker sees in the view: how many, how many are marked
           * paid anywhere in the caixa, and what they come to.
           */
          fees: z
            .object({ count: z.number().int(), paid: z.number().int(), amount: z.number().int() })
            .optional(),
          /**
           * Of what the asker sees spent in the view, what the players carry
           * themselves (never the pot's part) and how many people carry it.
           */
          shared: z.object({ amount: z.number().int(), people: z.number().int() }).optional(),
        })
        .optional(),
      myBalance: z.number().int(),
      /**
       * The group's cash: what it began with here (`opening`, absent when none
       * stands; row shape 13), what was paid in, what it spent, what it should hold.
       */
      pot: z
        .object({
          cash: z.number().int(),
          received: z.number().int(),
          spent: z.number().int(),
          opening: z.number().int().optional(),
        })
        .optional(),
      /**
       * Names expenses were paid to outside the group, most used first, of the
       * expenses the asker sees (`payeesOf`): only to who may record an expense.
       */
      payees: z.array(z.string()).optional(),
      /** Everything players still owe, and how many owe. Only to who sees everyone's balances. */
      outstanding: z.number().int().optional(),
      debtors: z.number().int().optional(),
      /** Who owes (positive) or is owed (negative), largest debt first. */
      balances: z.array(person.extend({ balance: z.number().int() })).optional(),
      /**
       * The payment claims still open for the asker: every pending one they may
       * see (their own, or all of them for who manages the caixa), oldest first,
       * then their own latest refusals, newest first (`openClaims`).
       */
      claims: z.array(PaymentClaim).optional(),
      /** Charges not marked paid: the caller's own, or everyone's for who sees everything. */
      unpaidCharges: z.array(
        person.extend({
          entryId: z.string(),
          amount: z.number().int(),
          reason: z.string(),
          /** The month a monthly fee is for, as YYYY-MM. */
          period: z.string().optional(),
          sessionId: z.string().optional(),
          competitionId: z.string().optional(),
        }),
      ),
    }),
  }),

  playerReviews: pageQuery({
    forPages: true,
    /* The reviews are the history's; who is in the group and who is a minor, the core's. */
    /* A review's day or game, which `abouts` names, is the history's; a championship game, `cups:<group>`. */
    reads: (input) => [
      subjectKey('core', input.groupId),
      subjectKey('history', input.groupId),
      cupsHead(input.groupId),
    ],
    revision: 2,
    days: true,
    ages: true,
    description:
      "What the asker may read of one player's reviews in a group: the consensus, per group and per detail, and its trend, from three reviewers for anyone but the organizers; each voice apart only for the organizers; and the asker's own reviews of that player. Never another person's review. `abouts`: what names each day or game those reviews are about (the asker's own; the organizers', every review of the player).",
    input: z.object({ groupId: GroupId, playerId: PlayerId }),
    output: z.object({
      groupId: GroupId,
      playerId: PlayerId,
      /** `everything`: the organizers; `consensus`: the numbers; `tooFew`: under three reviewers; `none`: a minor's, to anyone but the organizers. */
      access: z.enum(['everything', 'consensus', 'tooFew', 'none']),
      /** How many reviewers count now; absent for `none`. */
      reviewers: z.number().int().optional(),
      overall: consensus.optional(),
      /** The organizers' alone: each voice apart and the latest review's date. */
      voices: z
        .object({ organizer: consensus.optional(), player: consensus.optional() })
        .optional(),
      lastAt: Instant.optional(),
      groups: z.array(z.object({ group: AttributeGroup, consensus })),
      details: z.array(z.object({ group: AttributeGroup, name: z.string(), consensus })),
      /** Some group or detail was rated, but by too few to show. */
      attributesHeld: z.boolean(),
      trend: z.array(z.object({ at: Instant, value: SkillScore, reviewers: z.number().int() })),
      /** The asker's own reviews of the player, withdrawn ones included, newest first. */
      mine: z.array(Review),
      /**
       * The facts that name each day or game the reviews the asker may read
       * are about: their own, and for the organizers every review of the
       * player. Absent from an API before revision 2.
       */
      abouts: z.array(z.object({ about: ReviewAbout, names: AboutNames })).optional(),
    }),
  }),

  reviewOptions: pageQuery({
    forPages: true,
    /* Finished days and the reviews' rule are the history's; who plays, the core's; championship games, `cups:<group>`. */
    reads: (input) => [
      subjectKey('core', input.groupId),
      subjectKey('history', input.groupId),
      cupsHead(input.groupId),
    ],
    revision: 2,
    days: true,
    ages: true,
    description:
      'Whether the asker may review one player of a group, and about what: an overall impression, a recent pelada both were at, a game of the pelada in hand, a championship and its days. A refusal says why (`self`, `neverPlayedTogether`, ...).',
    input: z.object({
      groupId: GroupId,
      playerId: PlayerId,
      /** What the review was opened about: offered first. */
      prefill: ReviewAbout.optional(),
      /** What is in hand: its games or days are offered too. */
      anchor: ReviewAbout.optional(),
    }),
    output: z.object({
      groupId: GroupId,
      playerId: PlayerId,
      /** Why an overall impression would be refused; absent when it may be sent. */
      refusal: reviewRefusalCode.optional(),
      /** Every link a send would accept, in the order offered; no `about`: an overall impression. */
      options: z.array(
        z.object({
          about: ReviewAbout.optional(),
          /** What names a day or game offered. Absent from an API before revision 2. */
          names: AboutNames.optional(),
        }),
      ),
    }),
  }),

  trustProfile: pageQuery({
    forPages: true,
    /* Vouches and who the players are, the core's; finished days and the caixa, the history's. */
    reads: (input) => [subjectKey('core', input.groupId), subjectKey('history', input.groupId)],
    revision: 1,
    days: true,
    description:
      'What an entry policy knows of each of up to 40 players of a group: a confirmed phone, a checked identity, a vouch, games played and show-up rate over its finished days, and whether they owe the caixa (only where the caixa shows the asker their balance). A player the group does not hold is left out.',
    input: z.object({ groupId: GroupId, playerIds: z.array(PlayerId).min(1).max(40) }),
    output: z.object({
      groupId: GroupId,
      players: z.array(
        z.object({
          playerId: PlayerId,
          phone: z.boolean(),
          identity: z.boolean(),
          vouched: z.boolean(),
          games: z.number().int(),
          /** Show-up rate in percent; absent without history. */
          reliability: z.number().int().optional(),
          hasDebt: z.boolean().optional(),
        }),
      ),
      /** The finished days the games and show-ups count: a device counts the others itself. */
      sessionIds: z.array(SessionId),
    }),
  }),

  groupTies: query({
    description:
      "The organizers' notes on which two players to keep together or apart when teams are made. Organizers only: anyone else is refused.",
    input: z.object({ groupId: GroupId }),
    output: z.object({
      ties: z.array(z.object({ a: person, b: person, kind: z.enum(['together', 'apart']) })),
    }),
  }),

  sessionAt: pageQuery({
    description:
      "Where a pelada's address leads the caller: a member of its group to the pelada itself, anyone else to its name alone when the address is its own chosen one, and to nothing of it otherwise. An id, an unknown address and one the caller may not open answer alike.",
    input: z.object({ address: z.string().min(1).max(80) }),
    public: true,
    forPages: true,
    output: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('member'), sessionId: SessionId }),
      /** An address it had: the one it has now. */
      z.object({ kind: z.literal('moved'), address: z.string() }),
      /** `title`: its name, only when asked by its own chosen address. */
      z.object({ kind: z.literal('visitor'), title: z.string().nullable() }),
    ]),
  }),

  sessionPreview: pageQuery({
    description:
      "When and where a pelada is, by its id, for the preview of a link to it: its start, its group's clock, how long it lasts, and its venue's name and neighbourhood. Nothing else of it: no name, group, people or money. The same for every reader, signed in or not; an unknown, removed or called-off pelada is refused alike (owner's decision, 2026-12-17).",
    input: z.object({ sessionId: SessionId }),
    public: true,
    forPages: true,
    output: z.object({
      startsAt: z.string(),
      /** The clock its pages show it on (IANA): its group's. */
      timeZone: z.string(),
      durationMinutes: z.number().int().nullable(),
      /** Its default venue. `null`: the venue is gone. */
      venue: z.object({ name: z.string(), neighborhood: z.string() }).nullable(),
    }),
  }),

  search: query({
    description:
      "Find things by name among what the caller may see: people of their groups, their groups, sessions (peladas) by name, championships and venues. Use it when the person names something and you need its id; narrow with 'kinds'.",
    input: z.object({
      text: z.string().trim().min(2).max(60),
      kinds: z
        .array(z.enum(['player', 'group', 'session', 'competition', 'venue']))
        .min(1)
        .optional(),
      limit,
    }),
    output: z.object({
      results: z.array(
        z.object({
          kind: z.enum(['player', 'group', 'session', 'competition', 'venue']),
          id: z.string(),
          name: z.string(),
          /** The group it was found in, for a player, a session or a championship. */
          groupId: z.string().optional(),
          groupName: z.string().optional(),
        }),
      ),
    }),
  }),

  findPeople: query({
    description:
      "People not yet in a group whom one of its organizers may bring in (then inviteToGroup), one per person: by a name, those who share another group with the caller; by a person's code, the one person it belongs to, whether or not they are in any group. Each is only what recognises them: names, photo, whether they have an account, how they were reached and the groups in common. Never a minor. Organizers of the group only; text of at least two letters, or a code.",
    input: z.object({ groupId: GroupId, text: z.string().trim().min(2).max(80) }),
    output: z.object({
      people: z.array(
        z.object({
          /** For someone with an account, their Person's id: what `inviteToGroup` takes and an invitation keeps. */
          playerId: PlayerId,
          /** Who they are, the same in every group (C27.16). Absent from an API before it. */
          personId: PersonId.optional(),
          firstName: PersonName,
          lastName: PersonName.optional(),
          nickname: z.string().optional(),
          photo: PhotoId.optional(),
          ageBand: z.literal('adult'),
          /** `guest`: nobody claimed the profile, so they are added at once; `claimed`: they are asked. */
          account: z.enum(['guest', 'claimed']),
          /** `groups`: they share a group with the caller; `code`: found by their code. */
          reach: z.enum(['groups', 'code']),
          /** Groups the caller and the person are both in. Empty when found by code. */
          groupsInCommon: z.array(GroupId),
        }),
      ),
    }),
  }),

  startFromCandidates: pageQuery({
    forPages: true,
    /* Each group's Players and who runs it are its core; only the reader's groups can be organized by them. */
    reads: (_input, reader) => reader.groups.map((group) => subjectKey('core', group)),
    /* A group they left or played in from outside has no roster of theirs to edit: left out, not refused (C27.10). */
    unopened: () => 'skip',
    revision: 1,
    /* A minor's photo is not shown: the answer turns with a birthday. */
    ages: true,
    description:
      "Players of the asker's other groups to start a new Player of this group from (then addPlayers with `from`): by a name, the Players of each group other than this one where the asker may edit the roster. Each is the name and photo that group shows and the group it is in; nothing of their history, money or ratings, which only addPlayers copies, and only what is ticked. Organizers of this group only; text of at least two letters.",
    input: z.object({ groupId: GroupId, text: z.string().trim().min(2).max(80) }),
    output: z.object({
      players: z.array(
        z.object({
          playerId: PlayerId,
          groupId: GroupId,
          firstName: PersonName,
          lastName: PersonName.optional(),
          nickname: z.string().optional(),
          photo: PhotoId.optional(),
        }),
      ),
    }),
  }),

  linkOffer: query({
    description:
      "What a person reads of a Player a group offers them, before taking it (owner's decision 4, 2026-12-12): the group, the name the group knows the Player by, how many days it played there and its balance in the group's caixa (positive: it owes). Nothing else of its rows, which open to the person only once linked. Only the person a pending invitation offering a Player asks (inviteToGroup with linkPlayerId); anyone else, an invitation offering no Player and a closed one are answered as not found.",
    input: z.object({ invitationId: GroupInvitationId }),
    output: LinkOfferSummary,
  }),

  joinPreview: query({
    description:
      'Two unlinked Players of one group before they are joined (then mergePlayers): for each, how many days it played there and, to who reads the whole caixa, its balance (positive: it owes); and the first day both were there, if any, which refuses the join. Organizers of the group (roster.edit) only; a Player of another group is not found.',
    input: z.object({ groupId: GroupId, keep: PlayerId, merge: PlayerId }),
    output: z.object({
      players: z.array(
        z.object({
          playerId: PlayerId,
          days: z.number().int().nonnegative(),
          balance: Centavos.optional(),
        }),
      ),
      metOn: z
        .discriminatedUnion('kind', [
          z.object({ kind: z.literal('session'), sessionId: SessionId }),
          z.object({ kind: z.literal('competition'), competitionId: CompetitionId }),
        ])
        .optional(),
    }),
  }),

  networkCards: query({
    description:
      'What may be learned of a player before playing with them, told only to the player, to members of a group in common, to whoever runs the calls of a group the player answered, and to whoever runs calls anywhere once the player posted that they are free (read rules, `readsNetworkCard`): position, other positions, foot, whether their phone and identity are verified, how many groups vouch for them, days played, groups played with, show-up rate in percent (null with no history) and days played when hired. Ask by player ids (at most 100); a minor, an unknown id and a player the asker may not read are left out alike. No contact, ratings or money.',
    input: z.object({
      playerIds: z
        .array(PlayerId)
        .min(1)
        .max(100)
        .refine((ids) => new Set(ids).size === ids.length, 'An id is listed once'),
    }),
    output: z.object({
      cards: z.array(
        z.object({
          playerId: PlayerId,
          position: Position.optional(),
          otherPositions: z.array(Position),
          foot: Foot.optional(),
          phone: z.boolean(),
          identity: z.boolean(),
          vouches: z.number().int(),
          days: z.number().int(),
          groups: z.number().int(),
          reliability: z.number().nullable(),
          booked: z.number().int(),
        }),
      ),
    }),
  }),

  freePlayers: pageQuery({
    description:
      "One page of the players who posted that they are free to play, for whoever runs the calls of a group (they invite them to a call): each open post (role, weekdays, periods, area, note, when posted and until when) with what recognises its player (names and photo), newest first (by when posted, then by id). Never the asker's own post (it is theirs in `me`), a minor's, a withdrawn or lapsed one, and never contact. Anyone who runs no calls gets an empty page. Pass 'nextCursor' as 'cursor' for the next page; null: no more. A cursor this query did not give is refused as invalid. With 'playerIds' (at most 100), it answers those players' open posts alone, no cursor with it: what a panel opened by its address reads. 'role' keeps the posts that fit it (one free for either fits both). 'outside' leaves out the players of that group, for whoever runs its calls (a group's own hiring); anyone else is refused as forbidden. 'total' is how many posts the whole list holds under the same filters, the same on every page.",
    input: z.object({
      /** Opaque: as the last answer gave it. */
      cursor: z.string().min(1).max(200).optional(),
      playerIds: z
        .array(PlayerId)
        .min(1)
        .max(100)
        .refine((ids) => new Set(ids).size === ids.length, 'An id is listed once')
        .optional(),
      role: CallRole.optional(),
      outside: GroupId.optional(),
      limit,
    }),
    output: z.object({
      posts: z.array(
        z.object({
          post: PlayerAvailability,
          player: z.object({
            playerId: PlayerId,
            firstName: PersonName,
            lastName: PersonName.optional(),
            nickname: z.string().optional(),
            photo: PhotoId.optional(),
          }),
        }),
      ),
      /** Every post the list holds, not the page: what a count shows. */
      total: z.number().int().nonnegative(),
      nextCursor: z.string().nullable(),
    }),
    forPages: true,
  }),

  callSessions: query({
    description:
      "The pelada behind each open call for a player or a goalkeeper (as the open call names it, by sessionId), for someone outside its group deciding whether to answer: when it starts, whether it is still scheduled, where (venueId, courtId) and how it is played (players per team, minutes per match, how many may come), how many are confirmed, and the group's record (peladas finished, people hired for them). Ask by call ids (at most 100); a call for a championship, one whose pelada is gone, and one the asker may not read (not of their group, not naming them, not offered them by the feed: `readsCall`) are left out alike. Never who plays, nor money beyond the call itself.",
    input: z.object({
      callIds: z
        .array(OpenCallId)
        .min(1)
        .max(100)
        .refine((ids) => new Set(ids).size === ids.length, 'An id is listed once'),
    }),
    output: z.object({
      sessions: z.array(
        z.object({
          callId: OpenCallId,
          sessionId: SessionId,
          groupId: GroupId,
          /** The clock of its group (`groupTimeZone`): the page across groups shows its times there. Absent from an API before it. */
          timeZone: GroupTimeZone.optional(),
          startsAt: Instant,
          status: Session.shape.status,
          venueId: VenueId,
          /** Where it is, for a reader who holds no subject naming it. Absent: no such venue, or an API before it. */
          venue: z
            .object({ venueId: VenueId, name: z.string(), neighborhood: z.string() })
            .optional(),
          courtId: CourtId.optional(),
          playersPerTeam: z.number().int(),
          /** `null`: matches without a set length. */
          matchMinutes: z.number().int().nullable(),
          /** Absent: no limit. */
          capacity: z.number().int().optional(),
          /** How many are confirmed now: a count, never who. */
          confirmed: z.number().int(),
          /** Of `confirmed`, how many hold a place booked through a call, on top of the capacity (`fillOf`). Absent: an API before it. */
          booked: z.number().int().optional(),
          /** The group's record on the app: peladas it finished, and keepers or players it hired for them. */
          groupDays: z.number().int(),
          groupHired: z.number().int(),
          /** The person asking is in this pelada (they answered "in"): about them alone. */
          askerIn: z.boolean(),
        }),
      ),
    }),
  }),

  venueDirectory: query({
    description:
      "The venue directory, for anyone signed in choosing a place: every venue whose name, neighbourhood, city or address holds each word of 'text', nearest first from 'near' (venues with no pin after, by name) or by name, a page at a time ('cursor' is a page's 'nextCursor'). Each venue whole, as its page shows it. A venue a group, day or championship already uses comes with that instead.",
    input: VenueDirectoryInput,
    output: VenueDirectoryAnswer,
  }),

  dayLabels: pageQuery({
    forPages: true,
    /* Who may ask, the core; a day still open, the core too; a finished one, the history. */
    reads: (input) => [subjectKey('core', input.groupId), subjectKey('history', input.groupId)],
    revision: 1,
    description:
      "How a group's pelada days are named, however old: when each was, its own name, where and whether it was played, nothing else of it (no answers, games or money). The days asked by id that are this group's, and the latest finished or cancelled days, newest first, up to `latest`. A day of another group, or unknown, is left out. Members of the group only, any role; anyone else is told the group is not found.",
    input: z.object({
      groupId: GroupId,
      /** The days a screen names (a caixa's entries, its spending): at most 50 a question. */
      sessionIds: z.array(SessionId).max(dayLabelsMax).default([]),
      /** How many of the latest days the history holds to add: 0, none. */
      latest: z.number().int().min(0).max(20).default(0),
    }),
    output: z.object({
      groupId: GroupId,
      /** Each day once, the latest first. */
      days: z.array(
        Session.pick({ id: true, startsAt: true, name: true, venueId: true, status: true }),
      ),
    }),
  }),

  receipts: query({
    /* Who may ask, the core; the entries, claims and files that decide what is sent, the history. */
    reads: (input) => [subjectKey('core', input.groupId), subjectKey('history', input.groupId)],
    revision: 1,
    description:
      "A group's receipts asked by id, the files an entry or a payment claim on screen names: each one the caller is sent where it is stored (the caixa's read rule, `caixaSeen`), those they uploaded and those the entries and claims they may see name. A file of another group, one they may not see and an unknown id are left out alike. Members of the group only, any role; anyone else is told the group is not found.",
    input: z.object({
      groupId: GroupId,
      /** The files an entry or claim names, or the ones just picked: at most 50 a question. */
      ids: z.array(AttachmentId).min(1).max(receiptsMax),
    }),
    output: z.object({
      groupId: GroupId,
      /** Each file once, by id. */
      receipts: z.array(Attachment),
    }),
  }),

  venuePage: query({
    description:
      "One venue's own page, for anyone signed in: the venue whole, the club that runs it (with its managers) or null, whether the reader manages it and may edit it, who changed it (newest first), its own photos and videos (taken-down ones included, as the page decides what to show), and every booking of its courts, whatever became of it. The directory's rows: what any signed-in reader may see. Who plays and the days themselves are the agenda's (`venueAgenda`).",
    input: z.object({ venueId: VenueId }),
    output: z.object({
      /** Null: no such venue, which its page says as a page not found; the rest is then empty. */
      venue: Venue.nullable(),
      club: Club.nullable(),
      /** Answers bookings and holds courts for the venue itself. */
      manages: z.boolean(),
      /** May edit it, by the rule `editVenue` checks (`mayEditVenue`). */
      editable: z.boolean(),
      changes: z.array(VenueChange),
      media: z.array(VenueMedia),
      bookings: z.array(Booking),
    }),
  }),

  venueAgenda: query({
    description:
      "What takes a venue's courts and who plays there, for anyone signed in looking at its page: every pelada set there (time, court, status; its name only to its group's members and the venue's managers), the championships that use it (name, address, status; a group's one not yet published only to its group's members and the venue's managers) with each game's span, the groups that appear in its agenda (name and look) and, to their members and the venue's managers only, the groups with usual days there and those usual times (empty to anyone else), and whether anything still uses it. Never who plays, money or contacts; bookings themselves are in the bookings list.",
    input: z.object({ venueId: VenueId }),
    output: z.object({
      sessions: z.array(
        z.object({
          sessionId: SessionId,
          groupId: GroupId,
          venueId: VenueId,
          courtId: CourtId.optional(),
          startsAt: Instant,
          /** How long it lasts. Absent: not said. */
          durationMinutes: SessionMinutes.optional(),
          status: Session.shape.status,
          /** Only to the group's members and the venue's managers. */
          name: z.string().optional(),
        }),
      ),
      competitions: z.array(
        z.object({
          competitionId: CompetitionId,
          groupId: GroupId.optional(),
          name: z.string(),
          slug: Slug.optional(),
          status: Competition.shape.status,
          /** It uses this venue; else only a booking here names it. */
          here: z.boolean(),
        }),
      ),
      /** A championship game's span here, in milliseconds since the epoch. */
      games: z.array(
        z.object({
          matchId: MatchId,
          competitionId: CompetitionId,
          courtId: CourtId.optional(),
          start: z.number(),
          end: z.number(),
        }),
      ),
      groups: z.array(
        z.object({
          groupId: GroupId,
          name: z.string(),
          icon: GroupIcon.optional(),
          colour: GroupColour.optional(),
          /** Its usual days at this venue: to its members and the venue's managers only, else empty. */
          slots: z.array(UsualSlot),
        }),
      ),
      /** Anything still points at the venue, so it cannot be deleted (`deleteVenue` refuses the same). */
      inUse: z.boolean(),
      /** Something besides a booking that holds a court points at it: bookings alone can be cancelled. */
      usedBesidesBookings: z.boolean(),
    }),
  }),

  callCompetitions: query({
    description:
      "The championship behind each open call for a team or for a team's players (as the open call names it), for someone outside its group deciding whether to answer: its name, format, players per team, minutes per match, status and venue (and the entry fee on a call for teams), every team by name with how many players it has, whether the person asking already plays in it, and the next games (up to three of the call's team, or the first of all for a call for teams). Ask by call ids (at most 100); a call for a pelada, one whose championship is gone, and one the asker may not read (`readsCall`, as for `callSessions`) are left out alike. Never who plays.",
    input: z.object({
      callIds: z
        .array(OpenCallId)
        .min(1)
        .max(100)
        .refine((ids) => new Set(ids).size === ids.length, 'An id is listed once'),
    }),
    output: z.object({
      competitions: z.array(
        z.object({
          callId: OpenCallId,
          competitionId: CompetitionId,
          groupId: GroupId.optional(),
          /** The championship's own clock (`competitionTimeZone`), group or none: the page across groups shows its times there. Absent from an API before it. */
          timeZone: GroupTimeZone.optional(),
          name: z.string(),
          status: Competition.shape.status,
          format: GameFormat,
          playersPerTeam: z.number().int(),
          matchMinutes: z.number().int(),
          /** What a team pays to enter, on a call for teams only. */
          entryFee: Centavos.optional(),
          venueId: VenueId.optional(),
          /** `null`: no limit per team. */
          maxPlayers: z.number().int().nullable(),
          /** In registration order: the name it chose, if any, and how many play for it. */
          teams: z.array(
            z.object({ teamId: TeamId, name: z.string().optional(), players: z.number().int() }),
          ),
          /** The person asking is already on one of its teams. */
          askerPlays: z.boolean(),
          /** Soonest first. */
          next: z.array(
            z.object({
              matchId: MatchId,
              scheduledAt: Instant,
              homeTeamId: TeamId,
              awayTeamId: TeamId,
            }),
          ),
        }),
      ),
    }),
  }),

  discoverFeed: pageQuery({
    description:
      "One page of the network feed the asker reads in Descobrir: open calls of other groups for a player, a goalkeeper or a team that the asker may answer, newest first (by when the call was opened, then by id), with only what a card shows (the group's and venue's names, when, how it is played, how many places are left, the asker's own answer; never who else answered). Calls of groups the asker runs, calls whose pelada or championship is over, a pelada of a group the asker is in or already plays, and a championship the asker plays in are left out (`offeredInFeed`). A minor gets nothing: no invitations, no items, and nothing by 'callId'. 'kind' and 'role' narrow it as the screen's chips do. Calls inviting the asker come apart, on the first page only (no cursor), unfiltered. Pass 'nextCursor' as 'cursor' for the next page; null: no more. A cursor this query did not give, or whose call the asker can no longer see, is refused as invalid: start again without one. With 'callId', it answers that one call in 'items' if the feed offers it to the asker or it invites them, else nothing; no cursor or filter with it.",
    input: z.object({
      kind: z.enum(['session', 'competition']).optional(),
      role: CallRole.optional(),
      /** Opaque: as the last answer gave it, for the same 'kind' and 'role'. */
      cursor: z.string().min(1).max(200).optional(),
      callId: OpenCallId.optional(),
      limit,
    }),
    output: z.object({
      invitations: z.array(feedItem),
      items: z.array(feedItem),
      nextCursor: z.string().nullable(),
    }),
    forPages: true,
  }),

  invite: pageQuery({
    description:
      "What an invite link shows the signed-in person holding it: whether it exists and is open, expired (or revoked) or used up, and only while it is open, the group's name, what it asks of who joins, and the pelada it leads to (its own, or the group's next one for a link to the group): when, where, how many places, how many are confirmed and who is going, in roster order, each as the minimal card (names and the shown photo, no id). Given the player this browser joined as, also their own place, with no name, if that player is the asker and joined through an invite of the same organizer. A closed invite answers its state, and to someone who takes part in its pelada (a member of its group, or answered for it) which pelada it is, to read there: access comes from taking part, not from the link. For someone signed in, by invite id.",
    input: z.object({
      inviteId: InviteId,
      /**
       * Who this browser joined as through the link: answered their own place
       * in the pelada, if they joined as `joinByInvite` makes a player.
       */
      playerId: PlayerId.optional(),
    }),
    output: z.discriminatedUnion('state', [
      /** No invite has this id. */
      z.object({ state: z.literal('missing') }),
      z.object({
        state: z.literal('expired'),
        /** The pelada the link led to, only to someone who takes part in it: read it there. */
        sessionId: SessionId.optional(),
      }),
      z.object({
        state: z.literal('exhausted'),
        /** As for `expired`. */
        sessionId: SessionId.optional(),
      }),
      z.object({
        state: z.literal('open'),
        groupId: GroupId,
        groupName: z.string(),
        requires: InviteRequirement,
        /** `null`: a link to the group, which has no pelada ahead. */
        session: z
          .object({
            sessionId: SessionId,
            startsAt: Instant,
            /** How long it lasts. Absent: not said. */
            durationMinutes: SessionMinutes.optional(),
            venueId: VenueId,
            /** Where it is, for a reader who holds no subject naming it. Absent: no such venue, or an API before it. */
            venue: z
              .object({ venueId: VenueId, name: z.string(), neighborhood: z.string() })
              .optional(),
            capacity: z.number().int().optional(),
            confirmed: z.number().int(),
            /** Of `confirmed`, how many hold a place booked through a call, on top of the capacity (`fillOf`). Absent: an API before it. */
            booked: z.number().int().optional(),
            /** How many wait for a place: a count. */
            waitlisted: z.number().int(),
            /** Display names only, no ids, in roster order: the previous release's form of `goingCards`. */
            going: z.array(z.string()),
            /**
             * Who is going, in roster order, each as the minimal card (read
             * rule 4): names and the shown photo, no id, so nothing links to a
             * profile. Absent from an API before C24.3.
             */
            goingCards: z
              .array(
                z.object({
                  firstName: PersonName,
                  lastName: PersonName.optional(),
                  nickname: z.string().optional(),
                  photo: PhotoId.optional(),
                }),
              )
              .optional(),
            /**
             * The place of the player asked about, with no name. Absent when
             * they are not someone who joined through an invite of this
             * group's organizer, are a minor, or never answered.
             */
            you: z
              .discriminatedUnion('status', [
                z.object({ status: z.literal('confirmed') }),
                z.object({
                  status: z.literal('waitlisted'),
                  position: z.number().int().positive(),
                }),
                z.object({ status: z.literal('out') }),
              ])
              .optional(),
          })
          .nullable(),
      }),
    ]),
    forPages: true,
  }),

  contacts: query({
    description:
      "How to reach these people, for anyone signed in: each channel (WhatsApp, phone, Instagram) only to its audience as the contact rule defines it, across every Player of the asker and of each person (a group in common, or a group one is booked to play for while that pelada is scheduled or live; anyone else only where the asker may read their network card, as a call's manager reads who answered it). Only the links: never the audience or why. A minor's contact is never told. An id the asker may not reach, or who shows them nothing, is left out as an unknown one is.",
    input: z.object({ playerIds: z.array(PlayerId).min(1).max(100) }),
    output: z.object({
      contacts: z.array(z.object({ playerId: PlayerId, links: z.array(ContactLink) })),
    }),
  }),

  keeperJob: pageQuery({
    description:
      "For a goalkeeper hired through a pelada's call, by call id: the group's organizers by display name, each with the ways to reach them that their own contact settings show this goalkeeper (by the same rule as everywhere: while the booking is for a pelada scheduled or being played, the goalkeeper counts as someone who plays with the group), the agreed fee, and whether the group opens the pelada's tabs to its hired goalkeepers (`day`). Answers `none` to anyone the call did not hire. Never who else plays, ratings or the group's money.",
    input: z.object({ callId: OpenCallId }),
    output: z.discriminatedUnion('state', [
      /** The caller is not hired through this call, or there is no such call. */
      z.object({ state: z.literal('none') }),
      z.object({
        state: z.literal('booked'),
        callId: OpenCallId,
        groupId: GroupId,
        sessionId: SessionId,
        /** What the group agreed to pay: their own price, else the offer; `null` when unpaid. */
        fee: Centavos.nullable(),
        /**
         * Every adult organizer by name. `contact` is empty when their
         * settings show this goalkeeper nothing, so the page can still say
         * who to look for.
         */
        organizers: z.array(z.object({ name: z.string(), contact: z.array(ContactLink) })),
        /** The group opens the pelada's tabs to its hired goalkeepers (`KeeperView` is `day`). */
        day: z.boolean(),
      }),
    ]),
    forPages: true,
  }),

  myCalls: pageQuery({
    description:
      "The calls for a player or a goalkeeper that concern the asker, from any group, for their own agenda and to-do list: every one they asked to join, were invited to, were booked through or took back (whatever its state), and every open call for a goalkeeper that the network feed offers them (`offeredInFeed`: never to a minor, nor a pelada of their own group). Each with what a feed card says of the call (what it is for, its state, places left, what it pays) and only the asker's own answer, absent on an offer they have not answered; and the name and look of each group named (no picture). Never who else answered, nor which organizer asked them. Calls for whole teams are answered in the feed. Oldest first.",
    input: z.object({}),
    output: z.object({
      calls: z.array(z.discriminatedUnion('kind', [sessionFeedCall, teamFeedCall])),
      groups: z.array(
        z.object({
          groupId: GroupId,
          name: z.string(),
          icon: GroupIcon.optional(),
          colour: GroupColour.optional(),
        }),
      ),
    }),
    forPages: true,
  }),

  careerOutside: pageQuery({
    description:
      "The asker's own career in the groups they are not in now: groups they left, and those they played in as a guest or a hired goalkeeper. Per group its name and look (no picture) and, for one they left, when they joined and left (`leftAt` absent: not known, a departure from before the day was kept). Per pelada and championship day they played, the day and their own matches: the score, the team labels, their side, and their own goals, assists, own goals and cards, whether they started in goal, their goals in the day's total and the day's polls they won. Never anyone else's name or id, nor ratings, notes, ties, the caixa or anything of the group beyond its label. Days of a group they left are served up to the day they left (else their last answered day there), and after it only those they played. A group they are in again is not here: its rows are theirs again. Nothing of a deleted group.",
    input: z.object({}),
    output: z.object({
      groups: z.array(
        z.object({
          groupId: GroupId,
          name: z.string(),
          icon: GroupIcon.optional(),
          colour: GroupColour.optional(),
          joinedAt: Instant.optional(),
          leftAt: Instant.optional(),
        }),
      ),
      peladas: z.array(careerPelada),
      championships: z.array(careerChampionship),
    }),
    forPages: true,
  }),

  /* ---- C22.3 stage B: career, seriesTable, addressFree (kept together) ---- */

  career: pageQuery({
    forPages: true,
    /*
     * The finished days are each group's history; who is whose Player, its core.
     * The asker's own career reads every group they stand in, those they left
     * included (read rule 2); another person's, only the asker's groups.
     */
    reads: (_input, reader) =>
      reader.groups.flatMap((group) => [
        subjectKey('core', group),
        subjectKey('history', group),
        cupsHead(group),
      ]),
    unopened: (input, reader) =>
      input.playerId === undefined || input.playerId === reader.person ? 'own' : 'skip',
    /* 3: each group's clock (C25.16). */
    /* 4: no 'zone' cuts each day on its own calendar (C25.14 decision 10). */
    revision: 4,
    days: true,
    description:
      "A person's career: the days and championship games they played in every group, their numbers over them, the groups with how many days in each (most first), and the years they played. The asker's own by default, whole: their groups, the groups they left (up to the day they left, then only the days they played) and those they played in as a guest. Another person's ('playerId'): only what happened in groups both are in now, and nothing at all of someone who shares none (the same answer as for someone who does not exist). 'from' and 'to' (local days: each day's on its own calendar, a pelada's group's and a championship game's championship's, or all in 'zone' when given) and 'groupId' cut the days and the numbers; the groups and years are always the whole career's. Days are served as `careerOutside` serves them: the score, the team labels and their own lines, never anyone else's.",
    input: z.object({
      /** A person or a Player; absent: the asker. */
      playerId: z.string().min(1).max(100).optional(),
      groupId: GroupId.optional(),
      from: LocalDate.optional(),
      to: LocalDate.optional(),
      /**
       * One calendar for every day ('from', 'to' and the years). Absent: each
       * day on its own (C25.14 decision 10), a pelada's group's and a
       * championship game's championship's. An app before it sent the
       * device's zone.
       */
      zone: z.string().min(3).max(60).optional(),
    }),
    output: z.object({
      groups: z.array(
        z.object({
          groupId: GroupId,
          name: z.string(),
          icon: GroupIcon.optional(),
          colour: GroupColour.optional(),
          /** The group's clock (`groupTimeZone`): its days are shown on it. Absent from an API before it. */
          timeZone: GroupTimeZone.optional(),
          /** Days played there, in the whole career. */
          days: z.number().int(),
          /** Not in it now: no page of it opens. */
          outside: z.boolean(),
          joinedAt: Instant.optional(),
          leftAt: Instant.optional(),
        }),
      ),
      /** Newest first, each day's year on its calendar (see 'zone'). */
      years: z.array(z.number().int()),
      everPlayed: z.boolean(),
      /** Their numbers over the days cut; absent: none played there. */
      numbers: careerNumbers.optional(),
      peladas: z.array(careerPelada),
      championships: z.array(careerChampionship),
    }),
  }),

  seriesCompetitions: pageQuery({
    forPages: true,
    description:
      "The league itself and its championships, every season and division: what a league's page opens one by one. A league of a group only to the group's members (refused as not found otherwise); a league of no group to anyone signed in, as its championships are.",
    input: z.object({ seriesId: SeriesId }),
    output: z.object({ series: Series, competitions: z.array(Competition) }),
  }),

  seriesTable: pageQuery({
    forPages: true,
    /* The league and its championships are the core's; their games and rulings, each championship's. */
    reads: (input) => [subjectKey('core', input.groupId), cupsHead(input.groupId)],
    revision: 1,
    description:
      "A league's seasons, newest first: per season each division's championship (top division first), its status, its champion and, once finished and settled, its final order of teams; and, when every division of the latest season is settled, the next season as the league's movement proposes it (who stays, who comes up and who goes down). Team names are the championships' own. Only to members of the league's group; a league of no group is not found.",
    input: z.object({ seriesId: SeriesId, groupId: GroupId }),
    output: z.object({
      seriesId: SeriesId,
      groupId: GroupId,
      /** Teams that go up and down between two neighbouring divisions. */
      movement: z.number().int(),
      seasons: z.array(
        z.object({
          season: z.number().int(),
          divisions: z.array(
            z.object({
              competitionId: CompetitionId,
              division: z.number().int(),
              status: z.enum(['running', 'finished']),
              champion: TeamId.optional(),
              /** Finished and settled: every team in order. */
              ranking: z.array(TeamId).optional(),
            }),
          ),
        }),
      ),
      /** The next season, once every division of the latest one is settled. */
      next: z
        .object({
          season: z.number().int(),
          divisions: z.array(
            z.object({
              division: z.number().int(),
              teamIds: z.array(TeamId),
              promoted: z.array(TeamId),
              relegated: z.array(TeamId),
              from: CompetitionId,
            }),
          ),
        })
        .optional(),
    }),
  }),

  addressFree: pageQuery({
    forPages: true,
    description:
      "Whether an address may be a championship's or a pelada's own (`/c/{address}`, `/p/{address}`): free, or why not (its shape, a reserved word, the shape of an id, or taken by another championship or pelada, now or before). 'owner' is the championship or pelada choosing it: its own addresses, now and former, are free to it. Never remembered: ask again before saving.",
    input: z.object({
      address: z.string().max(200),
      /** The championship or pelada that would take it. */
      owner: z.string().min(1).max(100),
    }),
    output: z.object({
      free: z.boolean(),
      problem: z.enum(['shape', 'reserved', 'idShaped', 'taken']).optional(),
    }),
  }),
} as const

/*
 * Page copies (C30.7): a query agents are offered that the web app's pages ask
 * too has a copy the pages ask instead, so a change made for a page never
 * changes an agent's tool (agent queries only add: docs/backend.md, "Version
 * skew"). A copy starts as its source's spec, marked for pages; the server
 * answers it as its source (`sourceQuery`), so every rule keyed by a query's
 * name (read rules, the code-lookup limit) holds for the copy too.
 */
const pageCopyOf = {
  findPeopleOnPage: 'findPeople',
  networkCardsOnPage: 'networkCards',
  callSessionsOnPage: 'callSessions',
  callCompetitionsOnPage: 'callCompetitions',
  comingGamesOnPage: 'comingGames',
  groupMoneyOnPage: 'groupMoney',
  contactsOnPage: 'contacts',
  venueDirectoryOnPage: 'venueDirectory',
  receiptsOnPage: 'receipts',
  venuePageOnPage: 'venuePage',
  venueAgendaOnPage: 'venueAgenda',
  linkOfferOnPage: 'linkOffer',
  joinPreviewOnPage: 'joinPreview',
  championshipOnPage: 'championship',
} as const satisfies Record<string, keyof typeof ownQueries>

export const queries = {
  ...ownQueries,
  findPeopleOnPage: onPage(ownQueries.findPeople),
  networkCardsOnPage: onPage(ownQueries.networkCards),
  callSessionsOnPage: onPage(ownQueries.callSessions),
  callCompetitionsOnPage: onPage(ownQueries.callCompetitions),
  comingGamesOnPage: onPage(ownQueries.comingGames),
  groupMoneyOnPage: onPage(ownQueries.groupMoney),
  contactsOnPage: onPage(ownQueries.contacts),
  venueDirectoryOnPage: onPage(ownQueries.venueDirectory),
  receiptsOnPage: onPage(ownQueries.receipts),
  venuePageOnPage: onPage(ownQueries.venuePage),
  venueAgendaOnPage: onPage(ownQueries.venueAgenda),
  linkOfferOnPage: onPage(ownQueries.linkOffer),
  joinPreviewOnPage: onPage(ownQueries.joinPreview),
  championshipOnPage: onPage(ownQueries.championship),
} as const

export type QueryName = keyof typeof queries
/** The queries answered by their own code: every name but the page copies. */
export type OwnQueryName = keyof typeof ownQueries
export const queryNames = Object.keys(queries) as QueryName[]
export type QueryInput<Name extends QueryName> = z.input<(typeof queries)[Name]['input']>
export type QueryData<Name extends QueryName> = z.output<(typeof queries)[Name]['input']>
export type QueryResult<Name extends QueryName> = z.output<(typeof queries)[Name]['output']>

/**
 * A query's answer schema, typed for that query. Indexing `queries` by a
 * generic name widens to every query's schema, which TypeScript cannot
 * narrow back: this is the one place that says they agree.
 */
export function queryOutput<Name extends QueryName>(name: Name): z.ZodType<QueryResult<Name>> {
  const output: z.ZodType = queries[name].output
  return output as z.ZodType<QueryResult<Name>>
}

/** The queries a caller with no session may ask. */
export const publicQueryNames = queryNames.filter((name) => 'public' in queries[name])

/** The queries an agent is offered as tools: all but those the web app's pages ask. */
export function isAgentQuery(name: QueryName): boolean {
  return !('forPages' in queries[name])
}

/** The queries the web app's pages may ask: the only ones its query calls take. */
export type PageQueryName = {
  [Name in QueryName]: (typeof queries)[Name] extends { forPages: true } ? Name : never
}[QueryName]

/** The query a name is answered as: a page copy's source, else the name itself. */
export function sourceQuery(name: string): string {
  return isPageCopy(name) ? pageCopyOf[name] : name
}

function isPageCopy(name: string): name is keyof typeof pageCopyOf {
  return Object.hasOwn(pageCopyOf, name)
}
