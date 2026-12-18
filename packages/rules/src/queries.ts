import { heldCalls } from './call-applications'
import {
  aboutNamesOf,
  caixaSeen,
  receiptsSeen,
  aboutKey,
  type AboutNames,
  type Review,
  type ReviewAbout,
  chargedPeriods,
  calendarDay,
  ledgerEntriesIn,
  ledgerSeenBy,
  debtsAsRead,
  monthlyStates,
  monthSpending,
  moneyPlaces,
  viewTotals,
  claimsToConfirm,
  mayDecideClaim,
  openClaims,
  pairwiseDebts,
  positions,
  type LedgerAccess,
  type LedgerEntry,
  type LedgerView,
  type Membership,
  groupBondsOf,
  groupFactsOf,
  HistoryCursor,
  groupFormOf,
  careerOutsideInput,
  occasionKey,
  type PlayerStats,
  finalRanking,
  leagueSeasons,
  nextSeason,
  normalSlug,
  slugProblem,
  slugsInUseOf,
  groupStatsAnswer,
  groupStatsView,
  playersAnswer,
  groupTrustOf,
  accountFactsOf,
  trustDaysOf,
  playerReviewsOf,
  presentBySession,
  reviewOptionsOf,
  agreedPrice,
  balances,
  contactLookups,
  contactRelation,
  billingOf,
  can,
  championshipOf,
  competitionPlaces,
  competitionTeamOrdinal,
  currentTallies,
  displayName,
  groupTimeZone,
  defaultTimeZone,
  competitionTimeZone,
  inviteState,
  AvailabilityId,
  Instant,
  OpenCallId,
  invitesAsker,
  offeredInFeed,
  passesFeedFilter,
  spotsLeft,
  effectiveEntries,
  findPeople,
  startFromCandidates,
  groupStats,
  availabilityOpen,
  fitsRole,
  isMinorOn,
  isPublicResource,
  isPublished,
  keeperViewOf,
  networkCardOf,
  ledgerAccess,
  managesVenue,
  mayEditVenue,
  paidCharges,
  placeList,
  sessionPlaces,
  placeOf,
  playerHistory,
  playsAt,
  pollWinner,
  protagonistOf,
  publicRows,
  competitionAt,
  type PublicResource,
  queries,
  fillOf,
  rosterOf,
  rotationRulesOf,
  rowAt,
  scoreOf,
  sessionTeamOrdinal,
  shownPhoto,
  sideLabel,
  sideStart,
  slotsOf,
  squadOf,
  standingOpening,
  payeesOf,
  summarize,
  teamRoster,
  timelineOf,
  topScorers,
  visibleContact,
  readerFrom,
  readsCall,
  readsNetworkCard,
  type ApiError,
  type ApiErrorCode,
  type Competition,
  type DiscoverFeedItem,
  type GoalLimit,
  type Group,
  type GroupId,
  type Match,
  type MatchBrief,
  type MatchEvent,
  type MatchId,
  type OpenCall,
  type PlayerCall,
  type PlayerMatch,
  type ServedMatch,
  type Player,
  PlayerId,
  type QueryData,
  type OwnQueryName,
  type QueryName,
  type QueryResult,
  type Reader,
  type ResourceName,
  type Row,
  type Ruling,
  type Session,
  type SessionBrief,
  type Standing,
  type TeamId,
  type Venue,
  type VenueId,
  type Centavos,
  centavos,
  CompetitionId,
  SessionId,
  type LinkOfferSummary,
  venueCursorOf,
  venueDirectoryPage,
  sourceQuery,
  foldCallRows,
  foldPollRows,
  PersonId,
} from '@repo/domain'
import { type Db } from './db'
import { dayBothWereThere } from './repoint'
import { visibleRows } from './deletions'
import {
  actorFrom,
  asksActor,
  departuresOf,
  isActor,
  namedOutside,
  membershipsOf,
  playerIn,
  playersOf,
  readerOf,
  standingIn,
  visibleMembershipsOf,
  type Actor,
} from './standing'
import { networkSubjectOf, shownView } from './person-player'
import { venueUsed, venueUsedBesidesBookings } from './venue-use'

/*
 * The named queries of the contract (`queries.ts` in `@repo/domain`), answered
 * from the rows. One implementation for the real API (run by its store on the
 * rows it read) and for the prototype.
 *
 * Every answer is scoped here, on the server side of the line: who the caller
 * is in a group is the same `standingIn` the command handlers decide by, a
 * group the caller is not in is "not found" (never "forbidden", which would
 * say it exists), and a caller with no session gets only what `publicRows`
 * lets a visitor read. Scores, tables, rosters, balances and statistics come
 * from the projections of `@repo/domain`, never from a second copy here.
 *
 * Nothing here writes: a query never changes a row it was handed.
 */

class Refused extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message)
  }
}

function refuse(code: ApiErrorCode, message: string): never {
  throw new Refused(code, message)
}

type Context = {
  db: Db
  /** Reads a resource without what was deleted, once per query. */
  rows: <Name extends ResourceName>(name: Name) => Row<Name>[]
  /** The open calls without what was deleted, their applications always in their array (C30.12), once per query. */
  calls: () => OpenCall[]
  /** Memberships as member Players have them (`standing.ts`), without the deleted groups', once per query. */
  memberships: () => Membership[]
  /** Who asks (`standing.ts`): a Person once their account is one (P2), else today's player. */
  actor: Actor | undefined
  /** Every Player that is the asker (`playersOf`), worked out once: how rows inside groups name them. */
  mine: () => ReadonlySet<string>
  /** What the asker may read (`read-rules.ts`), worked out once: nobody's reader when signed out. */
  reader: () => Reader
  now: Instant
}

type Resolver<Name extends QueryName> = (ctx: Context, input: QueryData<Name>) => QueryResult<Name>

type Person = { playerId: string; name: string }

function signedIn(ctx: Context): Actor {
  return ctx.actor ?? refuse('unauthenticated', 'This query needs a signed-in player')
}

/** Whether the asker reads a person's network card (`readsNetworkCard`), over any of their Players. */
function cardFactsOf(ctx: Context): {
  readsCard: (subject: { ids: ReadonlySet<string> }) => boolean
} {
  const reader = ctx.reader()
  /* Who answered whose calls, and who posted that they are free: what opens a card beyond a group in common. */
  const appliedTo = new Map<string, Set<string>>()
  for (const call of ctx.calls()) {
    for (const row of call.applications) {
      const groups = appliedTo.get(row.playerId) ?? new Set<string>()
      groups.add(call.groupId)
      appliedTo.set(row.playerId, groups)
    }
  }
  const posted = new Set<string>(ctx.rows('availabilities').map((row) => row.personId))
  const none: ReadonlySet<string> = new Set()
  /* Whoever knows any of their Players, or the Person the network names, reads the card. */
  function readsCard(subject: { ids: ReadonlySet<string> }): boolean {
    const ids = [...subject.ids]
    const facts = {
      appliedTo: new Set(ids.flatMap((id) => [...(appliedTo.get(id) ?? none)])),
      posted: ids.some((id) => posted.has(id)),
    }
    return ids.some((id) => readsNetworkCard(reader, { id }, facts))
  }
  return { readsCard }
}

/** Whether a row inside a group names the asker: by any Player of theirs. */
function names(ctx: Context, playerId: string): boolean {
  return ctx.mine().has(playerId)
}

/**
 * Who the asker is to an open call: the id of theirs the call or its
 * championship already names (an application, a roster), else their Player
 * in the call's group (`playerIn`), else themself.
 */
function askerOf(
  ctx: Context,
  actor: Actor,
  call: OpenCall,
  competition: Pick<Competition, 'teams'> | undefined,
): PlayerId {
  const named =
    call.applications.find((row) => names(ctx, row.playerId))?.playerId ??
    competition?.teams.flatMap((team) => teamRoster(team)).find((id) => names(ctx, id))
  return named ?? playerIn(ctx.db, call.groupId, actor)
}

/**
 * Whether the asker reads an open call asked for by id (`readsCall`): its
 * group's members, whoever it names, and whoever the feed offers it to. Built
 * once per request; the feed's facts are gathered only when a call needs them.
 */
function callReader(ctx: Context, actor: Actor): (call: OpenCall) => boolean {
  const reader = ctx.reader()
  let facts:
    | {
        roles: Map<string, Standing>
        sessions: Map<string, Session>
        competitions: Map<string, Competition>
        playing: Set<string>
        askerRow: ReturnType<typeof selfOf>
      }
    | undefined
  function feedFacts() {
    facts ??= {
      roles: new Map<string, Standing>(
        ctx
          .memberships()
          .filter((row) => names(ctx, row.playerId))
          .map((row) => [row.groupId, row.role]),
      ),
      sessions: new Map(ctx.rows('sessions').map((row) => [row.id, row])),
      competitions: new Map(ctx.rows('competitions').map((row) => [row.id, row])),
      playing: new Set(
        ctx
          .rows('attendances')
          .filter((row) => names(ctx, row.playerId) && row.answer === 'in')
          .map((row) => row.sessionId),
      ),
      askerRow: selfOf(ctx, actor),
    }
    return facts
  }
  function offered(call: OpenCall): boolean {
    const known = feedFacts()
    if (known.askerRow === undefined) return false
    const session = call.kind === 'session' ? known.sessions.get(call.sessionId) : undefined
    const competition =
      call.kind === 'session' ? undefined : known.competitions.get(call.competitionId)
    return offeredInFeed({
      call,
      asker: askerOf(ctx, actor, call, competition),
      askerRow: known.askerRow,
      standing: known.roles.get(call.groupId) ?? 'outsider',
      now: ctx.now,
      session,
      askerIn: session !== undefined && known.playing.has(session.id),
      competition,
    })
  }
  return function reads(call) {
    return readsCall(reader, call, () => offered(call))
  }
}

/** Lower case, without accents: "joao" finds "João". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function playersById(ctx: Context): Map<string, Player> {
  return new Map(ctx.rows('players').map((player) => [player.id, player]))
}

function personOf(players: ReadonlyMap<string, Player>, playerId: string): Person {
  const player = players.get(playerId)
  /* Someone a row names and the rows no longer hold: named plainly, never dropped. */
  return { playerId, name: player ? displayName(player) : 'Unknown player' }
}

/**
 * The group, for someone in it. One answer for "does not exist" and "not
 * yours": a query never confirms a group to someone outside it.
 */
/** `groupMoney`'s `view`: the caixa's cut (`ledgerEntriesIn`), as the asker may see it. */
function moneyInView(
  ledger: readonly LedgerEntry[],
  view: LedgerView,
  zone: string,
  me: PlayerId,
  access: LedgerAccess,
) {
  function dayOf(instant: string): string {
    return calendarDay(Date.parse(instant), zone)
  }
  const inView = ledgerEntriesIn(ledger, view, dayOf)
  const seen = inView.filter(ledgerSeenBy(me, access))
  const everything = access.sees === 'everything'
  const person = view.person
  /* A person's view is their place in the whole caixa, as the caixa shows a person. */
  const whole = person === undefined ? inView : effectiveEntries(ledger)
  const owed = balances(whole)
  function shown(party: string): boolean {
    return everything || party === me
  }
  const debts = debtsAsRead(
    me,
    everything,
    pairwiseDebts(whole).filter(
      (debt) => person === undefined || debt.from === person || debt.to === person,
    ),
  )
  const totals = viewTotals(seen, new Map(), paidCharges(ledger))
  return {
    entries: seen.length,
    spent: totals.spent,
    fees: { count: totals.charges.length, paid: totals.feesPaid, amount: totals.charged },
    shared: { amount: totals.shared, people: totals.sharers },
    positions: [...positions(inView)]
      .filter(([party]) => shown(party))
      .map(([party, amount]) => ({ party, amount }))
      .sort((a, b) => (a.party < b.party ? -1 : a.party > b.party ? 1 : 0)),
    balances: [...owed]
      .filter(([playerId]) => (person === undefined || playerId === person) && shown(playerId))
      .map(([playerId, balance]) => ({ playerId, balance }))
      .sort((a, b) => (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0)),
    pairwiseDebts: debts.map((debt) => ({ from: debt.from, to: debt.to, amount: debt.amount })),
  }
}

function groupFor(ctx: Context, groupId: string): { group: Group; standing: Standing } {
  const actor = signedIn(ctx)
  const group = ctx.rows('groups').find((row) => row.id === groupId)
  const standing = group ? standingIn(ctx.db, group.id, actor) : 'outsider'
  if (!group || standing === 'outsider') {
    return refuse('notFound', 'No such group among the groups you are in')
  }
  return { group, standing }
}

/** Whether a Player is in the group now: the core holds only them. */
function inGroup(ctx: Context, groupId: GroupId, player: Player): boolean {
  return standingIn(ctx.db, groupId, player.id) !== 'outsider'
}

/** The player a review query is about: one in the group, else "not found". */
function reviewedIn(ctx: Context, groupId: GroupId, playerId: string): Player {
  const player = playersById(ctx).get(playerId)
  if (player === undefined || !inGroup(ctx, groupId, player)) {
    return refuse('notFound', 'No such player in this group')
  }
  return player
}

/** What names each day or game these reviews are about, once each. */
function reviewAboutNames(
  ctx: Context,
  groupId: GroupId,
  reviews: readonly Pick<Review, 'about'>[],
): { about: ReviewAbout; names: AboutNames }[] {
  const sessions = ctx.rows('sessions').filter((row) => row.groupId === groupId)
  const sessionIds = new Set<string>(sessions.map((row) => row.id))
  const competitionIds = new Set<string>(
    ctx.rows('competitions').flatMap((row) => (row.groupId === groupId ? [row.id] : [])),
  )
  const matches = ctx
    .rows('matches')
    .filter((row) =>
      row.context.kind === 'session'
        ? sessionIds.has(row.context.sessionId)
        : competitionIds.has(row.context.competitionId),
    )
  const seen = new Set<string>()
  return reviews.flatMap(({ about }) => {
    if (about === undefined || seen.has(aboutKey(about))) return []
    seen.add(aboutKey(about))
    const names = aboutNamesOf(about, { sessions, matches })
    return names === undefined ? [] : [{ about, names }]
  })
}

function myGroupIds(ctx: Context): Set<GroupId> {
  signedIn(ctx)
  const visible = new Set(ctx.rows('groups').map((group) => group.id))
  return new Set(
    ctx
      .memberships()
      .filter((row) => names(ctx, row.playerId) && visible.has(row.groupId))
      .map((row) => row.groupId),
  )
}

function venueName(ctx: Context, venueId: string): string {
  return ctx.rows('venues').find((venue) => venue.id === venueId)?.name ?? 'Unknown venue'
}

/** A venue as a card names it, for a reader who holds no subject naming it. */
function venueBrief(
  ctx: Context,
  venueId: string,
): { venue?: { venueId: VenueId; name: string; neighborhood: string } } {
  const venue = ctx.rows('venues').find((row) => row.id === venueId)
  return venue === undefined
    ? {}
    : { venue: { venueId: venue.id, name: venue.name, neighborhood: venue.neighborhood } }
}

function briefOf(ctx: Context, session: Session): SessionBrief {
  const roster = rosterOf(
    session.capacity,
    ctx.rows('attendances').filter((row) => row.sessionId === session.id),
  )
  const mine =
    ctx.actor === undefined
      ? undefined
      : placeOf(roster, playerIn(ctx.db, session.groupId, ctx.actor))
  return {
    sessionId: session.id,
    ...(session.name === undefined ? {} : { name: session.name }),
    status: session.status,
    startsAt: session.startsAt,
    venue: { venueId: session.venueId, name: venueName(ctx, session.venueId) },
    confirmed: roster.confirmed.length,
    booked: fillOf(roster).booked,
    waitlisted: roster.waitlist.length,
    capacity: session.capacity ?? null,
    myAnswer: mine?.status ?? 'unanswered',
  }
}

