import {
  Moved,
  heardBy,
  knownToFeed,
  publicChannelAt,
  readerChannels,
  AttachmentId,
  type Player,
  MediaFileId as MediaFileIdSchema,
  MediaFileUpload,
  maxMediaBytes,
  AttachmentUpload,
  PhotoId,
  PhotoUpload,
  maxPhotoBytes,
  mayHavePhoto,
  CommandEnvelope,
  CommandBatch,
  SubjectsRequest,
  type BatchOutcome,
  type SubjectsAnswer,
  maxAttachmentBytes,
  CompetitionId as CompetitionIdSchema,
  Instant,
  LogEntryId,
  MatchId,
  OpenCallId,
  samePlan,
  competitionPlayers,
  can,
  commands,
  sameBoardTeam,
  scopeOf,
  ApiError,
  type ApiErrorCode,
  type Reason,
  reasonOnWire,
  type CommandName,
  type Competition,
  type CompetitionId,
  type CompetitionSettings,
  type CompetitionTeam,
  type LogBody,
  type PlanPart,
  type SettingsPart,
  type Stage,
  type MatchPlan,
  type Match,
  PlayerId,
  type ResourceName,
  type Row,
  type UploadDeclaration,
  type TeamId,
  mayEditVenue,
  type MediaFileOwner,
  isMinorOn,
  deciderOf,
  historyFilterOf,
  isHistoryResource,
  toldResources,
  PersonId,
} from '@repo/domain'
import { admittedProbes, type Probes } from './probes'
import { declaredFacts, type Facts } from './facts'
import { guardStore, type ScopeGuardOptions } from './scope-guard'
import { noteOrganizers } from './organizers'
import { closeDuePolls, hasDuePolls } from './poll-close'
import { z } from 'zod'
import { processedKey, wasApplied, type Db, type DeletionKind } from './db'
import { keyedHidden, namesHidden, visibleRows } from './deletions'
import { memoryFacts } from './memory-facts'
import { memoryProbes } from './memory-probes'
import { answerQuery, type QueryResponse } from './queries'
import {
  answerQueryBySubject,
  contentTagged,
  isTaggedQuery,
  type TaggedQueryResponse,
} from './query-subjects'
import {
  actorFrom,
  isActor,
  membershipsOf,
  namedOutside,
  playerIn,
  playersOf,
  readerOf,
  standingIn,
  type Actor,
} from './standing'
import {
  answerHistoryPage,
  answerSubjects,
  lookupIn,
  mockSubjectReader,
  mockSubjectSource,
  recordingDb,
  wroteFor,
  type SubjectLog,
  type WroteUncut,
} from './subjects'
import {
  actingInCompetition,
  type Context,
  type Handler,
  type OpenAreas,
  Refusal,
  signedIn,
  standingOf,
} from './handlers/shared'
import { mediaHandlers } from './handlers/media'
import { venuesHandlers } from './handlers/venues'
import { groupsHandlers } from './handlers/groups'
import { sessionsHandlers } from './handlers/sessions'
import { matchesHandlers, matchLog } from './handlers/matches'
import { championshipsHandlers, settleCompetition } from './handlers/championships'
import { callsHandlers } from './handlers/calls'
import { trustHandlers } from './handlers/trust'
import { ledgerHandlers } from './handlers/ledger'
export { type OpenAreas } from './handlers/shared'

/*
 * The mock server's behaviour: reads and commands over the store. Its input
 * validation, command authorization (`can()`), entry policy and idempotency
 * are what a real API must have, with rule logic from @repo/domain. Its
 * storage, authentication and read scoping are crude and NOT a reference:
 * docs/architecture.md section 10, "What the mock fakes", lists what the real
 * API must do instead.
 */

/** The player themself, or an organizer of a group they are in. */
function mayEditPlayer(ctx: Context, player: Player): boolean {
  const actor = signedIn(ctx)
  return (
    isActor(ctx.db, actor, player.id) ||
    membershipsOf(ctx.db).some(
      (row) =>
        row.playerId === player.id && can(standingOf(ctx, row.groupId, actor), 'roster.edit'),
    )
  )
}

/** The competition a command's input points at, through a game or directly. */
function competitionsTouched(ctx: Context, input: unknown): CompetitionId[] {
  if (typeof input !== 'object' || input === null) return []
  const ids: CompetitionId[] = []
  if ('competitionId' in input && typeof input.competitionId === 'string') {
    const competition = ctx.db.get('competitions', CompetitionIdSchema.parse(input.competitionId))
    if (competition) ids.push(competition.id)
  }
  if ('matchId' in input && typeof input.matchId === 'string') {
    const match = ctx.db.get('matches', MatchId.parse(input.matchId))
    if (match?.context.kind === 'competition') ids.push(match.context.competitionId)
  }
  /* Accepting a team into a championship can create its games. */
  if ('callId' in input && typeof input.callId === 'string') {
    const call = ctx.db.get('openCalls', OpenCallId.parse(input.callId))
    if (call !== undefined && call.kind !== 'session') ids.push(call.competitionId)
  }
  return ids
}

/* --------------------------------- Discovery -------------------------------- */

/*
 * Person and Player, P2 (docs/design/person-player.md): the helpers of the
 * commands that make, edit, link and join Players.
 */

/**
 * Whether a command mints a person's code (`Context.mintsCodes`): always when
 * it arrives; sent again from the log (a restore's replay), only when the log
 * recorded ids for it. A replay reproduces what the log recorded: a
 * `setPersonCode` logged before the API minted codes (C27.16) took no id and
 * set the code it carries, and keeps that code; one logged since took its ids
 * and mints the same code from them (`playerCodeOfId`).
 */
export function mintsCodesFor(logged?: readonly string[]): boolean {
  return logged === undefined || logged.length > 0
}

/* --------------------------------- Handlers --------------------------------- */

/** The areas spread into `handlers`, the same list: each command must be in exactly one of them. */
type Areas = [
  typeof mediaHandlers,
  typeof venuesHandlers,
  typeof groupsHandlers,
  typeof sessionsHandlers,
  typeof matchesHandlers,
  typeof championshipsHandlers,
  typeof callsHandlers,
  typeof trustHandlers,
  typeof ledgerHandlers,
]

/** The commands of an area, or of any area in a union (`keyof` alone would keep only the common ones). */
type CommandsOf<Area> = Area extends unknown ? keyof Area : never

/** The commands two areas both have: a spread would let the later one win quietly. */
type InTwoAreas<List extends unknown[]> = List extends [infer First, ...infer Rest]
  ? Extract<keyof First, CommandsOf<Rest[number]>> | InTwoAreas<Rest>
  : never

/** Commands an area missing from `Areas` would leave out of it. */
type InNoArea = Exclude<CommandName, CommandsOf<Areas[number]>>

/**
 * Every command's handler, checked: when a command is in two areas or in none,
 * the type also asks for properties naming them, which `handlers` lacks, so it
 * fails to compile and says which.
 */