/** What a side is called for a model: its name, else its place, in plain words. */
function teamName(label: { name?: string | undefined; ordinal?: number | undefined }): string {
  const shown = sideLabel(label)
  if (shown.kind === 'name') return shown.name
  return shown.kind === 'ordinal' ? `Team ${String(shown.ordinal)}` : 'Team'
}

function eventsOf(ctx: Context, matchIds: ReadonlySet<string>): Map<MatchId, MatchEvent[]> {
  const byMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of ctx.rows('matchEvents')) {
    if (!matchIds.has(event.matchId)) continue
    const list = byMatch.get(event.matchId)
    if (list) list.push(event)
    else byMatch.set(event.matchId, [event])
  }
  return byMatch
}

/** The names of a match's two sides: as it remembers them, else as its championship has them. */
function sidesOf(match: Match, competition: Competition | undefined) {
  function named(side: 'home' | 'away'): { teamId: string; name: string } {
    const teamId = side === 'home' ? match.homeTeamId : match.awayTeamId
    const snapshot = match.context.sides?.[side]
    if (snapshot) return { teamId, name: teamName(snapshot) }
    const team = competition?.teams.find((row) => row.id === teamId)
    return {
      teamId,
      name: teamName({
        name: team?.name,
        ordinal: competition ? competitionTeamOrdinal(competition, teamId) : undefined,
      }),
    }
  }
  return { home: named('home'), away: named('away') }
}

/** The day's goal limit by its rules (its own, else its group's), for the agent. */
function goalLimitOfDay(ctx: Context, session: Session): { goalLimit?: GoalLimit } {
  const group = ctx.rows('groups').find((row) => row.id === session.groupId)
  const limit = rotationRulesOf(session, group).goalLimit
  return limit === undefined ? {} : { goalLimit: limit }
}

function matchBriefOf(
  match: Match,
  events: readonly MatchEvent[],
  competition: Competition | undefined,
): MatchBrief {
  const at = match.startedAt ?? match.scheduledAt
  return {
    matchId: match.id,
    status: match.status,
    ...sidesOf(match, competition),
    /* Never 0-0 for a game not played: an unknown score is `null`. */
    score: match.status === 'live' || match.status === 'finished' ? scoreOf(match, events) : null,
    ...(at === undefined ? {} : { at }),
    ...(match.context.kind === 'session' && match.context.goalLimit !== undefined
      ? { goalLimit: match.context.goalLimit }
      : {}),
  }
}

/** A championship's rows, as its group's people read them or as a visitor does. */
type ChampionshipRows = {
  competition: Competition
  matches: Match[]
  events: MatchEvent[]
  rulings: Ruling[]
  /** The venues it may name. */
  venues: Venue[]
  /** Who may be named: everyone to the group, adults only to a visitor. */
  players: ReadonlyMap<string, Player>
  /** Whether a person the rows name but `players` does not hold is shown at all. */
  nameUnknown: boolean
}

/**
 * The rows of a championship for this caller. Someone of its group reads it
 * whole; anyone else, signed in or not, reads exactly what `publicRows` gives
 * a visitor: holding the id or the address is the permission, as for its page.
 */
function championshipRows(ctx: Context, address: string): ChampionshipRows {
  const found = rowAt(ctx.rows('competitions'), address)?.row
  if (!found) return refuse('notFound', 'No such championship')
  const inGroup =
    ctx.actor !== undefined &&
    found.groupId !== undefined &&
    standingIn(ctx.db, found.groupId, ctx.actor) !== 'outsider'
  if (inGroup) {
    const matches = ctx
      .rows('matches')
      .filter((row) => row.context.kind === 'competition' && row.context.competitionId === found.id)
    const ids = new Set<string>(matches.map((row) => row.id))
    return {
      competition: found,
      matches,
      events: ctx.rows('matchEvents').filter((row) => ids.has(row.matchId)),
      rulings: ctx.rows('rulings').filter((row) => row.competitionId === found.id),
      venues: ctx.rows('venues'),
      players: playersById(ctx),
      nameUnknown: true,
    }
  }
  function visitor<Name extends ResourceName>(name: Name): Row<Name>[] {
    /* The whitelist decides, resource by resource: what it does not list is empty. */
    return isPublicResource(name) ? (publicRows(ctx.rows, address, name) as Row<Name>[]) : []
  }
  const [competition] = visitor('competitions')
  if (!competition) return refuse('notFound', 'No such championship')
  return {
    competition,
    matches: visitor('matches'),
    events: visitor('matchEvents'),
    rulings: visitor('rulings'),
    venues: visitor('venues'),
    players: new Map(visitor('players').map((player) => [player.id, player])),
    nameUnknown: false,
  }
}

function namedIn(source: ChampionshipRows, playerId: string | undefined): Person | undefined {
  if (playerId === undefined) return undefined
  const player = source.players.get(playerId)
  if (player) return { playerId, name: displayName(player) }
  return source.nameUnknown ? { playerId, name: 'Unknown player' } : undefined
}

function byMatchOf(events: readonly MatchEvent[]): Map<MatchId, MatchEvent[]> {
  const byMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of events) {
    const list = byMatch.get(event.matchId)
    if (list) list.push(event)
    else byMatch.set(event.matchId, [event])
  }
  return byMatch
}

/**
 * A feed cursor: the last card's `openedAt` and id, nothing about the asker or
 * the filters. Anything else, a forged one included, is refused as invalid.
 */
function cursorOf(cursor: string): { openedAt: string; id: string } {
  const cut = cursor.indexOf('~')
  const openedAt = Instant.safeParse(cursor.slice(0, cut))
  const id = OpenCallId.safeParse(cursor.slice(cut + 1))
  if (cut <= 0 || !openedAt.success || !id.success) {
    return refuse('invalid', 'cursor: not one this query gave')
  }
  return { openedAt: openedAt.data, id: id.data }
}

/** A page of free players' cursor: the last post's `postedAt` and id. Anything else is refused as invalid. */
function postCursorOf(cursor: string): { postedAt: string; id: string } {
  const cut = cursor.indexOf('~')
  const postedAt = Instant.safeParse(cursor.slice(0, cut))
  const id = AvailabilityId.safeParse(cursor.slice(cut + 1))
  if (cut <= 0 || !postedAt.success || !id.success) {
    return refuse('invalid', 'cursor: not one this query gave')
  }
  return { postedAt: postedAt.data, id: id.data }
}

/**
 * A page of days' cursor: a history page's (`HistoryCursor`, the last day's
 * start and id). Anything else is refused as invalid.
 */
function daysCursorOf(before: string | undefined): { at: string; key: string } | undefined {
  if (before === undefined) return undefined
  let json: unknown
  try {
    json = JSON.parse(before)
  } catch {
    return refuse('invalid', 'before: not one this query gave')
  }
  const parsed = HistoryCursor.safeParse(json)
  if (!parsed.success) return refuse('invalid', 'before: not one this query gave')
  return parsed.data
}

/** The actor's own row: their Person when they have one, else today's Player (C24.14). */
function selfOf(ctx: Context, actor: Actor) {
  return (
    ctx.rows('people').find((row) => row.id === actor) ??
    ctx.rows('players').find((row) => row.id === actor)
  )
}

const resolvers: { [Name in OwnQueryName]: Resolver<Name> } = {
  whoAmI(ctx) {
    const actor = signedIn(ctx)
    const me = selfOf(ctx, actor)
    if (!me) return refuse('unauthenticated', 'Unknown player')
    const memberships = ctx.memberships()
    const groups = new Map(ctx.rows('groups').map((group) => [group.id, group]))
    return {
      playerId: namedOutside(actor),
      name: displayName(me),
      groups: memberships
        .filter((row) => names(ctx, row.playerId))
        .flatMap((row) => {
          const group = groups.get(row.groupId)
          if (!group) return []
          return [
            {
              groupId: group.id,
              name: group.name,
              role: row.role,
              membershipId: row.id,
              memberPlayerId: row.playerId,
              players: memberships.filter((other) => other.groupId === group.id).length,
            },
          ]
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    }
  },

  groupOverview(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    const actor = signedIn(ctx)
    const members = ctx.memberships().filter((row) => row.groupId === group.id)
    const sessions = ctx.rows('sessions').filter((row) => row.groupId === group.id)
    const ahead = sessions
      .filter((row) => row.status === 'scheduled' && row.startsAt >= ctx.now)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .at(0)
    const last = sessions
      .filter((row) => row.status === 'finished')
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
      .at(0)
    const live = sessions.find((row) => row.status === 'live')
    const access = ledgerAccess(standing, group.ledger)
    const entries = ctx.rows('ledger').filter((row) => row.groupId === group.id)
    const summary = summarize(entries)
    return {
      groupId: group.id,
      name: group.name,
      myRole: standing === 'outsider' ? 'guest' : standing,
      fees: { monthly: group.monthlyFee, dropIn: group.dropInFee },
      players: {
        total: members.length,
        admins: members.filter((row) => row.role === 'admin').length,
        members: members.filter((row) => row.role === 'member').length,
        guests: members.filter((row) => row.role === 'guest').length,
      },
      liveSession: live ? briefOf(ctx, live) : null,
      nextSession: ahead ? briefOf(ctx, ahead) : null,
      lastSession: last ? briefOf(ctx, last) : null,
      championships: ctx
        .rows('competitions')
        .filter((row) => row.groupId === group.id)
        .map((row) => ({ competitionId: row.id, name: row.name, status: row.status })),
      money: {
        sees: access.sees,
        myBalance: balances(entries).get(playerIn(ctx.db, group.id, actor)) ?? 0,
        ...(access.sees === 'everything'
          ? { outstanding: summary.outstanding, debtors: summary.debtors }
          : {}),
        ...(access.sees === 'everything' || access.sees === 'spending'
          ? { potCash: summary.cash }
          : {}),
      },
    }
  },

  groupPlayers(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    const players = playersById(ctx)
    const wanted = input.search === undefined ? undefined : plain(input.search)
    const seesBilling = can(standing, 'roster.edit')
    const all = ctx
      .memberships()
      .filter((row) => row.groupId === group.id)
      .flatMap((row) => {
        const player = players.get(row.playerId)
        if (!player) return []
        const name = displayName(player)
        const full = plain(`${name} ${player.firstName} ${player.lastName ?? ''}`)
        if (wanted !== undefined && !full.includes(wanted)) return []
        return [
          {
            playerId: player.id,
            name,
            membershipId: row.id,
            role: row.role,
            ...(player.position === undefined ? {} : { position: player.position }),
            hasAccount: player.personId !== undefined,
            ...(seesBilling ? { billing: billingOf(row) } : {}),
          },
        ]
      })
      .sort((a, b) => a.name.localeCompare(b.name))
    return { total: all.length, players: all.slice(0, input.limit) }
  },

  groupSessions(ctx, input) {
    const { group } = groupFor(ctx, input.groupId)
    const upcoming = input.when === 'upcoming'
    const sessions = ctx
      .rows('sessions')
      .filter(
        (row) =>
          row.groupId === group.id &&
          (row.status === 'scheduled' || row.status === 'live') === upcoming,
      )
      .sort((a, b) =>
        upcoming ? a.startsAt.localeCompare(b.startsAt) : b.startsAt.localeCompare(a.startsAt),
      )
    return {
      total: sessions.length,
      sessions: sessions.slice(0, input.limit).map((row) => briefOf(ctx, row)),
    }
  },

  sessionDay(ctx, input) {
    const session = ctx.rows('sessions').find((row) => row.id === input.sessionId)
    /* The same answer for a pelada that does not exist and one of a group not the caller's. */
    if (!session) return refuse('notFound', 'No such session among your groups')
    try {
      groupFor(ctx, session.groupId)
    } catch (error) {
      if (error instanceof Refused && error.code === 'notFound') {
        return refuse('notFound', 'No such session among your groups')
      }
      throw error
    }
    const players = playersById(ctx)
    const attendances = ctx.rows('attendances').filter((row) => row.sessionId === session.id)
    const roster = rosterOf(session.capacity, attendances)
    const answered = new Set<string>(attendances.map((row) => row.playerId))
    const members = ctx.memberships().filter((row) => row.groupId === session.groupId)
    const teams = ctx
      .rows('teams')
      .filter((row) => row.sessionId === session.id)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    const matches = ctx
      .rows('matches')
      .filter((row) => row.context.kind === 'session' && row.context.sessionId === session.id)
      .sort(
        (a, b) =>
          (a.startedAt ?? a.scheduledAt ?? '').localeCompare(b.startedAt ?? b.scheduledAt ?? '') ||
          a.id.localeCompare(b.id),
      )
    const events = eventsOf(ctx, new Set<string>(matches.map((row) => row.id)))
    return {
      session: {
        ...briefOf(ctx, session),
        groupId: session.groupId,
        playersPerTeam: session.playersPerTeam,
        matchMinutes: session.matchMinutes,
        ...goalLimitOfDay(ctx, session),
        courtCost: session.courtCost,
      },
      confirmed: roster.confirmed.map((row) => ({
        ...personOf(players, row.playerId),
        attendanceId: row.id,
        present: row.present,
      })),
      waitlist: roster.waitlist.map((row) => ({
        ...personOf(players, row.playerId),
        attendanceId: row.id,
      })),
      out: roster.out.map((row) => ({ ...personOf(players, row.playerId), attendanceId: row.id })),
      unanswered: members.filter((row) => !answered.has(row.playerId)).length,
      teams: teams.map((team) => ({
        teamId: team.id,
        name: teamName({ name: team.name, ordinal: sessionTeamOrdinal(teams, team.id) }),
        players: squadOf(team.lineup).map((playerId) => personOf(players, playerId)),
      })),
      matches: matches.map((row) => matchBriefOf(row, events.get(row.id) ?? [], undefined)),
      tallied: currentTallies(ctx.rows('tallies')).has(session.id),
    }
  },

  match(ctx, input) {
    const match: Match =
      ctx.rows('matches').find((row) => row.id === input.matchId) ??
      refuse('notFound', 'No such match')
    let competition: Competition | undefined
    let events: MatchEvent[]
    let name: (playerId: string | undefined) => Person | undefined
    if (match.context.kind === 'session') {
      const { sessionId } = match.context
      const session = ctx.rows('sessions').find((row) => row.id === sessionId)
      const standing =
        session && ctx.actor !== undefined
          ? standingIn(ctx.db, session.groupId, ctx.actor)
          : 'outsider'
      /* A pelada's match is its group's: to anyone else it does not exist. */
      if (standing === 'outsider') return refuse('notFound', 'No such match')
      const players = playersById(ctx)
      events = ctx.rows('matchEvents').filter((row) => row.matchId === match.id)
      name = (playerId) => (playerId === undefined ? undefined : personOf(players, playerId))
    } else {
      const source = championshipRows(ctx, match.context.competitionId)
      /* A visitor reads the game as the whitelist gives it, or not at all. */
      if (!source.matches.some((row) => row.id === match.id)) {
        return refuse('notFound', 'No such match')
      }
      competition = source.competition
      events = source.events.filter((row) => row.matchId === match.id)
      name = (playerId) => namedIn(source, playerId)
    }
    const names = sidesOf(match, competition)
    function squad(side: 'home' | 'away'): Person[] {
      const start = sideStart(match, events, side)
      const team = competition?.teams.find((row) => row.id === names[side].teamId)
      const ids = start ? squadOf(start.lineup) : team ? teamRoster(team) : []
      return ids.flatMap((playerId) => name(playerId) ?? [])
    }
    const played = match.status === 'live' || match.status === 'finished'
    return {
      matchId: match.id,
      status: match.status,
      ...(match.context.kind === 'session'
        ? { sessionId: match.context.sessionId }
        : { competitionId: match.context.competitionId }),
      home: { ...names.home, players: squad('home') },
      away: { ...names.away, players: squad('away') },
      score: played ? scoreOf(match, events) : null,
      ...(match.startedAt === undefined ? {} : { startedAt: match.startedAt }),
      ...(match.endedAt === undefined ? {} : { endedAt: match.endedAt }),
      events: timelineOf(events).map((event) => {
        const player = name(protagonistOf(event))
        const assist = event.type === 'goal' ? name(event.assistId) : undefined
        return {
          eventId: event.id,
          type: event.type,
          ...(event.teamId === undefined ? {} : { teamId: event.teamId }),
          ...(event.minute === undefined ? {} : { minute: event.minute }),
          ...(player === undefined ? {} : { player }),
          ...(assist === undefined ? {} : { assist }),
          ...(event.type === 'card' ? { detail: event.card } : {}),
        }
      }),
      nextSeq: events.reduce((highest, event) => Math.max(highest, event.seq + 1), 0),
    }
  },

  /*
   * Exactly what a visitor reads on the page (`publicRows`, rule 3), the same
   * for every reader: a member's fuller rows stay with their own reads.
   */
  championshipPage(ctx, input) {
    const competition = competitionAt(ctx.rows, input.address)
    if (!competition) return refuse('notFound', 'No such championship')
    function rows<Name extends PublicResource>(name: Name): Row<Name>[] {
      return publicRows(ctx.rows, input.address, name) as Row<Name>[]
    }
    return {
      competitionId: competition.id,
      rows: {
        competitions: rows('competitions'),
        series: rows('series'),
        matches: rows('matches'),
        matchEvents: rows('matchEvents'),
        rulings: rows('rulings'),
        venues: rows('venues'),
        players: rows('players'),
      },
    }
  },

  championship(ctx, input) {
    const source = championshipRows(ctx, input.competition)
    const { competition } = source
    const events = byMatchOf(source.events)
    const view = championshipOf(competition, source.matches, events, source.rulings)
    function team(teamId: TeamId): { teamId: string; name: string } {
      const row = competition.teams.find((candidate) => candidate.id === teamId)
      return {
        teamId,
        name: teamName({ name: row?.name, ordinal: competitionTeamOrdinal(competition, teamId) }),
      }
    }
    const games = source.matches
      .filter(
        (row) =>
          row.status !== 'discarded' &&
          !(row.context.kind === 'competition' && row.context.shelved === true),
      )
      .sort(
        (a, b) =>
          (a.startedAt ?? a.scheduledAt ?? '￿').localeCompare(
            b.startedAt ?? b.scheduledAt ?? '￿',
          ) || a.id.localeCompare(b.id),
      )
    return {
      competitionId: competition.id,
      name: competition.name,
      status: competition.status,
      startsAt: competition.startsAt,
      endsAt: competition.endsAt,
      timeZone: competitionTimeZone(competition),
      address: competition.slug ?? null,
      formerAddress: rowAt(ctx.rows('competitions'), input.competition)?.by === 'former',
      venueName:
        competition.venueId === undefined
          ? null
          : (source.venues.find((row) => row.id === competition.venueId)?.name ?? null),
      teams: competition.teams.map((row) => team(row.id)),
      stages: view.stages.map((state) => ({
        stageId: state.stage.id,
        name: state.stage.name,
        kind: state.stage.kind,
        complete: state.complete,
        tables: state.tables.map((table) =>
          table.rows.map((row) => ({
            rank: row.rank,
            team: team(row.teamId),
            played: row.played,
            won: row.won,
            drawn: row.drawn,
            lost: row.lost,
            goalsFor: row.goalsFor,
            goalsAgainst: row.goalsAgainst,
            points: row.points,
          })),
        ),
      })),
      games: games.map((row) => ({
        ...matchBriefOf(row, events.get(row.id) ?? [], competition),
        stageId: row.context.kind === 'competition' ? row.context.stageId : '',
        round: row.context.kind === 'competition' ? row.context.round : 1,
      })),
      scorers: topScorers(
        games.filter((row) => row.status === 'finished').flatMap((row) => events.get(row.id) ?? []),
      )
        .flatMap((row) => {
          const named = namedIn(source, row.playerId)
          return named ? [{ ...named, goals: row.goals, assists: row.assists }] : []
        })
        .slice(0, 20),
      champion: view.champion === undefined ? null : team(view.champion),
    }
  },

  playerProfile(ctx, input) {
    const actor = signedIn(ctx)
    const playerId = input.playerId ?? namedOutside(actor)
    const mine = myGroupIds(ctx)
    const asked = ctx.rows('players').find((row) => row.id === playerId)
    /*
     * The person behind the profile (P2's shape): the asker's own Person, or
     * the one the Player asked for is linked to. Their profile spans every
     * Player of theirs, as a player of today's shape spans their memberships.
     */
    const personId = input.playerId === undefined ? actor : asked?.personId
    const person = ctx.rows('people').find((row) => row.id === personId)
    const theirs = new Set<string>([playerId])
    if (person !== undefined) {
      for (const row of ctx.rows('players')) if (row.personId === person.id) theirs.add(row.id)
    }
    const shared = ctx
      .memberships()
      .filter((row) => theirs.has(row.playerId) && mine.has(row.groupId))
    const player = person ?? asked
    /* Someone the caller shares no group with is nobody to them: one answer for both. */
    if (!player || (!isActor(ctx.db, actor, playerId) && shared.length === 0)) {
      return refuse('notFound', 'No such player among the people of your groups')
    }
    const groups = new Map(ctx.rows('groups').map((group) => [group.id, group]))
    const sessions = ctx.rows('sessions')
    const competitions = ctx.rows('competitions')
    const matches = ctx.rows('matches')
    const tallies = currentTallies(ctx.rows('tallies'))
    return {
      playerId,
      name: displayName(player),
      ...(player.position === undefined ? {} : { position: player.position }),
      ...(player.foot === undefined ? {} : { foot: player.foot }),
      /* A Person is an account holder's, always. */
      hasAccount: person !== undefined || asked?.personId !== undefined,
      groups: shared.flatMap((membership) => {
        const group = groups.get(membership.groupId)
        if (!group) return []
        /* One group's logs at a time: the projection never sees another group's rows. */
        const ownSessions = sessions.filter(
          (row) => row.groupId === group.id && row.status === 'finished',
        )
        const ownCompetitions = competitions.filter((row) => row.groupId === group.id)
        const sessionIds = new Set<string>(ownSessions.map((row) => row.id))
        const competitionIds = new Set<string>(ownCompetitions.map((row) => row.id))
        const ownMatches = matches.filter((row) =>
          row.context.kind === 'session'
            ? sessionIds.has(row.context.sessionId)
            : competitionIds.has(row.context.competitionId),
        )
        const stats = groupStats({
          sessions: ownSessions,
          competitions: ownCompetitions,
          matches: ownMatches,
          eventsByMatch: eventsOf(ctx, new Set<string>(ownMatches.map((row) => row.id))),
          tallies,
          attendances: ctx.rows('attendances').filter((row) => sessionIds.has(row.sessionId)),
          polls: ctx.rows('polls').filter((row) => sessionIds.has(row.sessionId)),
          detail: 'players',
        }).players.get(membership.playerId)
        return [
          {
            groupId: group.id,
            name: group.name,
            role: membership.role,
            membershipId: membership.id,
            stats: {
              games: stats?.games ?? 0,
              won: stats?.won ?? 0,
              drawn: stats?.drawn ?? 0,
              lost: stats?.lost ?? 0,
              goals: stats?.goals ?? 0,
              assists: stats?.assists ?? 0,
              days: stats?.days ?? 0,
            },
          },
        ]
      }),
    }
  },

  groupStats(ctx, input) {
    const { group } = groupFor(ctx, input.groupId)
    const { detail, from, to, zone, weekdays, sessionIds, competitionIds } = input
    const period = {
      from,
      to,
      zone: zone ?? groupTimeZone(group),
      weekdays,
      sessionIds,
      competitionIds,
    }
    const view = groupStatsView(
      group.id,
      {
        sessions: ctx.rows('sessions'),
        competitions: ctx.rows('competitions'),
        matches: ctx.rows('matches'),
        matchEvents: ctx.rows('matchEvents'),
        tallies: ctx.rows('tallies'),
        attendances: ctx.rows('attendances'),
        polls: ctx.rows('polls'),
      },
      period,
      detail,
      input.playerId,
    )
    return {
      groupId: group.id,
      stats: groupStatsAnswer(view.stats),
      ...(view.history === undefined
        ? {}
        : { history: view.history.map((day) => ({ ...day, matches: [...day.matches] })) }),
      ...(view.allTime === undefined ? {} : { allTime: playersAnswer(view.allTime) }),
      years: [...view.years],
      everPlayed: view.everPlayed,
      hasCompetitions: view.hasCompetitions,
      options: {
        sessions: [...view.options.sessions],
        competitions: [...view.options.competitions],
        weekdays: [...view.options.weekdays],
      },
    }
  },
  groupForm(ctx, input) {
    const { group } = groupFor(ctx, input.groupId)
    const form = groupFormOf(group.id, {
      sessions: ctx.rows('sessions'),
      matches: ctx.rows('matches'),
      matchEvents: ctx.rows('matchEvents'),
      tallies: ctx.rows('tallies'),
      attendances: ctx.rows('attendances'),
      members: ctx.memberships().filter((row) => row.groupId === group.id),
      players: ctx.rows('players'),
      reviews: ctx.rows('reviews'),
      attributeChanges: ctx.rows('attributeChanges'),
    })
    return {
      groupId: group.id,
      players: form.map((entry) => ({
        playerId: entry.playerId,
        ...(entry.record === undefined
          ? {}
          : { record: { ...entry.record, sessionIds: [...entry.record.sessionIds].sort() } }),
        ...(entry.peer === null ? {} : { peer: entry.peer }),
        ...(entry.reliability === null ? {} : { reliability: entry.reliability }),
        ...(entry.present.length === 0 ? {} : { present: entry.present }),
        ...(entry.overallChange === null ? {} : { overallChange: entry.overallChange }),
        ...(entry.attributeDiff === null
          ? {}
          : {
              attributeDiff: [...entry.attributeDiff]
                .map(([key, diff]) => ({ key, ...diff }))
                .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
            }),
      })),
    }
  },

  groupFacts(ctx, input) {
    const { group } = groupFor(ctx, input.groupId)
    const before = daysCursorOf(input.before)
    const facts = groupFactsOf(
      group.id,
      { limit: input.limit, before },
      {
        sessions: ctx.rows('sessions'),
        attendances: ctx.rows('attendances'),
        matches: ctx.rows('matches'),
        matchEvents: ctx.rows('matchEvents'),
        tallies: ctx.rows('tallies'),
        polls: ctx.rows('polls'),
        competitions: ctx.rows('competitions'),
        rulings: ctx.rows('rulings'),
      },
    )
    const last = facts.days.at(-1)
    /* Where they were played; a later page holds no championships, so names only its days' venues. */
    const named = new Set<string>()
    for (const { session } of facts.days) {
      for (const use of placeList(sessionPlaces(session))) named.add(use.venueId)
    }
    for (const championship of facts.championships) {
      const competition = ctx
        .rows('competitions')
        .find((row) => row.id === championship.competitionId)
      if (competition === undefined) continue
      for (const use of placeList(competitionPlaces(competition))) named.add(use.venueId)
    }
    return {
      groupId: group.id,
      venues: ctx.rows('venues').filter((venue) => named.has(venue.id)),
      next:
        facts.more && last !== undefined
          ? JSON.stringify({ at: last.session.startsAt, key: last.session.id })
          : null,
      days: facts.days.map(({ mvp, ...day }) => (mvp === undefined ? day : { ...day, mvp })),
      championships: facts.championships.map(({ span, last, goals, champion, ...rest }) => ({
        ...rest,
        ...(span === undefined ? {} : { span }),
        ...(last === undefined ? {} : { last }),
        ...(goals === undefined ? {} : { goals }),
        ...(champion === undefined ? {} : { champion }),
      })),
    }
  },

  groupBonds(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    const { pairs, sessionIds } = groupBondsOf(group.id, {
      sessions: ctx.rows('sessions'),
      matches: ctx.rows('matches'),
      matchEvents: ctx.rows('matchEvents'),
      attendances: ctx.rows('attendances'),
      memberships: ctx.memberships(),
      vouches: ctx.rows('vouches'),
      /* Organizers' word about a pair goes to whom may see ties, nobody else (architecture.md). */
      ties: can(standing, 'ties.view') ? ctx.rows('ties') : [],
    })
    return {
      groupId: group.id,
      pairs: pairs.map(({ tie, ...pair }) => (tie === undefined ? pair : { ...pair, tie })),
      sessionIds,
    }
  },

  comingGames(ctx) {
    const groups = myGroupIds(ctx)
    const mine = ctx.mine()
    /* The side each of the asker's Players is on, in each running championship of their groups. */
    const sides = new Map<string, { groupId: GroupId; teamIds: Set<string> }>()
    for (const competition of ctx.rows('competitions')) {
      if (competition.status !== 'running') continue
      if (competition.groupId === undefined || !groups.has(competition.groupId)) continue
      /* A shared goalkeeper plays for every team (architecture.md 18). */
      const everyTeam = (competition.keepers ?? []).some((playerId) => mine.has(playerId))
      const teamIds = new Set(
        competition.teams
          .filter((team) => everyTeam || teamRoster(team).some((playerId) => mine.has(playerId)))
          .map((team) => team.id),
      )
      if (teamIds.size > 0) sides.set(competition.id, { groupId: competition.groupId, teamIds })
    }
    const games = ctx.rows('matches').flatMap((match) => {
      if (match.context.kind !== 'competition') return []
      const side = sides.get(match.context.competitionId)
      if (side === undefined) return []
      if (match.status !== 'scheduled' || match.scheduledAt === undefined) return []
      if (!side.teamIds.has(match.homeTeamId) && !side.teamIds.has(match.awayTeamId)) return []
      return [
        {
          matchId: match.id,
          competitionId: match.context.competitionId,
          groupId: side.groupId,
          scheduledAt: match.scheduledAt,
          homeTeamId: match.homeTeamId,
          awayTeamId: match.awayTeamId,
        },
      ]
    })
    return {
      games: games.sort(
        (a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.matchId.localeCompare(b.matchId),
      ),
    }
  },

  myGroups(ctx) {
    signedIn(ctx)
    const groups = new Map(ctx.rows('groups').map((group) => [group.id, group]))
    const mine = ctx
      .memberships()
      .filter((row) => names(ctx, row.playerId) && groups.has(row.groupId))
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.groupId.localeCompare(b.groupId))
    const seen = new Set<string>()
    return {
      groups: mine.flatMap((membership) => {
        const group = groups.get(membership.groupId)
        if (group === undefined || seen.has(group.id)) return []
        seen.add(group.id)
        const open = ctx
          .rows('sessions')
          .flatMap((session) =>
            session.groupId === group.id &&
            (session.status === 'scheduled' || session.status === 'live')
              ? [{ sessionId: session.id, startsAt: session.startsAt, status: session.status }]
              : [],
          )
          .sort(
            (a, b) =>
              a.startsAt.localeCompare(b.startsAt) || a.sessionId.localeCompare(b.sessionId),
          )
        const ledger = ctx.rows('ledger').filter((entry) => entry.groupId === group.id)
        const access = ledgerAccess(standingIn(ctx.db, group.id, membership.playerId), group.ledger)
        const toConfirm = claimsToConfirm(
          ctx.rows('paymentClaims').filter((claim) => claim.groupId === group.id),
          access,
        )
        return [
          {
            groupId: group.id,
            name: group.name,
            ...(group.shortName === undefined ? {} : { shortName: group.shortName }),
            ...(group.icon === undefined ? {} : { icon: group.icon }),
            ...(group.avatar === undefined ? {} : { avatar: group.avatar }),
            ...(group.colour === undefined ? {} : { colour: group.colour }),
            timeZone: groupTimeZone(group),
            role: membership.role,
            open,
            myBalance: balances(ledger).get(membership.playerId) ?? 0,
            ...(mayDecideClaim(access) ? { toConfirm } : {}),
          },
        ]
      }),
    }
  },

  groupMoney(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    const actor = signedIn(ctx)
    const access = ledgerAccess(standing, group.ledger)
    const entries = ctx.rows('ledger').filter((row) => row.groupId === group.id)
    const players = playersById(ctx)
    const everything = access.sees === 'everything'
    const owed = balances(entries)
    const summary = summarize(entries)
    const paid = paidCharges(entries)
    const unpaid = effectiveEntries(entries).flatMap((entry) =>
      entry.kind === 'charge' &&
      !paid.has(entry.id) &&
      (everything || entry.playerId === playerIn(ctx.db, group.id, actor))
        ? [
            {
              ...personOf(players, entry.playerId),
              entryId: entry.id,
              amount: entry.amount,
              reason: entry.reason,
              ...(entry.period === undefined ? {} : { period: entry.period }),
              ...(entry.sessionId === undefined ? {} : { sessionId: entry.sessionId }),
              ...(entry.competitionId === undefined ? {} : { competitionId: entry.competitionId }),
            },
          ]
        : [],
    )
    const me = playerIn(ctx.db, group.id, actor)
    const seen = ledgerSeenBy(me, access)
    /* The asker's zone, else the group's own (C25.14). */
    const zone = input.zone ?? groupTimeZone(group)
    function dayOf(instant: string): string {
      return calendarDay(Date.parse(instant), zone)
    }
    return {
      groupId: group.id,
      sees: access.sees,
      ...(input.month === undefined || !access.manage
        ? {}
        : {
            monthlyDue:
              group.monthlyFee > 0 &&
              ctx
                .memberships()
                .some((row) => row.groupId === group.id && billingOf(row) === 'monthly') &&
              !chargedPeriods(entries).has(input.month),
          }),
      ...(input.month === undefined || !access.manage || group.monthlyFee <= 0
        ? {}
        : { monthly: monthlyStates(entries, input.month) }),
      ...(input.month === undefined
        ? {}
        : { monthSpent: monthSpending(entries, seen, input.month, dayOf) }),
      places: moneyPlaces(entries, seen, everything),
      ...(input.view === undefined
        ? {}
        : {
            inView: moneyInView(entries, input.view, zone, me, access),
          }),
      myBalance: owed.get(me) ?? 0,
      ...(everything || access.sees === 'spending'
        ? {
            pot: {
              cash: summary.cash,
              received: summary.received,
              spent: summary.spent,
              ...(standingOpening(entries) === undefined ? {} : { opening: summary.opening }),
            },
          }
        : {}),
      ...(access.manage || access.recordOwn ? { payees: payeesOf(entries.filter(seen)) } : {}),
      ...(everything
        ? {
            outstanding: summary.outstanding,
            debtors: summary.debtors,
            balances: [...owed]
              .map(([playerId, balance]) => ({ ...personOf(players, playerId), balance }))
              .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name)),
          }
        : {}),
      claims: openClaims(
        ctx.rows('paymentClaims').filter((claim) => claim.groupId === group.id),
        access,
        me,
      ),
      unpaidCharges: unpaid,
    }
  },

  playerReviews(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    const player = reviewedIn(ctx, group.id, input.playerId)
    const reviews = ctx
      .rows('reviews')
      .filter((row) => row.groupId === group.id && row.playerId === player.id)
    const view = playerReviewsOf({
      reviews,
      viewer: { standing, isSelf: (id) => names(ctx, id) },
      player,
      at: ctx.now,
    })
    return {
      groupId: group.id,
      playerId: player.id,
      access: view.access,
      ...(view.reviewers === null ? {} : { reviewers: view.reviewers }),
      ...(view.overall === null ? {} : { overall: view.overall }),
      ...(view.voices === null
        ? {}
        : {
            voices: {
              ...(view.voices.organizer === null ? {} : { organizer: view.voices.organizer }),
              ...(view.voices.player === null ? {} : { player: view.voices.player }),
            },
          }),
      ...(view.lastAt === null ? {} : { lastAt: view.lastAt }),
      groups: view.groups,
      details: view.details,
      attributesHeld: view.attributesHeld,
      trend: view.trend,
      mine: view.mine,
      abouts: reviewAboutNames(ctx, group.id, view.access === 'everything' ? reviews : view.mine),
    }
  },

  reviewOptions(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    const actor = signedIn(ctx)
    const player = reviewedIn(ctx, group.id, input.playerId)
    const sessions = ctx.rows('sessions').filter((row) => row.groupId === group.id)
    const sessionIds = new Set<string>(sessions.map((row) => row.id))
    const competitions = ctx.rows('competitions').filter((row) => row.groupId === group.id)
    const competitionIds = new Set<string>(competitions.map((row) => row.id))
    const matches = ctx
      .rows('matches')
      .filter((row) =>
        row.context.kind === 'session'
          ? sessionIds.has(row.context.sessionId)
          : competitionIds.has(row.context.competitionId),
      )
    const eventsByMatch = eventsOf(ctx, new Set<string>(matches.map((row) => row.id)))
    const finished = new Set<string>(
      sessions.flatMap((row) => (row.status === 'finished' ? [row.id] : [])),
    )
    const options = reviewOptionsOf({
      groupId: group.id,
      reviewer: { id: playerIn(ctx.db, group.id, actor), standing },
      player: {
        id: player.id,
        standing: standingIn(ctx.db, group.id, player.id),
        minor: isMinorOn(player, ctx.now),
      },
      history: {
        /* Who was where counts finished peladas only, as a send does. */
        present: presentBySession({
          attendances: ctx.rows('attendances').filter((row) => finished.has(row.sessionId)),
          matches: matches.filter(
            (row) => row.context.kind === 'session' && finished.has(row.context.sessionId),
          ),
          eventsByMatch,
        }),
        sessions,
        matches,
        eventsByMatch,
        competitions,
      },
      ...(input.prefill === undefined ? {} : { prefill: input.prefill }),
      ...(input.anchor === undefined ? {} : { anchor: input.anchor }),
    })
    return {
      groupId: group.id,
      playerId: player.id,
      ...(options.refusal === null ? {} : { refusal: options.refusal }),
      options: options.options.map((about) => {
        if (about === undefined) return {}
        const names = aboutNamesOf(about, { sessions, matches })
        return names === undefined ? { about } : { about, names }
      }),
    }
  },

  trustProfile(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    const access = ledgerAccess(standing, group.ledger)
    const held = playersById(ctx)
    const asked = [...new Set(input.playerIds)].flatMap((id) => {
      const player = held.get(id)
      return player === undefined || !inGroup(ctx, group.id, player) ? [] : [player]
    })
    const sessionIds = new Set<string>(
      ctx.rows('sessions').flatMap((row) => (row.groupId === group.id ? [row.id] : [])),
    )
    return {
      groupId: group.id,
      players: groupTrustOf(
        group.id,
        asked.map((player) => ({
          id: player.id,
          account: accountFactsOf(
            player.personId === undefined ? undefined : ctx.db.get('people', player.personId),
          ),
        })),
        {
          sessions: ctx.rows('sessions'),
          matches: ctx
            .rows('matches')
            .filter(
              (row) => row.context.kind === 'session' && sessionIds.has(row.context.sessionId),
            ),
          matchEvents: ctx.rows('matchEvents'),
          tallies: ctx.rows('tallies'),
          attendances: ctx.rows('attendances'),
          vouches: ctx.rows('vouches'),
          ledger: ctx.rows('ledger'),
        },
        (id) => access.sees === 'everything' || (access.sees !== 'none' && names(ctx, id)),
      ).map(({ reliability, ...profile }) => ({
        ...profile,
        ...(reliability === null ? {} : { reliability }),
      })),
      sessionIds: trustDaysOf(group.id, ctx.rows('sessions')),
    }
  },

  groupTies(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    if (!can(standing, 'ties.view')) refuse('forbidden', 'Not allowed: ties.view')
    const players = playersById(ctx)
    return {
      ties: ctx
        .rows('ties')
        .filter((row) => row.groupId === group.id)
        .map((row) => ({
          a: personOf(players, row.a),
          b: personOf(players, row.b),
          kind: row.kind,
        })),
    }
  },

  sessionAt(ctx, input) {
    const at = rowAt(ctx.rows('sessions'), input.address)
    if (at === undefined) return { kind: 'visitor', title: null }
    const session = at.row
    const member =
      ctx.actor !== undefined &&
      ctx.memberships().some((row) => row.groupId === session.groupId && names(ctx, row.playerId))
    if (member) return { kind: 'member', sessionId: session.id }
    /* A stranger learns neither the id nor, from an id, the name: an address it had leads on only to the one it has now. */
    if (at.by === 'former' && session.slug !== undefined) {
      return { kind: 'moved', address: session.slug }
    }
    return { kind: 'visitor', title: at.by === 'slug' ? (session.name ?? null) : null }
  },

  /*
   * Holding a pelada's link is the permission, as for a published
   * championship: when and where, and nothing that names its group or its
   * people. Asked by every reader alike, so nothing here reads the caller.
   * A called-off day says nothing: a chat keeps the first preview for good.
   */
  sessionPreview(ctx, input) {
    const session = ctx.rows('sessions').find((row) => row.id === input.sessionId)
    if (session === undefined || session.status === 'cancelled') {
      return refuse('notFound', 'No such pelada')
    }
    const group = ctx.rows('groups').find((row) => row.id === session.groupId)
    if (group === undefined) return refuse('notFound', 'No such pelada')
    const venue = ctx.rows('venues').find((row) => row.id === session.venueId)
    return {
      startsAt: session.startsAt,
      timeZone: groupTimeZone(group),
      durationMinutes: session.durationMinutes ?? null,
      venue: venue === undefined ? null : { name: venue.name, neighborhood: venue.neighborhood },
    }
  },

  search(ctx, input) {
    const actor = signedIn(ctx)
    const mine = myGroupIds(ctx)
    const wanted = plain(input.text)
    const kinds = new Set(input.kinds ?? ['player', 'group', 'session', 'competition', 'venue'])
    const groups = new Map(
      ctx
        .rows('groups')
        .filter((group) => mine.has(group.id))
        .map((group) => [group.id, group]),
    )
    type Result = QueryResult<'search'>['results'][number]
    const results: Result[] = []
    function inGroup(groupId: GroupId | undefined): { groupId: string; groupName: string } | null {
      const group = groupId === undefined ? undefined : groups.get(groupId)
      return group ? { groupId: group.id, groupName: group.name } : null
    }
    if (kinds.has('group')) {
      for (const group of groups.values()) {
        if (plain(group.name).includes(wanted)) {
          results.push({ kind: 'group', id: group.id, name: group.name })
        }
      }
    }
    if (kinds.has('player')) {
      const players = playersById(ctx)
      const seen = new Set<string>()
      for (const membership of ctx.memberships()) {
        const where = inGroup(membership.groupId)
        const player = players.get(membership.playerId)
        if (!where || !player || seen.has(player.id)) continue
        /* A minor is found only by the organizers of a group they are in. */
        if (
          isMinorOn(player, ctx.now) &&
          !names(ctx, player.id) &&
          !can(standingIn(ctx.db, membership.groupId, actor), 'roster.edit')
        ) {
          continue
        }
        const name = displayName(player)
        if (!plain(`${name} ${player.firstName} ${player.lastName ?? ''}`).includes(wanted)) {
          continue
        }
        seen.add(player.id)
        results.push({ kind: 'player', id: player.id, name, ...where })
      }
    }
    if (kinds.has('session')) {
      for (const session of ctx.rows('sessions')) {
        const where = inGroup(session.groupId)
        if (where && session.name !== undefined && plain(session.name).includes(wanted)) {
          results.push({ kind: 'session', id: session.id, name: session.name, ...where })
        }
      }
    }
    if (kinds.has('competition')) {
      for (const competition of ctx.rows('competitions')) {
        const where = inGroup(competition.groupId)
        if (where && plain(competition.name).includes(wanted)) {
          results.push({
            kind: 'competition',
            id: competition.id,
            name: competition.name,
            ...where,
          })
        }
      }
    }
    if (kinds.has('venue')) {
      /* Venues are shared by every group that plays there: a name and a place, never who runs them. */
      for (const venue of ctx.rows('venues')) {
        if (plain(venue.name).includes(wanted)) {
          results.push({ kind: 'venue', id: venue.id, name: venue.name })
        }
      }
    }
    return { results: results.slice(0, input.limit) }
  },

  findPeople(ctx, input) {
    const actor = signedIn(ctx)
    const { group, standing } = groupFor(ctx, input.groupId)
    if (!can(standing, 'roster.edit')) refuse('forbidden', 'Only organizers bring people in')
    /* The domain's own rule over every row; only the cards leave. */
    /* The asker is every Player of theirs: the groups in common are counted over all of them. */
    const viewerId = playerIn(ctx.db, group.id, actor)
    const people = findPeople({
      query: input.text,
      viewerId,
      groupId: group.id,
      players: ctx.rows('players'),
      people: ctx.rows('people'),
      memberships: ctx
        .memberships()
        .map((row) => (names(ctx, row.playerId) ? { ...row, playerId: viewerId } : row)),
      at: ctx.now,
    })
    return { people }
  },

  startFromCandidates(ctx, input) {
    const actor = signedIn(ctx)
    const { group, standing } = groupFor(ctx, input.groupId)
    if (!can(standing, 'roster.edit')) refuse('forbidden', 'Only organizers add players')
    /* Where they run the roster: the same check `addPlayers` makes of the group copied from. */
    const organizes = new Set(
      ctx
        .rows('groups')
        .filter((row) => can(standingIn(ctx.db, row.id, actor), 'roster.edit'))
        .map((row) => row.id),
    )
    const groupOf = new Map<PlayerId, GroupId>()
    for (const row of ctx.memberships()) {
      if (!groupOf.has(row.playerId)) groupOf.set(row.playerId, row.groupId)
    }
    return {
      players: startFromCandidates({
        query: input.text,
        groupId: group.id,
        organizes,
        players: ctx.rows('players'),
        groupOf,
        at: ctx.now,
      }),
    }
  },

  linkOffer(ctx, input) {
    const actor = signedIn(ctx)
    const invitation = ctx.rows('groupInvitations').find((row) => row.id === input.invitationId)
    /* Only the person asked, while it waits: to anyone else it is not there. */
    const offered =
      invitation?.status === 'pending' && asksActor(ctx.db, invitation, actor)
        ? invitation.linkPlayerId
        : undefined
    const summary = offered === undefined ? undefined : offerSummary(ctx, offered)
    return summary ?? refuse('notFound', 'No such offer')
  },

  joinPreview(ctx, input) {
    const { group, standing } = groupFor(ctx, input.groupId)
    if (!can(standing, 'roster.edit')) refuse('forbidden', 'Only organizers join players')
    const ids = [input.keep, input.merge]
    for (const id of ids) {
      if (ctx.db.get('players', id)?.groupId !== group.id) {
        refuse('notFound', 'Player is not in this group')
      }
    }
    /* Money is shown to who reads the whole caixa, as the caixa shows it. */
    const seesMoney = ledgerAccess(standing, group.ledger).sees === 'everything'
    const owed = seesMoney ? groupBalances(ctx, group.id) : undefined
    const met = dayBothWereThere(ctx.db, group.id, input.keep, input.merge)
    return {
      players: ids.map((playerId) => ({
        playerId,
        days: daysPlayedIn(ctx, group.id, playerId),
        ...(owed === undefined ? {} : { balance: owed.get(playerId) ?? centavos(0) }),
      })),
      ...(met === undefined
        ? {}
        : {
            metOn:
              met.kind === 'session'
                ? { kind: 'session' as const, sessionId: SessionId.parse(met.sessionId) }
                : {
                    kind: 'competition' as const,
                    competitionId: CompetitionId.parse(met.competitionId),
                  },
          }),
    }
  },

  networkCards(ctx, input) {
    signedIn(ctx)
    const wanted = new Set<string>(input.playerIds)
    const { readsCard } = cardFactsOf(ctx)
    const data = {
      attendances: ctx.rows('attendances'),
      sessions: ctx.rows('sessions'),
      vouches: ctx.rows('vouches'),
    }
    const cards = [...wanted].flatMap((id) => {
      /* A Person, with every Player linked to them, or a group's own record (`networkSubjectOf`). */
      const subject = networkSubjectOf(ctx.db, id)
      /* A card nobody lets the asker read is left out as an unknown id is. */
      if (subject === undefined || !readsCard(subject)) return []
      const card = networkCardOf(subject.player, subject.account, data, ctx.now, subject.ids)
      if (!card) return []
      /* Field by field: what a player shares with the network (`contact`) is not given to whoever asks by id. */
      return [
        {
          playerId: card.playerId,
          ...(card.position === undefined ? {} : { position: card.position }),
          otherPositions: [...card.otherPositions],
          ...(card.foot === undefined ? {} : { foot: card.foot }),
          phone: card.phone,
          identity: card.identity,
          vouches: card.vouches,
          days: card.days,
          groups: card.groups,
          reliability: card.reliability,
          booked: card.booked,
        },
      ]
    })
    return { cards }
  },

  callSessions(ctx, input) {
    const actor = signedIn(ctx)
    const reads = callReader(ctx, actor)
    const wanted = new Set<string>(input.callIds)
    const allSessions = ctx.rows('sessions')
    const sessions = new Map(allSessions.map((session) => [session.id, session]))
    const calls = ctx.calls()
    const attendances = ctx.rows('attendances')
    const zones = groupZones(ctx)
    /* The same record `OfferFacts` shows a member: finished peladas, and who was hired for them. */
    const records = new Map<GroupId, { groupDays: number; groupHired: number }>()
    /* Once per group in the request, however many of its calls are asked for. */
    function recordOf(groupId: GroupId): { groupDays: number; groupHired: number } {
      const known = records.get(groupId)
      if (known) return known
      const finished = new Set(
        allSessions
          .filter((row) => row.groupId === groupId && row.status === 'finished')
          .map((row) => row.id),
      )
      const groupHired = calls.reduce(
        (sum, row) =>
          row.kind === 'session' && row.groupId === groupId && finished.has(row.sessionId)
            ? sum +
              row.applications.filter((application) => application.status === 'accepted').length
            : sum,
        0,
      )
      const record = { groupDays: finished.size, groupHired }
      records.set(groupId, record)
      return record
    }
    /* Field by field: when, where, how and how many, never who comes or what the group pays. */
    const answered = calls.flatMap((call) => {
      /* A call nobody lets the asker read is left out as a gone one is. */
      if (!wanted.has(call.id) || call.kind !== 'session' || !reads(call)) return []
      const session = sessions.get(call.sessionId)
      if (!session) return []
      const here = attendances.filter((row) => row.sessionId === session.id)
      const roster = rosterOf(session.capacity, here)
      return [
        {
          callId: call.id,
          sessionId: session.id,
          groupId: session.groupId,
          timeZone: zones(session.groupId),
          startsAt: session.startsAt,
          status: session.status,
          venueId: session.venueId,
          ...venueBrief(ctx, session.venueId),
          ...(session.courtId === undefined ? {} : { courtId: session.courtId }),
          playersPerTeam: session.playersPerTeam,
          matchMinutes: session.matchMinutes,
          ...(session.capacity === undefined ? {} : { capacity: session.capacity }),
          confirmed: roster.confirmed.length,
          booked: fillOf(roster).booked,
          ...recordOf(session.groupId),
          askerIn: here.some((row) => names(ctx, row.playerId) && row.answer === 'in'),
        },
      ]
    })
    return { sessions: answered }
  },

  venueDirectory(ctx, input) {
    signedIn(ctx)
    const { cursor, ...asked } = input
    const after = cursor === undefined ? undefined : venueCursorOf(cursor)
    if (cursor !== undefined && after === undefined)
      refuse('invalid', 'cursor: not one this query gave')
    /* The directory is everyone's (read rule `directory`): deleted venues are left out with the rest. */
    return venueDirectoryPage(ctx.rows('venues'), asked, after)
  },

  dayLabels(ctx, input) {
    const { group } = groupFor(ctx, input.groupId)
    const days = ctx.rows('sessions').filter((session) => session.groupId === group.id)
    const asked = new Set<string>(input.sessionIds)
    const latest = new Set(
      days
        .filter((session) => session.status === 'finished' || session.status === 'cancelled')
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt) || b.id.localeCompare(a.id))
        .slice(0, input.latest)
        .map((session) => session.id),
    )
    return {
      groupId: group.id,
      days: days
        .filter((session) => asked.has(session.id) || latest.has(session.id))
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt) || b.id.localeCompare(a.id))
        .map(({ id, startsAt, name, venueId, status }) => ({
          id,
          startsAt,
          ...(name === undefined ? {} : { name }),
          venueId,
          status,
        })),
    }
  },
  receipts(ctx, input) {
    const { group } = groupFor(ctx, input.groupId)
    function ofGroup<Row extends { groupId: string }>(rows: readonly Row[]): Row[] {
      return rows.filter((row) => row.groupId === group.id)
    }
    /* The caixa's own rule (C27.5): what the entries and claims this reader may see name, and their own uploads. */
    const seen = caixaSeen(
      ctx.reader(),
      (groupId) => (groupId === group.id ? group.ledger : undefined),
      ofGroup(ctx.rows('ledger')),
      ofGroup(ctx.rows('paymentClaims')),
    )
    const asked = new Set<string>(input.ids)
    const files = ofGroup(ctx.rows('attachments')).filter((file) => asked.has(file.id))
    return {
      groupId: group.id,
      receipts: receiptsSeen(ctx.reader().selves, seen.receipts, files).sort((a, b) =>
        a.id.localeCompare(b.id),
      ),
    }
  },

  venuePage(ctx, input) {
    const actor = signedIn(ctx)
    const venue = ctx.rows('venues').find((row) => row.id === input.venueId)
    if (!venue) {
      return {
        venue: null,
        club: null,
        manages: false,
        editable: false,
        changes: [],
        media: [],
        bookings: [],
      }
    }
    const person = PersonId.parse(namedOutside(actor))
    const { claim } = venue
    const club =
      claim.kind === 'claimed'
        ? (ctx.rows('clubs').find((row) => row.id === claim.clubId) ?? null)
        : null
    /* The reach `editVenue` checks: the groups the reader runs, the clubs they manage. */
    const mine = playersOf(ctx.db, actor)
    const adminOf = membershipsOf(ctx.db)
      .filter((membership) => mine.has(membership.playerId) && membership.role === 'admin')
      .flatMap((membership) => ctx.db.get('groups', membership.groupId) ?? [])
    const managerOf = ctx.rows('clubs').filter((row) => row.managers.includes(person))
    /* Every row here is the directory's (read rule `directory`): nothing is cut by who asks. */
    return {
      venue,
      club,
      manages: managesVenue(venue, managerOf),
      editable: mayEditVenue(venue, PersonId.parse(actor), adminOf, managerOf),
      changes: ctx
        .rows('venueChanges')
        .filter((row) => row.venueId === venue.id)
        .sort((a, b) => b.at.localeCompare(a.at)),
      media: ctx.rows('venueMedia').filter((row) => row.venueId === venue.id),
      bookings: ctx.rows('bookings').filter((row) => row.venueId === venue.id),
    }
  },

  venueAgenda(ctx, input) {
    const actor = signedIn(ctx)
    const venue = ctx.rows('venues').find((row) => row.id === input.venueId)
    if (!venue) refuse('notFound', 'No such venue')
    const reader = ctx.reader()
    const person = PersonId.parse(namedOutside(actor))
    const manages = managesVenue(
      venue,
      ctx.rows('clubs').filter((club) => club.managers.includes(person)),
    )
    /* What a group calls its day, and its usual days, are its own (rule 1), told to the venue too. */
    function told(groupId: GroupId | undefined): boolean {
      return manages || (groupId !== undefined && reader.groups.has(groupId))
    }
    const bookings = ctx.rows('bookings').filter((row) => row.venueId === venue.id)
    const bookedSessions = new Set<string>()
    const bookedCompetitions = new Set<string>()
    for (const booking of bookings) {
      if (booking.purpose.kind === 'session') bookedSessions.add(booking.purpose.sessionId)
      if (booking.purpose.kind === 'competition') {
        bookedCompetitions.add(booking.purpose.competitionId)
      }
    }
    /* Set here, or named by a booking here (it may have moved away since). */
    const sessions = ctx
      .rows('sessions')
      .filter((row) => row.venueId === venue.id || bookedSessions.has(row.id))
      .map((row) => ({
        sessionId: row.id,
        groupId: row.groupId,
        venueId: row.venueId,
        ...(row.courtId === undefined ? {} : { courtId: row.courtId }),
        startsAt: row.startsAt,
        ...(row.durationMinutes === undefined ? {} : { durationMinutes: row.durationMinutes }),
        status: row.status,
        ...(row.name === undefined || !told(row.groupId) ? {} : { name: row.name }),
      }))
    const used = ctx
      .rows('competitions')
      .filter((row) => placeList(competitionPlaces(row)).some((use) => use.venueId === venue.id))
    const usedIds = new Set(used.map((row) => row.id))
    const courtsHere = new Set<string>(venue.courts.map((court) => court.id))
    const matches = ctx.rows('matches')
    const games = used.flatMap((competition) =>
      slotsOf(
        matches.filter(
          (match) =>
            match.context.kind === 'competition' && match.context.competitionId === competition.id,
        ),
        competition.matchMinutes,
      )
        /* A game's court names its venue; one with no court yet is at the main venue. */
        .filter((slot) =>
          slot.courtId === undefined
            ? competition.venueId === venue.id
            : courtsHere.has(slot.courtId),
        )
        .map((slot) => ({
          matchId: slot.match.id,
          competitionId: competition.id,
          ...(slot.courtId === undefined ? {} : { courtId: slot.courtId }),
          start: slot.start,
          end: slot.end,
        })),
    )
    /*
     * A championship that only a booking names is told as the booking's own
     * words are; a group's not yet published (rule 3) only to its group and
     * the venue's managers: its games still take their courts, unnamed.
     */
    const competitions = ctx
      .rows('competitions')
      .filter((row) => usedIds.has(row.id) || (bookedCompetitions.has(row.id) && told(row.groupId)))
      .filter((row) => isPublished(row) || told(row.groupId))
      .map((row) => ({
        competitionId: row.id,
        ...(row.groupId === undefined ? {} : { groupId: row.groupId }),
        name: row.name,
        ...(row.slug === undefined ? {} : { slug: row.slug }),
        status: row.status,
        here: usedIds.has(row.id),
      }))
    const named = new Set<string>([
      ...sessions.map((row) => row.groupId),
      ...bookings.flatMap((row) => (row.groupId === undefined ? [] : [row.groupId])),
      ...competitions.flatMap((row) => (row.groupId === undefined ? [] : [row.groupId])),
    ])
    /* Name and look only: no picture, which is the group's file. */
    const groups = ctx
      .rows('groups')
      .filter((row) => named.has(row.id) || (told(row.id) && playsAt(row, venue.id)))
      .map((row) => ({
        groupId: row.id,
        name: row.name,
        ...(row.icon === undefined ? {} : { icon: row.icon }),
        ...(row.colour === undefined ? {} : { colour: row.colour }),
        slots: told(row.id) ? (row.slots ?? []).filter((slot) => slot.venueId === venue.id) : [],
      }))
    return {
      sessions,
      competitions,
      games,
      groups,
      inUse: venueUsed(ctx.rows, venue.id),
      usedBesidesBookings: venueUsedBesidesBookings(ctx.rows, venue.id),
    }
  },

  callCompetitions(ctx, input) {
    const actor = signedIn(ctx)
    const reads = callReader(ctx, actor)
    const wanted = new Set<string>(input.callIds)
    const competitions = new Map(ctx.rows('competitions').map((row) => [row.id, row]))
    const matches = ctx.rows('matches')
    /* Field by field: team names and counts, never who plays for them. */
    const answered = ctx.calls().flatMap((call) => {
      /* A call nobody lets the asker read is left out as a gone one is. */
      if (!wanted.has(call.id) || call.kind === 'session' || !reads(call)) return []
      const competition = competitions.get(call.competitionId)
      if (!competition) return []
      const teamId = call.kind === 'competitionTeam' ? call.teamId : undefined
      const upcoming = matches
        .filter(
          (match) =>
            match.context.kind === 'competition' &&
            match.context.competitionId === competition.id &&
            match.status === 'scheduled' &&
            match.scheduledAt !== undefined &&
            match.scheduledAt > ctx.now &&
            (teamId === undefined || match.homeTeamId === teamId || match.awayTeamId === teamId),
        )
        .flatMap((match) =>
          match.scheduledAt === undefined
            ? []
            : [
                {
                  matchId: match.id,
                  scheduledAt: match.scheduledAt,
                  homeTeamId: match.homeTeamId,
                  awayTeamId: match.awayTeamId,
                },
              ],
        )
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
      return [
        {
          callId: call.id,
          competitionId: competition.id,
          ...(competition.groupId === undefined ? {} : { groupId: competition.groupId }),
          timeZone: competitionTimeZone(competition),
          name: competition.name,
          status: competition.status,
          format: competition.format,
          playersPerTeam: competition.playersPerTeam,
          matchMinutes: competition.matchMinutes,
          /* What a team pays to enter: told only on a call for teams. */
          ...(call.kind !== 'competitionEntry' || competition.entryFee === undefined
            ? {}
            : { entryFee: competition.entryFee }),
          ...(competition.venueId === undefined ? {} : { venueId: competition.venueId }),
          maxPlayers: competition.registration.maxPlayers,
          teams: competition.teams.map((team) => ({
            teamId: team.id,
            ...(team.name === undefined ? {} : { name: team.name }),
            players: teamRoster(team).length,
          })),
          askerPlays: competition.teams.some((team) =>
            teamRoster(team).some((id) => names(ctx, id)),
          ),
          next: upcoming.slice(0, teamId === undefined ? 1 : 3),
        },
      ]
    })
    return { competitions: answered }
  },

  freePlayers(ctx, input) {
    const actor = signedIn(ctx)
    if (input.playerIds !== undefined && input.cursor !== undefined) {
      refuse('invalid', 'playerIds: asked alone, without a cursor')
    }
    const after = input.cursor === undefined ? undefined : postCursorOf(input.cursor)
    const reader = ctx.reader()
    /* Only whoever runs a group's calls has someone to invite: the rest get an empty page. */
    if (!reader.calls) return { posts: [], total: 0, nextCursor: null }
    /* Leaving a group's own players out says who they are: only for whoever runs its calls. */
    if (
      input.outside !== undefined &&
      !can(standingIn(ctx.db, input.outside, actor), 'call.manage')
    ) {
      refuse('forbidden', "outside: only whoever runs that group's calls")
    }
    const outside = input.outside
    /* A post names a Person: a member is known by their Player there and the Person it is linked to. */
    const inGroup = new Set<string>(
      outside === undefined
        ? []
        : ctx
            .memberships()
            .filter((row) => row.groupId === outside)
            .flatMap((row) => {
              const personId = ctx.db.get('players', row.playerId)?.personId
              return personId === undefined ? [row.playerId] : [row.playerId, personId]
            }),
    )
    const role = input.role
    const wanted = input.playerIds === undefined ? undefined : new Set<string>(input.playerIds)
    const all = ctx.rows('availabilities')
    /* Posts are withdrawn, never deleted, and keep their `postedAt`: a cursor naming none was not given here. */
    if (
      after !== undefined &&
      !all.some((row) => row.id === after.id && row.postedAt === after.postedAt)
    ) {
      refuse('invalid', 'cursor: not one this query gave')
    }
    const open = all
      .flatMap((post) => {
        if (!availabilityOpen(post, ctx.now)) return []
        /* The asker's own post is theirs in `me`, not someone to invite. */
        if (names(ctx, post.personId)) return []
        if (wanted !== undefined && !wanted.has(post.personId)) return []
        if (role !== undefined && !fitsRole(post.role, role)) return []
        if (inGroup.has(post.personId)) return []
        /* Who posted: their Person, who may have no Player anywhere (`networkSubjectOf`). */
        const player = networkSubjectOf(ctx.db, post.personId)?.player
        /* Never a minor, who never plays across groups. */
        if (player === undefined || isMinorOn(player, ctx.now)) return []
        return [{ post, player }]
      })
      /* Newest first; the id settles posts made at the same instant, so the cursor is stable. */
      .sort((a, b) =>
        a.post.postedAt === b.post.postedAt
          ? b.post.id.localeCompare(a.post.id)
          : b.post.postedAt.localeCompare(a.post.postedAt),
      )
    const from =
      after === undefined
        ? open
        : open.filter(
            ({ post }) =>
              post.postedAt < after.postedAt ||
              (post.postedAt === after.postedAt && post.id.localeCompare(after.id) < 0),
          )
    const page = wanted === undefined ? from.slice(0, input.limit) : from
    const last = page.at(-1)
    const more = wanted === undefined && from.length > page.length
    return {
      /* Field by field: names and photo recognise them; contact, birth date and the rest stay home. */
      posts: page.map(({ post, player }) => ({
        post,
        player: {
          playerId: player.id,
          firstName: player.firstName,
          ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
          ...(player.nickname === undefined ? {} : { nickname: player.nickname }),
          ...(player.photo === undefined ? {} : { photo: player.photo }),
        },
      })),
      total: open.length,
      nextCursor: more && last !== undefined ? `${last.post.postedAt}~${last.post.id}` : null,
    }
  },

  discoverFeed(ctx, input) {
    const actor = signedIn(ctx)
    if (
      input.callId !== undefined &&
      (input.cursor !== undefined || input.kind !== undefined || input.role !== undefined)
    ) {
      refuse('invalid', 'callId: asked alone, without a cursor or a filter')
    }
    const after = input.cursor === undefined ? undefined : cursorOf(input.cursor)
    const roles = new Map<string, Standing>(
      ctx
        .memberships()
        .filter((row) => names(ctx, row.playerId))
        .map((row) => [row.groupId, row.role]),
    )
    const groups = new Map(ctx.rows('groups').map((row) => [row.id, row]))
    const venues = new Map(ctx.rows('venues').map((row) => [row.id, row]))
    const sessions = new Map(ctx.rows('sessions').map((row) => [row.id, row]))
    const competitions = new Map(ctx.rows('competitions').map((row) => [row.id, row]))
    /* Peladas the asker answered "in", whatever their group. */
    const playing = new Set(
      ctx
        .rows('attendances')
        .filter((row) => names(ctx, row.playerId) && row.answer === 'in')
        .map((row) => row.sessionId),
    )

    function venueOf(venueId: VenueId | undefined) {
      const venue = venueId === undefined ? undefined : venues.get(venueId)
      return venue === undefined
        ? {}
        : { venue: { venueId: venue.id, name: venue.name, neighborhood: venue.neighborhood } }
    }

    /** The asker's own answer, without their id or who asked them for the group. */
    function ownAnswer(call: PlayerCall) {
      const own = call.applications.find(
        (row) => row.playerId === actor && row.status !== 'withdrawn',
      )
      return own === undefined
        ? {}
        : {
            mine: {
              status: own.status,
              at: own.at,
              ...(own.asks === undefined ? {} : { asks: own.asks }),
            },
          }
    }

    /* An actor whose row is gone is no player: offered nothing, not taken for anyone. */
    const asking = selfOf(ctx, actor)
    if (asking === undefined) return { invitations: [], items: [], nextCursor: null }
    const askerRow = asking
    /** One card, if the feed offers the call to the asker (`offeredInFeed`): field by field. */
    function itemOf(call: OpenCall): DiscoverFeedItem | undefined {
      const group = groups.get(call.groupId)
      if (!group) return undefined
      const session = call.kind === 'session' ? sessions.get(call.sessionId) : undefined
      const competition = call.kind === 'session' ? undefined : competitions.get(call.competitionId)
      const offered = offeredInFeed({
        call,
        asker: askerOf(ctx, actor, call, competition),
        askerRow,
        standing: roles.get(call.groupId) ?? 'outsider',
        now: ctx.now,
        session,
        askerIn: session !== undefined && playing.has(session.id),
        competition,
      })
      if (!offered) return undefined
      const base = {
        id: call.id,
        groupId: call.groupId,
        policy: call.policy,
        status: call.status,
        openedAt: call.openedAt,
        ...(call.note === undefined ? {} : { note: call.note }),
        spots: call.spots,
        left: spotsLeft(call),
      }
      if (call.kind === 'session') {
        if (session === undefined) return undefined
        return {
          call: {
            ...base,
            kind: call.kind,
            sessionId: call.sessionId,
            role: call.role,
            ...(call.pays === undefined ? {} : { pays: call.pays }),
            ...ownAnswer(call),
          },
          groupName: group.name,
          timeZone: groupTimeZone(group),
          ...venueOf(session.venueId),
          session: {
            sessionId: session.id,
            startsAt: session.startsAt,
            status: session.status,
            playersPerTeam: session.playersPerTeam,
          },
        }
      }
      if (competition === undefined) return undefined
      const about = {
        competitionId: competition.id,
        name: competition.name,
        status: competition.status,
        format: competition.format,
        playersPerTeam: competition.playersPerTeam,
      }
      if (call.kind === 'competitionEntry') {
        const own = call.applications.find((row) => row.playerId === actor)
        return {
          call: {
            ...base,
            kind: call.kind,
            competitionId: call.competitionId,
            ...(own === undefined
              ? {}
              : { mine: { status: own.status, at: own.at, teamName: own.teamName } }),
          },
          groupName: group.name,
          timeZone: competitionTimeZone(competition),
          ...venueOf(competition.venueId),
          competition: {
            ...about,
            /* What a team pays to enter: told only on a call for teams. */
            ...(competition.entryFee === undefined ? {} : { entryFee: competition.entryFee }),
          },
        }
      }
      const team = competition.teams.find((row) => row.id === call.teamId)
      if (team === undefined) return undefined
      return {
        call: {
          ...base,
          kind: call.kind,
          competitionId: call.competitionId,
          teamId: call.teamId,
          role: call.role,
          ...ownAnswer(call),
        },
        groupName: group.name,
        timeZone: competitionTimeZone(competition),
        ...venueOf(competition.venueId),
        competition: {
          ...about,
          team: {
            teamId: team.id,
            ...(team.name === undefined ? {} : { name: team.name }),
            ordinal: competitionTeamOrdinal(competition, team.id),
          },
        },
      }
    }

    const calls = ctx.calls()
    /* One call, by the same rule: what the panel opened by its address shows. */
    if (input.callId !== undefined) {
      const call = calls.find((row) => row.id === input.callId)
      const item = call === undefined ? undefined : itemOf(call)
      return { invitations: [], items: item === undefined ? [] : [item], nextCursor: null }
    }

    /*
     * A cursor names the last call of a page it gave. Calls are never deleted
     * and keep their `openedAt`, so one naming no such call was not given here.
     */
    if (
      after !== undefined &&
      !calls.some((row) => row.id === after.id && row.openedAt === after.openedAt)
    ) {
      refuse('invalid', 'cursor: not one this query gave')
    }
    /* Newest first; the id settles calls opened at the same instant, so the cursor is stable. */
    const sorted = [...calls].sort((a, b) =>
      a.openedAt === b.openedAt ? b.id.localeCompare(a.id) : b.openedAt.localeCompare(a.openedAt),
    )
    /*
     * Invitations in a pass of their own over every call, on the first page
     * only: the page's loop stops once it is full, and an invitation older
     * than its last card would never be reached.
     */
    const invitations: DiscoverFeedItem[] =
      after === undefined
        ? sorted.flatMap((call) => {
            if (!invitesAsker(call, namedOutside(actor))) return []
            const item = itemOf(call)
            return item === undefined ? [] : [item]
          })
        : []
    const page: DiscoverFeedItem[] = []
    let more = false
    for (const call of sorted) {
      if (invitesAsker(call, namedOutside(actor))) continue
      if (!passesFeedFilter(call, input)) continue
      if (
        after !== undefined &&
        !(
          call.openedAt < after.openedAt ||
          (call.openedAt === after.openedAt && call.id.localeCompare(after.id) < 0)
        )
      ) {
        continue
      }
      const item = itemOf(call)
      if (item === undefined) continue
      if (page.length === input.limit) {
        more = true
        break
      }
      page.push(item)
    }
    const last = page[page.length - 1]
    return {
      invitations,
      items: page,
      nextCursor: more && last !== undefined ? `${last.call.openedAt}~${last.call.id}` : null,
    }
  },

  invite(ctx, input) {
    const actor = signedIn(ctx)
    const invite = ctx.rows('invites').find((row) => row.id === input.inviteId)
    if (!invite) return { state: 'missing' as const }
    const state = inviteState(invite, Instant.parse(ctx.now))
    const session =
      invite.sessionId === undefined
        ? ctx
            .rows('sessions')
            .filter(
              (row) =>
                row.groupId === invite.groupId &&
                row.status === 'scheduled' &&
                row.startsAt > ctx.now,
            )
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]
        : ctx.rows('sessions').find((row) => row.id === invite.sessionId)
    if (state !== 'open') {
      /*
       * A closed link says so and nothing else: not whose it was, nor who
       * went. Someone who takes part in its pelada (a member of the group, or
       * who answered for that day) is told which pelada it is: they read it
       * there by rules 1 and 2, so closing the link takes nothing from them.
       */
      const takesPart =
        session?.groupId === invite.groupId &&
        (standingIn(ctx.db, session.groupId, actor) !== 'outsider' ||
          ctx
            .rows('attendances')
            .some((row) => row.sessionId === session.id && ctx.mine().has(row.playerId)))
      return takesPart ? { state, sessionId: session.id } : { state }
    }
    const group = ctx.rows('groups').find((row) => row.id === invite.groupId)
    if (!group) return { state: 'missing' as const }
    const base = {
      state,
      groupId: group.id,
      groupName: group.name,
      requires: invite.requires,
    } as const
    if (!session) return { ...base, session: null }
    const roster = rosterOf(
      session.capacity,
      ctx.rows('attendances').filter((row) => row.sessionId === session.id),
    )
    const players = new Map(ctx.rows('players').map((row) => [row.id, row]))
    /*
     * Who is going, as the minimal card (rule 4: anyone signed in reads it):
     * names and the shown photo, never an id. The players read here are
     * shown (`shownView`): a linked one wears its Person's names and photo.
     */
    const goingPlayers = roster.confirmed.flatMap((attendance) => {
      const player = players.get(attendance.playerId)
      return player === undefined ? [] : [player]
    })
    const going = goingPlayers.map((player) => displayName(player))
    const goingCards = goingPlayers.map((player) => {
      const photo = shownPhoto(player, ctx.now)
      return {
        firstName: player.firstName,
        ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
        ...(player.nickname === undefined ? {} : { nickname: player.nickname }),
        ...(photo === undefined ? {} : { photo }),
      }
    })
    /*
     * Their own place, for the player this browser joined as. Nothing ties a
     * membership to the invite it came from, so the gate is the nearest
     * stored mark: a membership in this group from the invite's creator, on a
     * player made as `joinByInvite` makes one. Anyone else, a minor or a
     * player that does not exist get the same answer: none.
     */
    /* Only the asker's own place: a player id of someone else is answered as none. */
    const asked =
      input.playerId === undefined || !names(ctx, input.playerId)
        ? undefined
        : players.get(input.playerId)
    const joinedHere =
      asked !== undefined &&
      !isMinorOn(asked, ctx.now) &&
      /* A guest, or someone whose Person has not verified who they are (P3c). */
      !accountFactsOf(
        asked.personId === undefined ? undefined : ctx.db.get('people', asked.personId),
      ).identityVerified &&
      ctx
        .memberships()
        .some(
          (row) =>
            row.playerId === asked.id &&
            row.groupId === invite.groupId &&
            row.invitedBy === invite.createdBy,
        )
    const place = joinedHere ? placeOf(roster, asked.id) : undefined
    const you =
      place === undefined || place.status === 'unanswered'
        ? undefined
        : place.status === 'waitlisted'
          ? { status: place.status, position: place.position }
          : { status: place.status }
    return {
      ...base,
      session: {
        sessionId: session.id,
        startsAt: session.startsAt,
        ...(session.durationMinutes === undefined
          ? {}
          : { durationMinutes: session.durationMinutes }),
        venueId: session.venueId,
        ...venueBrief(ctx, session.venueId),
        ...(session.capacity === undefined ? {} : { capacity: session.capacity }),
        confirmed: roster.confirmed.length,
        booked: fillOf(roster).booked,
        waitlisted: roster.waitlist.length,
        going,
        goingCards,
        ...(you === undefined ? {} : { you }),
      },
    }
  },

  contacts(ctx, input) {
    signedIn(ctx)
    const reader = ctx.reader()
    const mine = [...ctx.mine()].map((id) => PlayerId.parse(id))
    /*
     * The rule is `contactRelation` over the rows as they are (`keeperJob`
     * too): a group in common, or a group one is booked to play for while
     * that pelada is scheduled or live, so a booking's contact ends by itself.
     */
    const lookups = contactLookups({
      memberships: ctx.memberships(),
      attendances: ctx.rows('attendances'),
      sessions: ctx.rows('sessions'),
    })
    const facts = cardFactsOf(ctx)
    const contacts = [...new Set(input.playerIds)].flatMap((id) => {
      const subject = networkSubjectOf(ctx.db, id)
      if (subject === undefined) return []
      const theirs = [...subject.ids].map((each) => PlayerId.parse(each))
      const self = theirs.some((each) => mine.includes(each)) || reader.selves.has(id)
      const shared = theirs.some((playerId) =>
        mine.some((viewerId) => contactRelation({ viewerId, playerId, ...lookups }) !== 'network'),
      )
      const relation = self ? 'self' : shared ? 'groups' : 'network'
      /* Beyond a group in common, only someone with a reason to read their card (`readsNetworkCard`). */
      if (relation === 'network' && !facts.readsCard(subject)) return []
      const links = visibleContact(subject.player, relation, ctx.now)
      return links.length === 0 ? [] : [{ playerId: PlayerId.parse(id), links }]
    })
    return { contacts }
  },

  keeperJob(ctx, input) {
    const actor = signedIn(ctx)
    const call = ctx.calls().find((row) => row.id === input.callId)
    if (call?.kind !== 'session') return { state: 'none' as const }
    const application = call.applications.find(
      (row) => row.playerId === actor && row.status === 'accepted',
    )
    if (!application) return { state: 'none' as const }
    const memberships = ctx.memberships()
    const organizerIds = memberships
      .filter((row) => row.groupId === call.groupId && row.role === 'admin')
      .map((row) => row.playerId)
    const players = new Map(ctx.rows('players').map((player) => [player.id, player]))
    /*
     * The rule is `contactRelation` over the rows as they are, built by
     * `contactLookups` as the screens build it: a booking counts while its
     * pelada is scheduled or being played, so this contact ends by itself
     * when the pelada does.
     */
    /* The keeper, as the group's rows name them on that day. */
    const keeper = playerIn(ctx.db, call.groupId, actor)
    const asked = new Set<PlayerId>([keeper, ...organizerIds])
    const lookups = contactLookups({
      memberships: memberships.filter((row) => asked.has(row.playerId)),
      attendances: ctx.rows('attendances').filter((row) => asked.has(row.playerId)),
      sessions: ctx.rows('sessions'),
    })
    const organizers = organizerIds.flatMap((id) => {
      const player = players.get(id)
      /* Nothing of a minor: not their name, not their contact. */
      if (player === undefined || isMinorOn(player, ctx.now)) return []
      const relation = contactRelation({ viewerId: keeper, playerId: id, ...lookups })
      return [{ name: displayName(player), contact: visibleContact(player, relation, ctx.now) }]
    })
    return {
      state: 'booked' as const,
      callId: call.id,
      groupId: call.groupId,
      sessionId: call.sessionId,
      fee: agreedPrice(call, application) ?? null,
      organizers,
      day: keeperViewOf(ctx.db.get('groups', call.groupId) ?? {}) === 'day',
    }
  },

  myCalls(ctx) {
    const actor = signedIn(ctx)
    const roles = new Map<string, Standing>(
      ctx
        .memberships()
        .filter((row) => names(ctx, row.playerId))
        .map((row) => [row.groupId, row.role]),
    )
    const sessions = new Map(ctx.rows('sessions').map((row) => [row.id, row]))
    const playing = new Set(
      ctx
        .rows('attendances')
        .filter((row) => names(ctx, row.playerId) && row.answer === 'in')
        .map((row) => row.sessionId),
    )
    /* An actor whose row is gone is no player: offered nothing, not taken for anyone. */
    const asking = selfOf(ctx, actor)
    if (asking === undefined) return { calls: [], groups: [] }
    const askerRow = asking

    /** An open call for a goalkeeper the feed offers the asker. */
    function offered(call: OpenCall): boolean {
      if (call.kind !== 'session' || call.role !== 'goalkeeper' || call.status !== 'open') {
        return false
      }
      const session = sessions.get(call.sessionId)
      return offeredInFeed({
        call,
        asker: askerOf(ctx, actor, call, undefined),
        askerRow,
        standing: roles.get(call.groupId) ?? 'outsider',
        now: ctx.now,
        session,
        askerIn: session !== undefined && playing.has(session.id),
        competition: undefined,
      })
    }

    /* Field by field: the call's facts and the asker's own answer, never anyone else's. */
    const calls = ctx.calls().flatMap((call): QueryResult<'myCalls'>['calls'] => {
      if (call.kind === 'competitionEntry') return []
      const own = call.applications.find((row) => row.playerId === actor)
      if (own === undefined && !offered(call)) return []
      const base = {
        id: call.id,
        groupId: call.groupId,
        policy: call.policy,
        status: call.status,
        openedAt: call.openedAt,
        ...(call.note === undefined ? {} : { note: call.note }),
        spots: call.spots,
        left: spotsLeft(call),
        role: call.role,
        ...(own === undefined
          ? {}
          : {
              mine: {
                status: own.status,
                at: own.at,
                ...(own.asks === undefined ? {} : { asks: own.asks }),
              },
            }),
      }
      if (call.kind === 'session') {
        return [
          {
            ...base,
            kind: call.kind,
            sessionId: call.sessionId,
            ...(call.pays === undefined ? {} : { pays: call.pays }),
          },
        ]
      }
      return [{ ...base, kind: call.kind, competitionId: call.competitionId, teamId: call.teamId }]
    })
    calls.sort((a, b) =>
      a.openedAt === b.openedAt ? a.id.localeCompare(b.id) : a.openedAt.localeCompare(b.openedAt),
    )
    const named = new Set<string>(calls.map((call) => call.groupId))
    /* Name and look only: no picture, which is the group's file. */
    const groups = ctx
      .rows('groups')
      .filter((row) => named.has(row.id))
      .map((row) => ({
        groupId: row.id,
        name: row.name,
        ...(row.icon === undefined ? {} : { icon: row.icon }),
        ...(row.colour === undefined ? {} : { colour: row.colour }),
      }))
    return { calls, groups }
  },

  /*
   * The projection runs here over the real rows of those groups, and only the
   * asker's own row of it leaves, field by field (`servedOf`): the work is one
   * pass over each list this query reads, then `groupStats` over the finished
   * days of the groups the asker is not in that name them, or of a group they
   * left up to the day they left.
   */
  careerOutside(ctx) {
    const actor = signedIn(ctx)
    const mine = myGroupIds(ctx)
    return servedCareer(ctx, { actor, selves: ctx.mine() }, (groupId) =>
      mine.has(groupId) ? undefined : 'outside',
    )
  },

  /* ---- C22.3 stage B: career, seriesTable, addressFree (kept together) ---- */

  career(ctx, input) {
    const actor = signedIn(ctx)
    const own = input.playerId === undefined || input.playerId === actor
    /* Another person: only through the groups both are in now; nobody known is nobody's. */
    const target = own ? actor : actorFrom(ctx.db, input.playerId)
    const selves: ReadonlySet<string> = own
      ? ctx.mine()
      : target === undefined
        ? new Set<string>()
        : playersOf(ctx.db, target)
    const mine = myGroupIds(ctx)
    const theirs = new Set<GroupId>(
      ctx
        .memberships()
        .filter((row) => selves.has(row.playerId))
        .map((row) => row.groupId),
    )
    const served =
      target === undefined
        ? { groups: [], peladas: [], championships: [] }
        : servedCareer(ctx, { actor: target, selves }, (groupId) =>
            own
              ? mine.has(groupId)
                ? 'whole'
                : 'outside'
              : mine.has(groupId) && theirs.has(groupId)
                ? 'whole'
                : undefined,
          )
    const who = PlayerId.parse(own ? actor : (input.playerId ?? actor))
    const zones = groupZones(ctx)
    /* Each day on its own calendar (a pelada's group's, a game's championship's), unless one is asked. */
    function dayOf(at: string, own: string): string {
      return calendarDay(Date.parse(at), input.zone ?? own)
    }
    function inCut(groupId: GroupId, at: string | undefined, own: string): boolean {
      if (input.groupId !== undefined && groupId !== input.groupId) return false
      if (input.from === undefined && input.to === undefined) return true
      if (at === undefined) return false
      const day = dayOf(at, own)
      return (
        (input.from === undefined || day >= input.from) &&
        (input.to === undefined || day <= input.to)
      )
    }

    /* The whole career: which groups, how many days in each, which years. */
    const wholeInput = careerOutsideInput(served, who)
    const wholeStats = groupStats({ ...wholeInput, detail: 'players' })
    const wholeRow = wholeStats.players.get(who)
    const competitionGroup = new Map<string, GroupId>(
      served.championships.map((entry) => [entry.competitionId, entry.groupId]),
    )
    const daysIn = new Map<GroupId, number>()
    const years = new Set<number>()
    for (const day of wholeStats.days) {
      if (wholeRow?.occasions.has(occasionKey(day.occasion)) !== true) continue
      const groupId =
        day.occasion.kind === 'session'
          ? day.session?.groupId
          : competitionGroup.get(day.occasion.competitionId)
      if (day.startsAt !== null) {
        const own = day.timeZone ?? (groupId === undefined ? defaultTimeZone : zones(groupId))
        years.add(Number(dayOf(day.startsAt, own).slice(0, 4)))
      }
      if (groupId !== undefined) daysIn.set(groupId, (daysIn.get(groupId) ?? 0) + 1)
    }
    const groups = served.groups
      .filter((label) => daysIn.has(label.groupId))
      .map((label) => ({
        groupId: label.groupId,
        name: label.name,
        ...(label.icon === undefined ? {} : { icon: label.icon }),
        ...(label.colour === undefined ? {} : { colour: label.colour }),
        timeZone: zones(label.groupId),
        days: daysIn.get(label.groupId) ?? 0,
        outside: !mine.has(label.groupId),
        ...(label.joinedAt === undefined ? {} : { joinedAt: label.joinedAt }),
        ...(label.leftAt === undefined ? {} : { leftAt: label.leftAt }),
      }))
      .sort(
        (a, b) => b.days - a.days || (a.groupId < b.groupId ? -1 : a.groupId > b.groupId ? 1 : 0),
      )

    /* The days cut, and their numbers. */
    const peladas = served.peladas.filter((day) =>
      inCut(day.groupId, day.startsAt, zones(day.groupId)),
    )
    const championships = served.championships.flatMap((entry) => {
      const matches = entry.matches.filter((match) =>
        inCut(entry.groupId, match.startedAt ?? match.scheduledAt ?? match.endedAt, entry.timeZone),
      )
      return matches.length === 0 ? [] : [{ ...entry, matches }]
    })
    const cut = { groups: served.groups, peladas, championships }
    const row = groupStats({ ...careerOutsideInput(cut, who), detail: 'players' }).players.get(who)
    return {
      groups,
      years: [...years].sort((a, b) => b - a),
      everPlayed: wholeRow !== undefined,
      ...(row === undefined ? {} : { numbers: numbersOf(row) }),
      peladas,
      championships,
    }
  },

  seriesCompetitions(ctx, input) {
    signedIn(ctx)
    const series = ctx.rows('series').find((row) => row.id === input.seriesId)
    if (series === undefined) return refuse('notFound', 'No such league')
    /* A group's league is its members' alone, as its core is. */
    if (series.groupId !== undefined) groupFor(ctx, series.groupId)
    return {
      series,
      competitions: ctx
        .rows('competitions')
        .filter((row) => row.series?.seriesId === series.id && row.groupId === series.groupId),
    }
  },

  seriesTable(ctx, input) {
    const { group } = groupFor(ctx, input.groupId)
    const series = ctx
      .rows('series')
      .find((row) => row.id === input.seriesId && row.groupId === group.id)
    if (series === undefined) return refuse('notFound', 'No such league in this group')
    const competitions = ctx
      .rows('competitions')
      .filter((row) => row.series?.seriesId === series.id && row.groupId === group.id)
    const ids = new Set<string>(competitions.map((row) => row.id))
    const matches = ctx
      .rows('matches')
      .filter((row) => row.context.kind === 'competition' && ids.has(row.context.competitionId))
    const rulings = ctx.rows('rulings').filter((row) => ids.has(row.competitionId))
    const seasons = leagueSeasons(
      series.id,
      competitions,
      matches,
      eventsOf(ctx, new Set<string>(matches.map((row) => row.id))),
      rulings,
    )
    const latest = seasons[0]
    const proposal = latest === undefined ? undefined : nextSeason(series, latest.divisions)
    return {
      seriesId: series.id,
      groupId: group.id,
      movement: series.movement,
      seasons: seasons.map(({ season, divisions }) => ({
        season,
        divisions: divisions.map(({ competition, view }) => {
          const ranking = competition.status === 'finished' ? finalRanking(view) : undefined
          return {
            competitionId: competition.id,
            division: competition.series?.division ?? 1,
            status: competition.status,
            ...(view.champion === undefined ? {} : { champion: view.champion }),
            ...(ranking === undefined ? {} : { ranking }),
          }
        }),
      })),
      ...(latest === undefined || proposal === undefined
        ? {}
        : { next: { season: latest.season + 1, divisions: proposal } }),
    }
  },

  addressFree(ctx, input) {
    signedIn(ctx)
    /* Deleted rows count too, as the handler counts them: their addresses may come back with them. */
    const inUse = slugsInUseOf(
      [...ctx.db.rows('competitions'), ...ctx.db.rows('sessions')],
      input.owner,
    )
    const problem = slugProblem(normalSlug(input.address), inUse)
    return problem === undefined ? { free: true } : { free: false, problem }
  },
}