type AllHandlers = [InTwoAreas<Areas>, InNoArea] extends [never, never]
  ? EveryHandler
  : EveryHandler & { commandsInTwoAreas: InTwoAreas<Areas>; commandsInNoArea: InNoArea }

/** One handler for each command. */
type EveryHandler = { [Name in CommandName]: Handler<Name> }

const handlers: AllHandlers = {
  ...mediaHandlers,
  ...venuesHandlers,
  ...groupsHandlers,
  ...sessionsHandlers,
  ...matchesHandlers,
  ...championshipsHandlers,
  ...callsHandlers,
  ...trustHandlers,
  ...ledgerHandlers,
}

/* --------------------------------- Deleting --------------------------------- */

/** A competition this person organizes. */

/* ---------------------------------- History --------------------------------- */

type Before = {
  competitions: Map<CompetitionId, Competition>
  matches: Map<MatchId, Match>
}

function teamsOfMatch(ctx: Context, matchId: MatchId): TeamId[] {
  const match = ctx.db.get('matches', matchId)
  return match ? [match.homeTeamId, match.awayTeamId] : []
}

function planParts(before: MatchPlan, after: MatchPlan): PlanPart[] {
  const parts: PlanPart[] = []
  if (before.scheduledAt !== after.scheduledAt) parts.push('time')
  if (before.courtId !== after.courtId) parts.push('court')
  if (before.homeTeamId !== after.homeTeamId || before.awayTeamId !== after.awayTeamId) {
    parts.push('pairing')
  }
  if (before.round !== after.round) parts.push('round')
  if (before.postponed !== after.postponed) parts.push('postponed')
  if (before.refereeId !== after.refereeId) parts.push('referee')
  if (!samePlan({ ...before, reinforcements: after.reinforcements }, before)) {
    parts.push('reinforcements')
  }
  return parts
}

function settingsParts(before: CompetitionSettings, after: CompetitionSettings): SettingsPart[] {
  const parts: SettingsPart[] = []
  function differs(key: keyof CompetitionSettings): boolean {
    return JSON.stringify(before[key]) !== JSON.stringify(after[key])
  }
  if (differs('matchMinutes') || differs('restMinutes')) parts.push('timing')
  if (differs('timeZone')) parts.push('timeZone')
  if (differs('discipline')) parts.push('discipline')
  if (differs('registration')) parts.push('registration')
  if (differs('availability')) parts.push('availability')
  if (differs('referees')) parts.push('referees')
  return parts
}

function stageDiff(before: readonly Stage[], after: readonly Stage[]) {
  const was = new Map(before.map((stage) => [stage.id, JSON.stringify(stage)]))
  const now = new Map(after.map((stage) => [stage.id, JSON.stringify(stage)]))
  return {
    added: after.filter((stage) => !was.has(stage.id)).map((stage) => stage.id),
    removed: before.filter((stage) => !now.has(stage.id)).map((stage) => stage.id),
    edited: after
      .filter((stage) => was.has(stage.id) && was.get(stage.id) !== now.get(stage.id))
      .map((stage) => stage.id),
  }
}

function teamDiff(before: readonly CompetitionTeam[], after: readonly CompetitionTeam[]) {
  const was = new Map(before.map((team) => [team.id, team]))
  const now = new Set(after.map((team) => team.id))
  return {
    added: after.filter((team) => !was.has(team.id)).map((team) => team.id),
    removed: before.filter((team) => !now.has(team.id)).map((team) => team.id),
    edited: after
      .filter((team) => {
        const old = was.get(team.id)
        return old !== undefined && !sameBoardTeam(old, team)
      })
      .map((team) => team.id),
  }
}

type Written = { competitionId: CompetitionId; body: LogBody; teams: TeamId[] }

/** The commands that leave a line in a championship's history. */
const historied = [
  'createCompetition',
  'changeCompetitionTeams',
  'changeCompetitionPlayers',
  'scheduleCompetitionMatch',
  'planMatches',
  'recordWalkover',
  'abandonMatch',
  'finishMatch',
  'recordDecider',
  'voidEvent',
  'discardMatch',
  'resetGame',
  'restoreMatch',
  'issueRuling',
  'changeStages',
  'changeCompetitionSettings',
  'setCompetitionDates',
  'startSeason',
  /* Through a call, a team or a player joins a championship. */
  'decideApplication',
  'answerInvitation',
  /* A shoot-out leaves a result line once it is decided. */
  'recordShootout',
  'recordKick',
  'amendKick',
] as const satisfies readonly CommandName[]
type Historied = (typeof historied)[number]

function isHistoried(name: CommandName): name is Historied {
  return historied.some((entry) => entry === name)
}

/** The history a command leaves, read from its input and from what it changed. */
function historyOf(name: Historied, ctx: Context, data: unknown, before: Before): Written[] {
  function matchEntry(matchId: MatchId, body: LogBody): Written[] {
    const match = ctx.db.get('matches', matchId)
    if (match?.context.kind !== 'competition') return []
    return [{ competitionId: match.context.competitionId, body, teams: teamsOfMatch(ctx, matchId) }]
  }
  /** The teams a command added, removed or changed, as one line; none if nothing moved. */
  function teamsEntry(competitionId: CompetitionId): Written[] {
    const after = ctx.db.get('competitions', competitionId)
    const old = before.competitions.get(competitionId)
    if (!after || !old) return []
    const diff = teamDiff(old.teams, after.teams)
    const teams = [...diff.added, ...diff.removed, ...diff.edited]
    return teams.length === 0 ? [] : [{ competitionId, body: { kind: 'teams', ...diff }, teams }]
  }
  const input = commands[name].input.parse(data)
  switch (name) {
    case 'createCompetition': {
      const { competitionId } = commands.createCompetition.input.parse(input)
      return [{ competitionId, body: { kind: 'created' }, teams: [] }]
    }
    case 'changeCompetitionTeams': {
      const { competitionId } = commands.changeCompetitionTeams.input.parse(input)
      return teamsEntry(competitionId)
    }
    case 'changeCompetitionPlayers': {
      const { competitionId } = commands.changeCompetitionPlayers.input.parse(input)
      const after = ctx.db.get('competitions', competitionId)
      const old = before.competitions.get(competitionId)
      if (!after || !old) return []
      const was = new Set(competitionPlayers(old))
      const now = new Set(competitionPlayers(after))
      const added = [...now].filter((id) => !was.has(id))
      const removed = [...was].filter((id) => !now.has(id))
      return added.length + removed.length === 0
        ? []
        : [{ competitionId, body: { kind: 'players', added, removed }, teams: [] }]
    }
    case 'decideApplication':
    case 'answerInvitation': {
      /* A session call, or a refusal, changes no championship and leaves no line. */
      const { callId } = z.object({ callId: OpenCallId }).parse(input)
      const call = ctx.db.get('openCalls', callId)
      return call === undefined || call.kind === 'session' ? [] : teamsEntry(call.competitionId)
    }
    case 'scheduleCompetitionMatch': {
      const { matchId } = commands.scheduleCompetitionMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'gameAdded', matchId })
    }
    case 'planMatches': {
      const { competitionId, changes } = commands.planMatches.input.parse(input)
      const parts = changes.flatMap((change) => {
        const touched = planParts(change.before, change.after)
        return touched.length === 0 ? [] : [{ matchId: change.matchId, parts: touched }]
      })
      if (parts.length === 0) return []
      const teams = changes.flatMap((change) => [
        change.before.homeTeamId,
        change.before.awayTeamId,
        change.after.homeTeamId,
        change.after.awayTeamId,
      ])
      return [
        { competitionId, body: { kind: 'planned', changes: parts }, teams: [...new Set(teams)] },
      ]
    }
    case 'recordWalkover': {
      const { matchId, absent } = commands.recordWalkover.input.parse(input)
      return matchEntry(matchId, { kind: 'walkover', matchId, absent })
    }
    case 'abandonMatch': {
      const { matchId, decision } = commands.abandonMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'abandoned', matchId, decision })
    }
    case 'finishMatch': {
      /* Sent again once over, it changes nothing and says nothing new. */
      const { matchId } = commands.finishMatch.input.parse(input)
      if (before.matches.get(matchId)?.status === 'finished') return []
      return matchEntry(matchId, { kind: 'result', matchId })
    }
    case 'recordDecider': {
      const { matchId } = commands.recordDecider.input.pick({ matchId: true }).parse(input)
      return matchEntry(matchId, { kind: 'result', matchId })
    }
    case 'recordShootout':
    case 'recordKick':
    case 'amendKick': {
      /* Only once the shoot-out is decided: a kick that decides nothing leaves no line. */
      const { matchId } = z.object({ matchId: MatchId }).parse(input)
      const match = ctx.db.get('matches', matchId)
      if (!match) return []
      const decider = deciderOf(match, matchLog(ctx, matchId))
      return decider?.kind === 'shootout' && decider.winner !== undefined
        ? matchEntry(matchId, { kind: 'result', matchId })
        : []
    }
    case 'voidEvent': {
      const { matchId } = commands.voidEvent.input.parse(input)
      return matchEntry(matchId, { kind: 'voided', matchId })
    }
    case 'resetGame': {
      /* Every line taken back at once: one "voided" line in the history. */
      const { matchId } = commands.resetGame.input.parse(input)
      return matchEntry(matchId, { kind: 'voided', matchId })
    }
    case 'discardMatch': {
      const { matchId } = commands.discardMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'discarded', matchId })
    }
    case 'restoreMatch': {
      const { matchId } = commands.restoreMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'restored', matchId })
    }
    case 'issueRuling': {
      const { competitionId, rulingId, body } = commands.issueRuling.input.parse(input)
      const teams = body.kind === 'lots' ? body.order : body.kind === 'void' ? [] : [body.teamId]
      return [{ competitionId, body: { kind: 'ruling', rulingId, body }, teams }]
    }
    case 'changeStages': {
      const { competitionId, before: old, after } = commands.changeStages.input.parse(input)
      return [{ competitionId, body: { kind: 'stages', ...stageDiff(old, after) }, teams: [] }]
    }
    case 'changeCompetitionSettings': {
      const parsed = commands.changeCompetitionSettings.input.parse(input)
      const parts = settingsParts(parsed.before, parsed.after)
      if (parts.length === 0) return []
      return [{ competitionId: parsed.competitionId, body: { kind: 'settings', parts }, teams: [] }]
    }
    case 'setCompetitionDates': {
      /* Only the games it took the date from: the dates themselves are not history. */
      const { competitionId, unschedule } = commands.setCompetitionDates.input.parse(input)
      if (unschedule.length === 0) return []
      const changes = unschedule.map((matchId) => ({ matchId, parts: ['time' as const] }))
      const teams = unschedule.flatMap((matchId) => teamsOfMatch(ctx, matchId))
      /* A line holds 200 games, as one `planMatches` does. */
      return Array.from({ length: Math.ceil(changes.length / 200) }, (_, index) => ({
        competitionId,
        body: { kind: 'planned' as const, changes: changes.slice(index * 200, index * 200 + 200) },
        teams: [...new Set(teams)],
      }))
    }
    case 'startSeason': {
      const { seriesId, season, divisions } = commands.startSeason.input.parse(input)
      return divisions.map(({ competitionId }) => ({
        competitionId,
        body: { kind: 'season', seriesId, season },
        teams: [],
      }))
    }
  }
}

function writeHistory(name: CommandName, ctx: Context, data: unknown, before: Before): boolean {
  if (!isHistoried(name)) return false
  const entries = historyOf(name, ctx, data, before)
  for (const entry of entries) {
    ctx.db.put('competitionLog', {
      id: LogEntryId.parse(ctx.newId()),
      competitionId: entry.competitionId,
      at: ctx.now,
      by: actingInCompetition(ctx, entry.competitionId),
      body: entry.body,
      teams: entry.teams,
    })
  }
  return entries.length > 0
}

/* --------------------------------- Transport -------------------------------- */

export type ApiResponse =
  | { status: 200; body: { rows: unknown[] } }
  | { status: 204 }
  | { status: 400 | 401 | 403 | 404 | 409 | 429; body: ApiError }

/** An answer of the subject reads: its body, or a refusal. */
export type BodyResponse<Body> =
  { status: 200; body: Body } | { status: 400 | 401 | 403 | 404 | 409 | 429; body: ApiError }

function refused<Body>(code: ApiErrorCode, message: string): BodyResponse<Body> {
  return { status: statusOf[code], body: { error: { code, message } } }
}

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

/** A refusal's answer; a conflict always says why (C30.8). */
function refusal(code: 'conflict', message: string, reason: Reason): ApiResponse
function refusal(code: Exclude<ApiErrorCode, 'conflict'>, message: string): ApiResponse
function refusal(code: ApiErrorCode, message: string, reason?: Reason): ApiResponse {
  return refusalOf(code, message, reason)
}

/** The answer to a `Refusal` thrown by a handler: `refuse` already held a conflict to its reason. */
function refusalOf(code: ApiErrorCode, message: string, reason?: Reason): ApiResponse {
  const error = { code, message, ...(reason === undefined ? {} : { reason: reasonOnWire(reason) }) }
  return { status: statusOf[code], body: { error } }
}