/** A player's row of the statistics as a career's numbers: its counts, nothing of its days. */
function numbersOf(row: PlayerStats): QueryResult<'career'>['numbers'] {
  return {
    days: row.days,
    games: row.games,
    won: row.won,
    drawn: row.drawn,
    lost: row.lost,
    points: row.points,
    goals: row.goals,
    goalsInGames: row.goalsInGames,
    assists: row.assists,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    cleanGames: row.cleanGames,
    keeperGames: row.keeperGames,
    cleanSheets: row.cleanSheets,
    conceded: row.conceded,
    yellow: row.yellow,
    red: row.red,
    crowns: row.crowns,
    bestGoals: row.bestGoals,
    bestRun: row.bestRun,
    currentRun: row.currentRun,
    hatTricks: row.hatTricks,
    sessions: row.sessions,
    competitions: row.competitions,
    minutes: row.minutes,
    timedGames: row.timedGames,
    goalsTimed: row.goalsTimed,
    assistsTimed: row.assistsTimed,
    goalsAgainstTimed: row.goalsAgainstTimed,
  }
}

type ServedCareer = QueryResult<'careerOutside'>

/**
 * A person's days as `careerOutside` serves them, for the groups `reach`
 * names: theirs now read whole, the others by `careerOutside`'s rule (up to
 * the day they left, then the days they played). Only their own lines, per
 * Player of theirs; never anyone else's id.
 */