/** Why someone may not upload a file for this owner, if they may not. */
function mayUpload(db: Db, owner: MediaFileOwner, actor: Actor): ApiResponse | undefined {
  if (owner.kind === 'group') {
    if (!db.get('groups', owner.groupId)) return refusal('notFound', 'Group not found')
    return can(standingIn(db, owner.groupId, actor), 'media.add')
      ? undefined
      : refusal('forbidden', 'Not allowed: media.add')
  }
  const venue = db.get('venues', owner.venueId)
  if (!venue) return refusal('notFound', 'Venue not found')
  const mine = playersOf(db, actor)
  const adminOf = membershipsOf(db)
    .filter((row) => mine.has(row.playerId) && row.role === 'admin')
    .flatMap((row) => db.get('groups', row.groupId) ?? [])
  const person = PersonId.parse(namedOutside(actor))
  const managerOf = db.rows('clubs').filter((club) => club.managers.includes(person))
  return mayEditVenue(venue, person, adminOf, managerOf)
    ? undefined
    : refusal('forbidden', 'Not allowed: venue.edit')
}

function isCommand(name: string): name is CommandName {
  return name in commands
}

/** The commands that take a tombstone away, which name what is out of sight on purpose. */
const restores: ReadonlySet<CommandName> = new Set([
  'restoreSession',
  'restoreCompetition',
  'restoreGroup',
  'restoreVenue',
])

/**
 * The command's context with its store watched against what it declares it
 * reads (`commandScopes`), when the backend was asked to watch. The cast is
 * sound for the same reason as `run`'s: `name` selected the schema that
 * produced `data`.
 */
function watched(name: CommandName, ctx: Context, data: unknown): Context {
  if (ctx.guard === undefined) return ctx
  const selves = new Set<string>(ctx.actor === undefined ? [] : playersOf(ctx.db, ctx.actor))
  if (ctx.actor !== undefined) selves.add(ctx.actor)
  const ask = scopeOf(name, data as never)
  const guarded = guardStore(ctx.db, name, ask, data, selves, ctx.guard)
  /* The probes read the store unwatched, and what they return is read by key. */
  const probes = admittedProbes(ctx.probes ?? memoryProbes(ctx.db), guarded.admit)
  /* A fact is an answer, never rows: nothing is admitted, the ask is told. */
  const facts = declaredFacts(ctx.facts ?? memoryFacts(ctx.db), guarded.asked)
  return { ...ctx, db: guarded.store, probes, facts }
}

/** The resource each kind of tombstone marks. */
const tombstoned: Record<DeletionKind, ResourceName> = {
  session: 'sessions',
  competition: 'competitions',
  group: 'groups',
  venue: 'venues',
  teamDraft: 'teamDrafts',
}

/** `db`, noting each resource whose rows a command puts, removes or marks deleted. */
function notingWrites(db: Db, written: Set<ResourceName>): Db {
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property === 'put') {
        return (name: ResourceName, row: Row<ResourceName>) => {
          written.add(name)
          target.put(name, row)
        }
      }
      if (property === 'remove') {
        return (name: ResourceName, key: string) => {
          written.add(name)
          target.remove(name, key)
        }
      }
      if (property === 'markDeleted') {
        return (deletion: Parameters<Db['markDeleted']>[0]) => {
          written.add(tombstoned[deletion.kind])
          target.markDeleted(deletion)
        }
      }
      if (property === 'unmarkDeleted') {
        return (kind: DeletionKind, id: string) => {
          written.add(tombstoned[kind])
          target.unmarkDeleted(kind, id)
        }
      }
      return Reflect.get(target, property, receiver) as unknown
    },
  })
}

/**
 * `db`, telling `touched` the group of each Player row written or removed,
 * and each group written that was not there before.
 */
function notingPlayers(db: Db, touched: { players: Set<string>; created: Set<string> }): Db {
  function note(row: { groupId?: string | undefined } | undefined): void {
    if (row?.groupId !== undefined) touched.players.add(row.groupId)
  }
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property === 'put') {
        return (name: ResourceName, row: Row<ResourceName>) => {
          if (name === 'players') note(row as Row<'players'>)
          if (name === 'groups') {
            const { id } = row as Row<'groups'>
            if (target.get('groups', id) === undefined) touched.created.add(id)
          }
          target.put(name, row)
        }
      }
      if (property === 'remove') {
        return (name: ResourceName, key: string) => {
          if (name === 'players') note(target.get('players', key))
          target.remove(name, key)
        }
      }
      return Reflect.get(target, property, receiver) as unknown
    },
  })
}

function matchAsked(ctx: Context, data: unknown): [MatchId, Match][] {
  const asked = z.object({ matchId: MatchId }).safeParse(data)
  if (!asked.success) return []
  const row = ctx.db.get('matches', asked.data.matchId)
  return row ? [[asked.data.matchId, row]] : []
}

/**
 * Run one validated command, then bring every championship it touched up to
 * date. Returns the resources it wrote. The handler cast is sound: `name`
 * selected the schema that produced `data`, and it selects the matching
 * handler here.
 */
function run(name: CommandName, given: Context, data: unknown): ResourceName[] {
  const written = new Set<ResourceName>()
  const watching = watched(name, given, data)
  const ctx = { ...watching, db: notingWrites(watching.db, written) }
  const competitions = competitionsTouched(ctx, data)
  const before: Before = {
    competitions: new Map(
      competitions.flatMap((id) => {
        const row = ctx.db.get('competitions', id)
        return row ? [[id, row] as const] : []
      }),
    ),
    /* The match a command names, as it was: whether it changed decides its history line. */
    matches: new Map(matchAsked(ctx, data)),
  }
  const handler = handlers[name] as (ctx: Context, input: unknown) => void
  const touched = { players: new Set<string>(), created: new Set<string>() }
  handler({ ...ctx, db: notingPlayers(ctx.db, touched), command: name }, data)
  /*
   * Every role starts or ends on a Player row: the groups whose Players it
   * wrote note their organizers, and a group it created starts its log.
   */
  if (ctx.open.voiceCount) {
    for (const groupId of new Set([...touched.players, ...touched.created])) {
      noteOrganizers(ctx.db, groupId, ctx.now, touched.created.has(groupId))
    }
  }
  for (const id of new Set([...competitions, ...competitionsTouched(ctx, data)])) {
    settleCompetition(ctx, id)
  }
  writeHistory(name, ctx, data, before)
  return [...written]
}