/** Each player's balance in a group's caixa (positive: owes), as the caixa projects it. */
function groupBalances(ctx: Context, groupId: GroupId): Map<PlayerId, Centavos> {
  return balances(ctx.rows('ledger').filter((entry) => entry.groupId === groupId))
}

/**
 * How many days a Player played in its group, as a career counts them
 * (`career`): days with a game of theirs or a goal in the day's tally. The
 * figure the person reads before taking it is the one their career shows after.
 */
function daysPlayedIn(ctx: Context, groupId: GroupId, playerId: PlayerId): number {
  const served = servedCareer(ctx, { actor: playerId, selves: new Set([playerId]) }, (id) =>
    id === groupId ? 'whole' : undefined,
  )
  const stats = groupStats({ ...careerOutsideInput(served, playerId), detail: 'players' })
  const row = stats.players.get(playerId)
  if (row === undefined) return 0
  return stats.days.filter((day) => row.occasions.has(occasionKey(day.occasion))).length
}

/** The four facts a person reads of a Player offered to them (`LinkOfferSummary`). */
function offerSummary(ctx: Context, playerId: string): LinkOfferSummary | undefined {
  const player = ctx.db.get('players', playerId)
  const groupId = player?.groupId
  if (player === undefined || groupId === undefined) return undefined
  const group = ctx.rows('groups').find((row) => row.id === groupId)
  if (group === undefined) return undefined
  return {
    groupId: group.id,
    groupName: group.name,
    name: displayName(player),
    days: daysPlayedIn(ctx, group.id, player.id),
    balance: groupBalances(ctx, group.id).get(player.id) ?? centavos(0),
  }
}

function servedCareer(
  ctx: Context,
  /** Whose career: every Player of theirs, and how departures are found. */
  of: { actor: Actor; selves: ReadonlySet<string> },
  /** How each group is read: whole (theirs now), outside (left, or played as a guest), or not at all. */
  reach: (groupId: GroupId) => 'whole' | 'outside' | undefined,
): ServedCareer {
  const actor = of.actor
  function names(_ctx: Context, playerId: string): boolean {
    return of.selves.has(playerId)
  }
  const groups = new Map(ctx.rows('groups').map((group) => [group.id, group]))
  function outside(groupId: GroupId | undefined): groupId is GroupId {
    return groupId !== undefined && groups.has(groupId) && reach(groupId) === 'outside'
  }
  function whole(groupId: GroupId | undefined): boolean {
    return groupId !== undefined && groups.has(groupId) && reach(groupId) === 'whole'
  }

  /*
   * The groups they left. Left more than once (removed, added again, removed
   * again): one stretch, from the first day they joined to the end of the
   * latest. A group they are in again is theirs to read whole: not here.
   */
  type Stretch = { joinedAt: Instant; lastJoined: Instant; leftAt: Instant | undefined }
  const left = new Map<GroupId, Stretch>()
  for (const row of departuresOf(ctx.db, actor)) {
    if (!outside(row.groupId)) continue
    const known = left.get(row.groupId)
    const latest = known === undefined || row.joinedAt >= known.lastJoined
    left.set(row.groupId, {
      joinedAt:
        known === undefined || row.joinedAt < known.joinedAt ? row.joinedAt : known.joinedAt,
      lastJoined: latest ? row.joinedAt : known.lastJoined,
      leftAt: latest ? row.leftAt : known.leftAt,
    })
  }

  const sessions = ctx
    .rows('sessions')
    .filter((row) => row.status === 'finished' && (outside(row.groupId) || whole(row.groupId)))
  const sessionById = new Map(sessions.map((row) => [row.id, row]))
  const answered = ctx.rows('attendances').filter((row) => names(ctx, row.playerId))
  const answeredIds = new Set<string>(answered.map((row) => row.sessionId))
  /* A departure with no `leftAt` ends on their last answered day there (`ArchivedMembership`). */
  const lastAnswered = new Map<GroupId, Instant>()
  for (const row of answered) {
    const session = sessionById.get(row.sessionId)
    if (!session) continue
    const last = lastAnswered.get(session.groupId)
    if (last === undefined || session.startsAt > last) {
      lastAnswered.set(session.groupId, session.startsAt)
    }
  }
  function before(groupId: GroupId, at: string | undefined): boolean {
    const stretch = left.get(groupId)
    const end = stretch?.leftAt ?? lastAnswered.get(groupId)
    return stretch !== undefined && end !== undefined && at !== undefined && at <= end
  }

  const finished = ctx.rows('matches').filter((row) => row.status === 'finished')
  /* Matches a lineup names them in: theirs, whenever and wherever. */
  const named = new Set<string>(
    finished
      .filter((match) => {
        const worn = match.context.sides
        return (
          worn !== undefined &&
          [...squadOf(worn.home.lineup), ...squadOf(worn.away.lineup)].some((id) => names(ctx, id))
        )
      })
      .map((match) => match.id),
  )
  const namedSessions = new Set<string>()
  const namedCompetitions = new Set<string>()
  for (const match of finished) {
    if (!named.has(match.id)) continue
    if (match.context.kind === 'session') namedSessions.add(match.context.sessionId)
    else namedCompetitions.add(match.context.competitionId)
  }
  /* A group of theirs is read whole: the statistics keep the days they played. */
  const ownSessions = sessions.filter(
    (row) =>
      whole(row.groupId) ||
      answeredIds.has(row.id) ||
      namedSessions.has(row.id) ||
      before(row.groupId, row.startsAt),
  )
  const ownCompetitions = ctx
    .rows('competitions')
    .filter(
      (row) =>
        whole(row.groupId) ||
        (outside(row.groupId) &&
          (namedCompetitions.has(row.id) ||
            left.has(row.groupId) ||
            row.teams.some((team) => teamRoster(team).some((id) => names(ctx, id))))),
    )
  const sessionIds = new Set<string>(ownSessions.map((row) => row.id))
  const competitionGroup = new Map<string, GroupId | undefined>(
    ownCompetitions.map((row) => [row.id, row.groupId]),
  )
  const matches = finished.filter((match) => {
    if (match.context.kind === 'session') return sessionIds.has(match.context.sessionId)
    if (!competitionGroup.has(match.context.competitionId)) return false
    const groupId = competitionGroup.get(match.context.competitionId)
    const at = match.startedAt ?? match.scheduledAt ?? match.endedAt
    return named.has(match.id) || whole(groupId) || (groupId !== undefined && before(groupId, at))
  })
  const attendances = ctx.rows('attendances').filter((row) => sessionIds.has(row.sessionId))
  const polls = ctx.rows('polls').filter((row) => sessionIds.has(row.sessionId))
  const input = {
    sessions: ownSessions,
    competitions: ownCompetitions,
    matches,
    eventsByMatch: eventsOf(ctx, new Set<string>(matches.map((row) => row.id))),
    tallies: currentTallies(ctx.rows('tallies').filter((row) => sessionIds.has(row.sessionId))),
    attendances,
    polls,
    detail: 'players' as const,
  }
  /* Each group outside names them by its own Player of theirs: one history per Player, joined. */
  const stats = groupStats(input).players
  const days = [...of.selves].flatMap((id) => playerHistory(input, stats.get(id as PlayerId)))

  /* Presence as the statistics read it: once the pass is done, an "in" not marked absent. */
  const passDone = new Set<string>(
    attendances.filter((row) => row.present !== null).map((row) => row.sessionId),
  )
  const present = new Set<string>(
    attendances
      .filter(
        (row) =>
          names(ctx, row.playerId) &&
          passDone.has(row.sessionId) &&
          row.answer === 'in' &&
          row.present !== false,
      )
      .map((row) => row.sessionId),
  )
  function won(sessionId: string, kind: 'bestPlayer' | 'bestGoal'): number {
    return polls.filter((poll) => {
      const winner = pollWinner(poll)
      return (
        poll.sessionId === sessionId && poll.kind === kind && winner !== null && names(ctx, winner)
      )
    }).length
  }

  const peladas: ServedCareer['peladas'] = []
  const championships = new Map<string, ServedCareer['championships'][number]>()
  for (const day of days) {
    const served = servedOf(day.matches)
    if (day.session) {
      const session = day.session
      peladas.push({
        sessionId: session.id,
        groupId: session.groupId,
        startsAt: session.startsAt,
        ...(session.name === undefined ? {} : { name: session.name }),
        venueId: session.venueId,
        playersPerTeam: session.playersPerTeam,
        matchMinutes: session.matchMinutes,
        present: present.has(session.id),
        dayGoals: day.totals.goals,
        crowns: won(session.id, 'bestPlayer'),
        bestGoals: won(session.id, 'bestGoal'),
        matches: served,
        dayMatches: day.dayMatches,
      })
      continue
    }
    const competition = day.competition
    if (competition?.groupId === undefined) continue
    const entry = championships.get(competition.id) ?? {
      competitionId: competition.id,
      groupId: competition.groupId,
      name: competition.name,
      timeZone: competitionTimeZone(competition),
      matches: [],
      days: [],
    }
    championships.set(competition.id, entry)
    if (day.occasion.kind === 'competition') {
      entry.days?.push({
        day: day.occasion.day,
        startsAt: day.startsAt === null ? null : Instant.parse(day.startsAt),
        dayMatches: day.dayMatches,
      })
    }
    for (const match of served) {
      const context = day.matches.find((line) => line.match.id === match.matchId)?.match.context
      if (context?.kind !== 'competition') continue
      entry.matches.push({ ...match, stageId: context.stageId, round: context.round })
    }
  }

  /* Name and look only: no picture, which is the group's file. */
  const shown = new Set<GroupId>([
    ...left.keys(),
    ...peladas.map((day) => day.groupId),
    ...[...championships.values()].map((entry) => entry.groupId),
  ])
  const labels = [...shown].flatMap((groupId) => {
    const group = groups.get(groupId)
    if (!group) return []
    const stretch = left.get(groupId)
    return [
      {
        groupId: group.id,
        name: group.name,
        ...(group.icon === undefined ? {} : { icon: group.icon }),
        ...(group.colour === undefined ? {} : { colour: group.colour }),
        ...(stretch === undefined ? {} : { joinedAt: stretch.joinedAt }),
        ...(stretch?.leftAt === undefined ? {} : { leftAt: stretch.leftAt }),
      },
    ]
  })
  return { groups: labels, peladas, championships: [...championships.values()] }
}