export type MockBackend = {
  /**
   * Close the polls past their deadline, and the awards' votes of their
   * championships past their days (`closeDuePolls`), in the groups the
   * reader belongs to, as the server does before answering: the mock's HTTP
   * layer calls it on each request. Nobody signed in, or a reader in no group,
   * closes nothing. Returns how many it closed.
   */
  closeDuePolls: (actorId: string | null) => number
  /** `POST /api/v1/commands/{name}` */
  execute: (name: string, body: unknown, actorId: string | null) => ApiResponse
  /** `POST /api/v1/queries/{name}`: a named query, scoped to its caller (`queries.ts`). */
  query: (name: string, input: unknown, actorId: string | null) => QueryResponse
  /**
   * The same, for a device that may hold the answer: a query that names its
   * subjects carries an `ETag`, and `ifNoneMatch` naming it answers `304`
   * (`query-subjects.ts`). The mock computes the answer from its whole store.
   */
  taggedQuery: (
    name: string,
    input: unknown,
    actorId: string | null,
    ifNoneMatch: string | null,
  ) => Promise<TaggedQueryResponse>
  /** `PUT /api/v1/files/{id}` */
  upload: (
    file: {
      id: string
      groupId: string | null
      name: string | null
      contentType: string | null
      bytes: ArrayBuffer
    },
    actorId: string | null,
  ) => Promise<ApiResponse>
  /** `GET /api/v1/files/{id}` */
  download: (id: string) => Promise<StoredFile | undefined>
  /** `PUT /api/v1/photos/{id}` */
  uploadPhoto: (
    photo: {
      id: string
      playerId: string | null
      contentType: string | null
      bytes: ArrayBuffer
    },
    actorId: string | null,
  ) => Promise<ApiResponse>
  /** `GET /api/v1/photos/{id}`. Photos and files share one store: their ids never collide. */
  downloadPhoto: (id: string) => Promise<StoredFile | undefined>
  /**
   * `POST /api/v1/photos/{id}/copy`: another group's picture of a Player,
   * copied as a new photo `id` of the Player `playerId` about to be started
   * from it (`addPlayers` `from`), its bytes copied in `files`. Idempotent on
   * the id, like an upload.
   */
  copyPhoto: (copy: PhotoCopy, actorId: string | null) => Promise<ApiResponse>
  /**
   * The checks of a copy, writing nothing: the photo whose bytes to copy, a
   * repeat, or why not. For the API's file store, which copies the bytes
   * itself and then asks `recordPhotoCopy`.
   */
  admitPhotoCopy: (
    copy: PhotoCopy,
    actorId: string | null,
  ) => { refused: ApiResponse } | { repeated: true } | { source: string; contentType: string }
  /** The row of a copy whose bytes the API's file store already holds under the new id. */
  recordPhotoCopy: (copy: PhotoCopy, actorId: string | null) => ApiResponse
  /** `PUT /api/v1/media/{id}` */
  uploadMedia: (
    file: {
      id: string
      groupId: string | null
      venueId: string | null
      contentType: string | null
      bytes: ArrayBuffer
    },
    actorId: string | null,
  ) => Promise<ApiResponse>
  /** `GET /api/v1/media/{id}`, whole: the HTTP layer answers a range from it. */
  downloadMedia: (id: string) => Promise<StoredFile | undefined>
  /**
   * `POST /api/v1/uploads`: whether this file, of the size declared, may be
   * uploaded directly (204), or why not. Writes nothing; a repeat of a file
   * this person already uploaded is let through, its confirmation is a no-op.
   */
  admitUpload: (declared: UploadDeclaration, actorId: string | null) => ApiResponse
  /**
   * `POST /api/v1/uploads/confirm`: the row of a file whose bytes the API's
   * file store already holds, `declared.size` being the size it holds. The
   * same checks again: what was allowed when it was signed may not be now.
   */
  recordUpload: (declared: UploadDeclaration, actorId: string | null) => ApiResponse
  /**
   * `POST /api/v1/subjects` (docs/design/data-loading.md section 4): each
   * subject whole or since a version. Answers 404 where the backend keeps no
   * subject log (the API reads its own from Postgres).
   */
  subjects: (body: unknown, actorId: string | null) => Promise<BodyResponse<SubjectsAnswer>>
  /**
   * The subjects of `GET /api/v1/changes` (section 7, the poll): what moved
   * after `since` that this reader hears, cut by their channels as the API
   * cuts it, and the public channel of the championship page `publicAt`
   * names, signed out or not; only the keys a client of `feed` parses (1
   * when absent). `everything` when the log was started again after `since`.
   */
  movedSince: (
    since: number,
    actorId: string | null,
    asked?: { publicAt?: string; feed?: number },
  ) => { seq: number; epoch: string; moved?: Moved[]; everything?: true } | undefined
  /**
   * `POST /api/v1/commands`: the waiting commands in order, each applied or
   * refused on its own, with what each wrote into which subject.
   */
  executeBatch: (
    body: unknown,
    actorId: string | null,
  ) => Promise<BodyResponse<{ outcomes: BatchOutcome[] }>>
  /** `GET /api/v1/{resource}?subject=history:<group>`: a page of a group's history, newest first. */
  historyPage: (
    resource: string,
    query: {
      subject: string
      before: string | null
      limit: number
      /** The request's other parameters, where its filters are (`historyFilterOf`). */
      params: { getAll: (name: string) => string[] }
    },
    actorId: string | null,
  ) => Promise<BodyResponse<{ rows: unknown[]; next: string | null }>>
}

/** What an upload's checks found: why not, a repeat of the same upload, or the row to write. */
type Admitted<Row> = { refused: ApiResponse } | { repeated: true } | { row: Row }

export type StoredFile = { bytes: ArrayBuffer; contentType: string }

/** A copy of a photo (`copyPhoto`): the new photo's id, whose it will be, and whose to copy. */
export type PhotoCopy = { id: string; playerId: string | null; from: string | null }

/**
 * Where uploaded bytes are kept, apart from the rows: IndexedDB in the browser,
 * memory under Node. Stands in for the file storage adapter (section 8).
 */
export type FileStore = {
  put: (id: string, file: StoredFile) => Promise<void>
  get: (id: string) => Promise<StoredFile | undefined>
}

export function memoryFileStore(): FileStore {
  const files = new Map<string, StoredFile>()
  return {
    put(id, file) {
      files.set(id, file)
      return Promise.resolve()
    },
    get: (id) => Promise.resolve(files.get(id)),
  }
}

/**
 * The mock of the worker's outbox signals: which resources changed, never the
 * data (docs/architecture.md section 9).
 */
export type SignalPublisher = { publish: (changed: readonly ResourceName[]) => void }