/**
 * A day's matches of one person's history, field by field: one entry per
 * match (two lines are one person in goal for both sides), its score and
 * labels, and what they did. Never a lineup, a scorer or anyone's id.
 */
function servedOf(lines: readonly PlayerMatch[]): ServedMatch[] {
  const byMatch = new Map<MatchId, PlayerMatch[]>()
  for (const line of lines) {
    const known = byMatch.get(line.match.id)
    if (known) known.push(line)
    else byMatch.set(line.match.id, [line])
  }
  return [...byMatch.values()].flatMap((group) => {
    const [first] = group
    if (first === undefined) return []
    const { match } = first
    function label(side: 'home' | 'away') {
      const team = first?.teams[side]
      return {
        ...(team?.name === undefined ? {} : { name: team.name }),
        ...(team?.ordinal === undefined ? {} : { ordinal: team.ordinal }),
        ...(team?.colours === undefined ? {} : { colours: team.colours }),
      }
    }
    const lineups = group.flatMap((line) =>
      line.result === null || line.side === undefined
        ? []
        : [{ side: line.side, keeper: line.keeper }],
    )
    return [
      {
        matchId: match.id,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        ...(match.scheduledAt === undefined ? {} : { scheduledAt: match.scheduledAt }),
        ...(match.startedAt === undefined ? {} : { startedAt: match.startedAt }),
        ...(match.endedAt === undefined ? {} : { endedAt: match.endedAt }),
        home: label('home'),
        away: label('away'),
        score: { home: first.score.home, away: first.score.away },
        lineups,
        ...(lineups.length === 0 && first.side !== undefined ? { loggedSide: first.side } : {}),
        goals: first.goals,
        assists: first.assists,
        ownGoals: first.ownGoals,
        cards: { ...first.cards },
      },
    ]
  })
}