export function createMockBackend(options: {
  db: Db
  now: () => Date
  newId: () => string
  signals?: SignalPublisher
  files?: FileStore
  /**
   * Let identity verification and a payer's own Pix pass as the prototype
   * fakes them (`Context.simulatedChecks`). Off unless asked for: only the
   * prototype in the browser turns it on.
   */
  simulatedChecks?: boolean
  /** Mint a person's code here, ignoring the one sent (`Context.mintsCodes`): the API does. */
  mintsCodes?: boolean
  /** The areas open here. Each is closed unless asked for: the prototype opens what it shows. */
  open?: Partial<OpenAreas>
  /** Keep subjects and versions in this log, and answer `subjects` and command batches from it. */
  subjectLog?: SubjectLog
  /**
   * Watch every command's reads against its entry in `commandScopes`
   * (`@repo/rules` `guardStore`, C22.8). Absent: not watched.
   */
  scopeGuard?: ScopeGuardOptions
  /**
   * The answers to the questions about the whole store, given by a runner
   * that holds only part of it (the scoped runner, C22.8 step 5): with them,
   * nothing is answered from `db`, which would answer wrong over a part.
   * Absent: answered from `db` (`memoryProbes`, `memoryFacts`).
   */
  ports?: { probes: Probes; facts: Facts }
}): MockBackend {
  const recorder =
    options.subjectLog === undefined ? undefined : recordingDb(options.db, options.subjectLog)
  const db = recorder?.db ?? options.db
  const files = options.files ?? memoryFileStore()
  const simulatedChecks = options.simulatedChecks === true
  const open: OpenAreas = {
    bookings: options.open?.bookings === true,
    erasures: options.open?.erasures === true,
    voiceCount: options.open?.voiceCount === true,
  }
  const mintsCodes = options.mintsCodes === true

  function at(): Instant {
    return Instant.parse(options.now().toISOString())
  }

  function signedIn(actorId: string | null): Actor | undefined {
    return actorFrom(db, actorId)
  }

  /** Stores a file's row: the bytes are already kept, in `files` or in the API's file store. */
  function record(changed: readonly ResourceName[], put: () => void): ApiResponse {
    put()
    db.commit()
    options.signals?.publish(changed)
    return { status: 204 }
  }

  /*
   * Whether a file may be kept, and its row if so: the checks of an upload,
   * shared by the `PUT` (the size is its bytes'), a direct upload's ticket
   * (the size declared) and its confirmation (the size the file store holds).
   * Writes nothing.
   */

  /**
   * Whether another kind of file holds this id. The bytes are kept by id alone
   * (`store_files`, the bucket's keys), so an id is one file whatever its kind:
   * taken as another kind, it would read the bytes already there (C26.2).
   */
  function takenAsOtherKind(kind: 'attachments' | 'photos' | 'mediaFiles', id: string): boolean {
    const kinds = ['attachments', 'photos', 'mediaFiles'] as const
    return kinds.some((other) => other !== kind && db.get(other, id) !== undefined)
  }

  function admitAttachment(
    file: { id: string; groupId: string | null; name: string | null; contentType: string | null },
    size: number,
    actorId: string | null,
  ): Admitted<Row<'attachments'>> {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Uploading needs a signed-in player') }
    }
    const declared = AttachmentUpload.safeParse({
      groupId: file.groupId,
      name: file.name,
      contentType: file.contentType,
    })
    const id = AttachmentId.safeParse(file.id)
    if (!declared.success || !id.success) {
      return { refused: refusal('invalid', 'Not a file we accept') }
    }
    if (size === 0 || size > maxAttachmentBytes) {
      return { refused: refusal('invalid', 'The file is too big') }
    }
    const group = db.get('groups', declared.data.groupId)
    if (!group) return { refused: refusal('notFound', 'Group not found') }
    if (standingIn(db, group.id, actor) === 'outsider') {
      return { refused: refusal('forbidden', 'Not a member of this group') }
    }
    const uploader = playerIn(db, group.id, actor)
    if (takenAsOtherKind('attachments', id.data)) {
      return { refused: refusal('conflict', 'This file id is taken', { id: 'alreadySaved' }) }
    }
    /* Idempotent on the id, like a command: the same upload twice is one file. */
    const existing = db.get('attachments', id.data)
    if (existing) {
      return existing.uploadedBy === uploader
        ? { repeated: true }
        : { refused: refusal('conflict', 'This file id is taken', { id: 'alreadySaved' }) }
    }
    return { row: { ...declared.data, id: id.data, size, uploadedBy: uploader, at: at() } }
  }

  function admitPhoto(
    photo: { id: string; playerId: string | null; contentType: string | null },
    size: number,
    actorId: string | null,
  ): Admitted<Row<'photos'>> {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Uploading needs a signed-in player') }
    }
    const declared = PhotoUpload.safeParse({
      playerId: photo.playerId,
      contentType: photo.contentType,
    })
    const id = PhotoId.safeParse(photo.id)
    if (!declared.success || !id.success) {
      return { refused: refusal('invalid', 'Not a photo we accept') }
    }
    if (size === 0 || size > maxPhotoBytes) {
      return { refused: refusal('invalid', 'The photo is too big') }
    }
    /*
     * A player about to be added has no row yet: `addPlayers` checks the photo
     * is theirs. One who exists may be pictured by themself or an organizer.
     */
    const player = db.get('players', declared.data.playerId)
    if (player) {
      const ctx: Context = { db, actor, now: at(), newId: options.newId, simulatedChecks, open }
      if (!mayEditPlayer(ctx, player)) return { refused: refusal('forbidden', 'Not your profile') }
      if (!mayHavePhoto(player, ctx.now)) {
        return { refused: refusal('invalid', 'No photos of a minor') }
      }
    }
    /*
     * A photo sits outside any group: who uploaded it is the Person (C30.17),
     * so a join of two Players never leaves it naming a Player that is gone.
     */
    const uploader = namedOutside(actor)
    if (takenAsOtherKind('photos', id.data)) {
      return { refused: refusal('conflict', 'This photo id is taken', { id: 'alreadySaved' }) }
    }
    /* Idempotent on the id, like a command: the same upload twice is one photo. */
    const existing = db.get('photos', id.data)
    if (existing) {
      /* Stored before C30.17, the uploader may be their Player in the group. */
      return isActor(db, uploader, existing.uploadedBy)
        ? { repeated: true }
        : { refused: refusal('conflict', 'This photo id is taken', { id: 'alreadySaved' }) }
    }
    return { row: { ...declared.data, id: id.data, size, uploadedBy: uploader, at: at() } }
  }

  /*
   * Another group's picture of a Player, for one about to be added from it
   * (`addPlayers` `from`; owner's decision 6, 2026-12-12): a new photo of its
   * own, the same bytes under a new id, so that removing either group's
   * picture never removes the other's. By who runs the roster of the group
   * copied from, as `from` is; never a minor's face.
   */
  function admitCopy(
    copy: PhotoCopy,
    actorId: string | null,
  ): { refused: ApiResponse } | { repeated: true } | { row: Row<'photos'>; source: Row<'photos'> } {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Copying a photo needs a signed-in player') }
    }
    const id = PhotoId.safeParse(copy.id)
    const playerId = PlayerId.safeParse(copy.playerId)
    const from = PlayerId.safeParse(copy.from)
    if (!id.success || !playerId.success || !from.success) {
      return { refused: refusal('invalid', 'Not a copy we accept') }
    }
    const source = db.get('players', from.data)
    const sourceGroup =
      source === undefined
        ? undefined
        : (source.groupId ?? membershipsOf(db).find((row) => row.playerId === source.id)?.groupId)
    /* A group they do not run is answered as no such Player, as `addPlayers` answers it. */
    if (
      source === undefined ||
      sourceGroup === undefined ||
      !can(standingIn(db, sourceGroup, actor), 'roster.edit')
    ) {
      return { refused: refusal('notFound', 'Player not found') }
    }
    const person = source.personId === undefined ? undefined : db.get('people', source.personId)
    if (isMinorOn(source, at()) || (person !== undefined && isMinorOn(person, at()))) {
      return { refused: refusal('invalid', 'No photos of a minor') }
    }
    const original = source.photo === undefined ? undefined : db.get('photos', source.photo)
    if (original === undefined) return { refused: refusal('notFound', 'No photo to copy') }
    const uploader = namedOutside(actor)
    if (takenAsOtherKind('photos', id.data)) {
      return { refused: refusal('conflict', 'This photo id is taken', { id: 'alreadySaved' }) }
    }
    /* Idempotent on the id, like an upload: the same copy twice is one photo. */
    const existing = db.get('photos', id.data)
    if (existing) {
      return existing.uploadedBy === uploader && existing.playerId === playerId.data
        ? { repeated: true }
        : { refused: refusal('conflict', 'This photo id is taken', { id: 'alreadySaved' }) }
    }
    if (db.get('players', playerId.data) !== undefined) {
      return { refused: refusal('invalid', 'A copy is for a player about to be added') }
    }
    return {
      source: original,
      row: {
        id: id.data,
        playerId: playerId.data,
        contentType: original.contentType,
        size: original.size,
        uploadedBy: uploader,
        at: at(),
      },
    }
  }

  function admitMedia(
    file: {
      id: string
      groupId: string | null
      venueId: string | null
      contentType: string | null
    },
    size: number,
    actorId: string | null,
  ): Admitted<Row<'mediaFiles'>> {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Uploading needs a signed-in player') }
    }
    /* Exactly one of the two says whose file it is. */
    const owner: unknown =
      file.groupId !== null && file.venueId === null
        ? { kind: 'group', groupId: file.groupId }
        : file.venueId !== null && file.groupId === null
          ? { kind: 'venue', venueId: file.venueId }
          : undefined
    const declared = MediaFileUpload.safeParse({ owner, contentType: file.contentType })
    const id = MediaFileIdSchema.safeParse(file.id)
    if (!declared.success || !id.success) {
      return { refused: refusal('invalid', 'Not a file we accept') }
    }
    if (size === 0 || size > maxMediaBytes(declared.data.contentType)) {
      return { refused: refusal('invalid', 'The file is too big') }
    }
    const refused = mayUpload(db, declared.data.owner, actor)
    if (refused) return { refused }
    const whose = declared.data.owner
    const uploader =
      whose.kind === 'group' ? playerIn(db, whose.groupId, actor) : namedOutside(actor)
    if (takenAsOtherKind('mediaFiles', id.data)) {
      return { refused: refusal('conflict', 'This file id is taken', { id: 'alreadySaved' }) }
    }
    /* Idempotent on the id, like a command: the same upload twice is one file. */
    const existing = db.get('mediaFiles', id.data)
    if (existing) {
      return existing.uploadedBy === uploader
        ? { repeated: true }
        : { refused: refusal('conflict', 'This file id is taken', { id: 'alreadySaved' }) }
    }
    return { row: { ...declared.data, id: id.data, size, uploadedBy: uploader, at: at() } }
  }

  /** The same checks for a file declared by a direct upload, of the size given. */
  function admitDeclared(
    declared: UploadDeclaration,
    actorId: string | null,
  ): Admitted<
    | { kind: 'file'; row: Row<'attachments'> }
    | { kind: 'photo'; row: Row<'photos'> }
    | { kind: 'media'; row: Row<'mediaFiles'> }
  > {
    if (declared.kind === 'file') {
      const admitted = admitAttachment(declared, declared.size, actorId)
      return 'row' in admitted ? { row: { kind: 'file', row: admitted.row } } : admitted
    }
    if (declared.kind === 'photo') {
      const admitted = admitPhoto(declared, declared.size, actorId)
      return 'row' in admitted ? { row: { kind: 'photo', row: admitted.row } } : admitted
    }
    const { owner } = declared
    const admitted = admitMedia(
      {
        id: declared.id,
        groupId: owner.kind === 'group' ? owner.groupId : null,
        venueId: owner.kind === 'venue' ? owner.venueId : null,
        contentType: declared.contentType,
      },
      declared.size,
      actorId,
    )
    return 'row' in admitted ? { row: { kind: 'media', row: admitted.row } } : admitted
  }

  const backend: MockBackend = {
    async upload(file, actorId) {
      db.sync()
      const admitted = admitAttachment(file, file.bytes.byteLength, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      await files.put(admitted.row.id, {
        bytes: file.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['attachments'], () => {
        db.put('attachments', admitted.row)
      })
    },

    download: (id) => files.get(id),

    async uploadPhoto(photo, actorId) {
      db.sync()
      const admitted = admitPhoto(photo, photo.bytes.byteLength, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      await files.put(admitted.row.id, {
        bytes: photo.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['photos'], () => {
        db.put('photos', admitted.row)
      })
    },

    downloadPhoto: (id) => files.get(id),

    async copyPhoto(copy, actorId) {
      db.sync()
      const admitted = admitCopy(copy, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      const bytes = await files.get(admitted.source.id)
      if (bytes === undefined) return refusal('notFound', 'No photo to copy')
      await files.put(admitted.row.id, {
        bytes: bytes.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['photos'], () => {
        db.put('photos', admitted.row)
      })
    },

    admitPhotoCopy(copy, actorId) {
      db.sync()
      const admitted = admitCopy(copy, actorId)
      if ('refused' in admitted || 'repeated' in admitted) return admitted
      return { source: admitted.source.id, contentType: admitted.source.contentType }
    },

    recordPhotoCopy(copy, actorId) {
      db.sync()
      const admitted = admitCopy(copy, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      return record(['photos'], () => {
        db.put('photos', admitted.row)
      })
    },

    async uploadMedia(file, actorId) {
      db.sync()
      const admitted = admitMedia(file, file.bytes.byteLength, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      await files.put(admitted.row.id, {
        bytes: file.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['mediaFiles'], () => {
        db.put('mediaFiles', admitted.row)
      })
    },

    admitUpload(declared, actorId) {
      db.sync()
      const admitted = admitDeclared(declared, actorId)
      return 'refused' in admitted ? admitted.refused : { status: 204 }
    },

    recordUpload(declared, actorId) {
      db.sync()
      const admitted = admitDeclared(declared, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      const { row } = admitted
      if (row.kind === 'file') {
        return record(['attachments'], () => {
          db.put('attachments', row.row)
        })
      }
      if (row.kind === 'photo') {
        return record(['photos'], () => {
          db.put('photos', row.row)
        })
      }
      return record(['mediaFiles'], () => {
        db.put('mediaFiles', row.row)
      })
    },

    downloadMedia: (id) => files.get(id),

    query(name, input, actorId) {
      db.sync()
      return answerQuery(db, options.now(), name, input, actorId)
    },

    async taggedQuery(name, input, actorId, ifNoneMatch) {
      db.sync()
      const log = options.subjectLog
      const actor = actorFrom(db, actorId)
      if (log === undefined || actor === undefined || !isTaggedQuery(name, input)) {
        return await contentTagged(
          name,
          answerQuery(db, options.now(), name, input, actorId),
          ifNoneMatch,
        )
      }
      const now = options.now()
      return await answerQueryBySubject(
        mockSubjectSource(db, log),
        mockSubjectReader(db, actor, Instant.parse(now.toISOString())),
        name,
        input,
        ifNoneMatch,
        now,
        db,
      )
    },

    closeDuePolls(actorId) {
      if (actorId === null) return 0
      db.sync()
      const scope = { groups: readerOf(db, actorId).groups }
      if (!hasDuePolls(db, at(), scope)) return 0
      const closed = closeDuePolls(db, at(), scope, open.voiceCount)
      db.commit()
      /* A championship's awards' vote closes with the polls (C30.6). */
      options.signals?.publish(['polls', 'competitions'])
      return closed
    },

    execute(name, body, actorId) {
      if (!isCommand(name)) return refusal('notFound', `Unknown command: ${name}`)
      const envelope = CommandEnvelope.safeParse(body)
      if (!envelope.success) return refusal('invalid', 'Malformed command envelope')
      const input = commands[name].input.safeParse(envelope.data.input)
      if (!input.success) {
        return refusal('invalid', input.error.issues.map((issue) => issue.message).join('; '))
      }
      db.sync()
      const actor = actorFrom(db, actorId)
      if (actorId !== null && actor === undefined) {
        return refusal('unauthenticated', 'Unknown actor')
      }
      if (actor === undefined && !('anonymous' in commands[name])) {
        return refusal('unauthenticated', 'This action needs a signed-in player')
      }
      /* Idempotency: this caller's command id, already applied, is acknowledged, not repeated. */
      if (wasApplied(db, actorId, envelope.data.commandId)) return { status: 204 }
      /* What was deleted is not there for anyone; restoring looks at its own target. */
      if (!restores.has(name) && namesHidden(input.data, keyedHidden(db))) {
        return refusal('notFound', 'Not found: it was deleted')
      }
      let written: ResourceName[]
      try {
        written = run(
          name,
          {
            db,
            actor,
            now: Instant.parse(options.now().toISOString()),
            newId: options.newId,
            simulatedChecks,
            mintsCodes,
            open,
            ...(options.scopeGuard === undefined ? {} : { guard: options.scopeGuard }),
            ...options.ports,
          },
          input.data,
        )
      } catch (error) {
        if (error instanceof Refusal) return refusalOf(error.code, error.message, error.reason)
        throw error
      }
      db.markProcessed(processedKey(actorId, envelope.data.commandId))
      db.commit()
      options.signals?.publish(toldResources(written))
      return { status: 204 }
    },

    async subjects(body, actorId) {
      const log = options.subjectLog
      if (log === undefined) return refused('notFound', 'This backend keeps no subjects')
      const request = SubjectsRequest.safeParse(body)
      if (!request.success) {
        return refused('invalid', request.error.issues.map((issue) => issue.message).join('; '))
      }
      db.sync()
      const actor = actorFrom(db, actorId)
      if (actor === undefined) return refused('unauthenticated', 'This needs a signed-in player')
      const answer = await answerSubjects(
        mockSubjectSource(db, log),
        mockSubjectReader(db, actor, Instant.parse(options.now().toISOString())),
        request.data,
      )
      return { status: 200, body: answer }
    },

    movedSince(since, actorId, asked = {}) {
      const { publicAt, feed = 1 } = asked
      const log = options.subjectLog
      if (log === undefined) return undefined
      db.sync()
      const head = log.seq()
      if (since > head) return { seq: head, epoch: log.epoch, everything: true }
      const actor = actorFrom(db, actorId)
      function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
        return visibleRows(db, name)
      }
      const shown = publicAt === undefined ? undefined : publicChannelAt(visible, publicAt)
      const channels = [
        ...(actor === undefined ? [] : readerChannels(readerOf(db, actor))),
        ...(shown === undefined ? [] : [shown]),
      ]
      if (channels.length === 0) return { seq: head, epoch: log.epoch, moved: [] }
      const moved = log.movedBetween(since, head).flatMap((one) => {
        const valid = Moved.safeParse(one)
        return valid.success && knownToFeed(valid.data.subject, feed) ? [valid.data] : []
      })
      return { seq: head, epoch: log.epoch, moved: heardBy(moved, channels, lookupIn(db)) }
    },

    async historyPage(resource, query, actorId) {
      const log = options.subjectLog
      if (log === undefined) return refused('notFound', 'This backend keeps no subjects')
      db.sync()
      const actor = actorFrom(db, actorId)
      if (actor === undefined) return refused('unauthenticated', 'This needs a signed-in player')
      const filter = isHistoryResource(resource) ? historyFilterOf(resource, query.params) : {}
      if (filter === undefined) return refused('invalid', 'Not a filter this history takes')
      const page = await answerHistoryPage(
        mockSubjectSource(db, log),
        mockSubjectReader(db, actor, Instant.parse(options.now().toISOString())),
        resource,
        query.subject,
        query.before,
        query.limit,
        filter,
      )
      if (page.status === 200) return page
      return page.status === 400
        ? refused('invalid', 'Not a page of a history subject')
        : refused('notFound', 'No such subject')
    },

    async executeBatch(body, actorId) {
      const log = options.subjectLog
      if (recorder === undefined || log === undefined) {
        return refused('notFound', 'This backend keeps no subjects')
      }
      const batch = CommandBatch.safeParse(body)
      if (!batch.success) {
        return refused('invalid', batch.error.issues.map((issue) => issue.message).join('; '))
      }
      /* In order, each refused on its own as one command would be (section 6). */
      const outcomes: BatchOutcome[] = []
      const written = new Map<number, WroteUncut[]>()
      for (const command of batch.data.commands) {
        recorder.wrote()
        const answered = backend.execute(
          command.name,
          { commandId: command.commandId, input: command.input },
          actorId,
        )
        if (answered.status === 204) {
          written.set(outcomes.length, recorder.wrote())
          outcomes.push({ outcome: 'applied', commandId: command.commandId, wrote: [] })
        } else {
          const error = 'body' in answered ? ApiError.safeParse(answered.body) : undefined
          outcomes.push({
            outcome: 'refused',
            commandId: command.commandId,
            status: answered.status,
            error: error?.success ? error.data.error : { code: 'invalid', message: 'Refused' },
          })
        }
      }
      /* Cut for the sender at one moment, after the batch, as the API does. */
      const actor = actorFrom(db, actorId)
      if (actor !== undefined && written.size > 0) {
        const source = mockSubjectSource(db, log)
        const reader = mockSubjectReader(db, actor, Instant.parse(options.now().toISOString()))
        for (const [index, outcome] of outcomes.entries()) {
          const rows = written.get(index)
          if (outcome.outcome === 'applied' && rows !== undefined) {
            outcome.wrote = await wroteFor(source, reader, rows)
          }
        }
      }
      return { status: 200, body: { outcomes } }
    },
  }
  return backend
}