export type QueryResponse =
  | { status: 200; body: { result: unknown } }
  | { status: 400 | 401 | 403 | 404 | 409 | 429; body: ApiError }

const statusOf: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409 | 429> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  simulated: 403,
  unavailable: 403,
  // Only the real API counts requests (`apps/api/src/limit.ts`).
  limited: 429,
}

function refusal(code: ApiErrorCode, message: string): QueryResponse {
  return { status: statusOf[code], body: { error: { code, message } } }
}

function isQuery(name: string): name is OwnQueryName {
  return name in resolvers
}

/**
 * Answer one named query for `actorId` (`null`: nobody signed in), at `now`.
 * The answer is parsed by the query's output schema before it leaves, so a
 * field the contract does not name never does.
 */
export function answerQuery(
  store: Db,
  now: Date,
  asked: string,
  input: unknown,
  actorId: string | null,
): QueryResponse {
  /* A page copy is answered as its source (`sourceQuery`). */
  const source = sourceQuery(asked)
  if (!isQuery(source)) return refusal('notFound', `Unknown query: ${asked}`)
  /* Every answer shows a linked Player as its Person (`person-player.ts`). */
  const db = shownView(store)
  const spec = queries[source]
  const parsed = spec.input.safeParse(input ?? {})
  if (!parsed.success) {
    return refusal(
      'invalid',
      parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
        .join('; '),
    )
  }
  const actor = actorFrom(db, actorId)
  if (actorId !== null && actor === undefined) return refusal('unauthenticated', 'Unknown actor')
  if (actor === undefined && !('public' in spec)) {
    return refusal('unauthenticated', 'This query needs a signed-in player')
  }
  const ctx = queryContext(db, now, actor)
  try {
    const resolver = resolvers[source] as (ctx: Context, input: unknown) => unknown
    return { status: 200, body: { result: spec.output.parse(resolver(ctx, parsed.data)) } }
  } catch (error) {
    if (error instanceof Refused) return refusal(error.code, error.message)
    throw error
  }
}

/**
 * The summary of a Player offered by a claim link (`linkOfferOf`), for the
 * API's claim page: the same four facts the invitation's `linkOffer` serves.
 * The caller checked the link's secret; `undefined` for a Player that is
 * not a group's.
 */
export function linkOfferOf(store: Db, now: Date, playerId: string): LinkOfferSummary | undefined {
  const ctx = queryContext(shownView(store), now, undefined)
  return offerSummary(ctx, playerId)
}

/** What a query reads with, over a store already shown as people see it (`shownView`). */
function queryContext(db: Db, now: Date, actor: Actor | undefined): Context {
  const read = new Map<ResourceName, unknown[]>()
  let mine: ReadonlySet<string> | undefined
  let reader: Reader | undefined
  let members: Membership[] | undefined
  let calls: OpenCall[] | undefined
  return {
    db,
    rows<Resource extends ResourceName>(resource: Resource): Row<Resource>[] {
      let rows = read.get(resource)
      if (!rows) {
        /* A poll that keeps its ballots as rows is read with them, as every count expects (C30.11). */
        const held = visibleRows(db, resource)
        /* A call that keeps its applications as rows is read with them, as `calls` is (C30.12). */
        rows =
          resource === 'polls' || resource === 'competitionPolls'
            ? foldPollRows(resource, held, visibleRows(db, 'ballots'))
            : resource === 'openCalls'
              ? foldCallRows(resource, held, visibleRows(db, 'callApplications'))
              : held
        read.set(resource, rows)
      }
      return rows as Row<Resource>[]
    },
    calls() {
      calls ??= heldCalls(db, visibleRows(db, 'openCalls'))
      return calls
    },
    memberships() {
      members ??= visibleMembershipsOf(db)
      return members
    },
    actor,
    mine() {
      mine ??= actor === undefined ? new Set<string>() : playersOf(db, actor)
      return mine
    },
    reader() {
      reader ??=
        actor === undefined
          ? readerFrom({ actor: '', selves: new Set(), members: [], links: [] })
          : readerOf(db, actor)
      return reader
    },
    now: Instant.parse(now.toISOString()),
  }
}

/**
 * Each group's clock (`groupTimeZone`), for answers read across groups: a
 * page that shows another group's pelada or game shows it on that group's
 * clock (C25.16). The zone is no secret of the group's.
 */
function groupZones(ctx: Context): (groupId: GroupId) => string {
  const byId = new Map(ctx.rows('groups').map((group) => [group.id, group]))
  return (groupId) => groupTimeZone(byId.get(groupId))
}
