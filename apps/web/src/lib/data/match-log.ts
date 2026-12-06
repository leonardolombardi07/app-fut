import {
  Markdown,
  MatchEventId,
  MatchId,
  PlayContent,
  PlayerId,
  TeamId,
  deciderOf,
  effectiveEvents,
  entrantOf,
  lastUndoable,
  minuteAt,
  phaseOf,
  sideNow,
  squadOf,
  standingLines,
  type CardColour,
  type CardEvent,
  type ClockEvent,
  type GoalEvent,
  type KickEvent,
  type KickOutcome,
  type PeriodEvent,
  type ShootoutEvent,
  type ShootoutStyle,
  type Lineup,
  type LineupChange,
  type MatchEvent,
  type MatchMinute,
  type MomentEvent,
  type MomentKind,
  type OwnGoalEvent,
  type PlayEvent,
  type SubstitutionEvent,
} from '@repo/domain'
import { newId, now } from './clock'
import { collections } from './collections'
import { currentPlayerId } from './persona'
import { isLoan, sideTeamNow } from './side-teams'
import { reportStale, send, sendOptimistic } from './send'
import { showRemoved } from './toast-store'

/*
 * The match log, append-only: every function here appends. Taking a line
 * out appends a `void`; putting it back appends the line again, under a new
 * id. Every line of play is optimistic (architecture.md, section 19).
 */

function eventsOf(matchId: MatchId): MatchEvent[] {
  return collections().matchEvents.toArray.filter((event) => event.matchId === matchId)
}

/** Identity and ordering for a new event logged on this device. */
export function stamp(matchId: MatchId) {
  const seq = eventsOf(matchId).reduce((max, event) => Math.max(max, event.seq), -1) + 1
  return {
    id: MatchEventId.parse(newId()),
    matchId,
    at: now(),
    seq,
    recordedBy: currentPlayerId(),
    source: 'admin' as const,
    status: 'official' as const,
  }
}

/*
 * An edited or restored line is a new event with a new id. A screen holds the
 * id it saw (the board names a goal's scorer, then its assist), so it is
 * followed forward to the line that stands today.
 */
const replacedBy = new Map<MatchEventId, MatchEventId>()

function standing(id: MatchEventId): MatchEventId {
  let current = id
  for (let next = replacedBy.get(current); next !== undefined; next = replacedBy.get(current)) {
    current = next
  }
  return current
}

/**
 * The minute of an event: what was given (`null` says unknown); otherwise read
 * off the clock, which only exists while a match is being played.
 */
function minuteFor(
  matchId: MatchId,
  given: MatchMinute | null | undefined,
): { minute?: MatchMinute } {
  if (given === null) return {}
  if (given !== undefined) return { minute: given }
  const match = collections().matches.get(matchId)
  if (match?.status !== 'live' || match.startedAt === undefined) return {}
  return { minute: minuteAt(match.startedAt, now(), eventsOf(matchId)) }
}

/**
 * Whether a goal is flagged as scored in extra time: what was given;
 * otherwise whether the match is in extra time now (`phaseOf`).
 */
function extraTimeFor(matchId: MatchId, given: boolean | undefined): { extraTime?: true } {
  const match = collections().matches.get(matchId)
  const flagged =
    given ?? (match !== undefined && phaseOf(match, eventsOf(matchId)) === 'extraTime')
  return flagged ? { extraTime: true } : {}
}

/** A description as typed: blank is none. */
export function descriptionOf(text: string | undefined): { description?: Markdown } {
  const trimmed = text?.trim() ?? ''
  return trimmed === '' ? {} : { description: Markdown.parse(trimmed) }
}

/** Put a line in the log. */
function append(event: PlayEvent): { shown: Promise<unknown>; saved: Promise<boolean> } {
  function write() {
    return collections().matchEvents.utils.writeInsert(event)
  }
  const { id: eventId, matchId, at, seq } = event
  const base = {
    eventId,
    matchId,
    at,
    seq,
    ...(event.minute === undefined ? {} : { minute: event.minute }),
    ...(event.type !== 'substitution' && event.description !== undefined
      ? { description: event.description }
      : {}),
  }
  switch (event.type) {
    case 'goal':
      return sendOptimistic(
        'recordGoal',
        {
          ...base,
          teamId: event.teamId,
          ...(event.scorerId === undefined ? {} : { scorerId: event.scorerId }),
          ...(event.assistId === undefined ? {} : { assistId: event.assistId }),
          ...(event.penalty === undefined ? {} : { penalty: event.penalty }),
          ...(event.extraTime === undefined ? {} : { extraTime: event.extraTime }),
        },
        write,
      )
    case 'ownGoal':
      return sendOptimistic(
        'recordOwnGoal',
        {
          ...base,
          teamId: event.teamId,
          ...(event.playerId === undefined ? {} : { playerId: event.playerId }),
          ...(event.extraTime === undefined ? {} : { extraTime: event.extraTime }),
        },
        write,
      )
    case 'card':
      return sendOptimistic(
        'recordCard',
        { ...base, teamId: event.teamId, playerId: event.playerId, card: event.card },
        write,
      )
    case 'substitution':
      return sendOptimistic(
        'recordSubstitution',
        { ...base, teamId: event.teamId, change: event.change },
        write,
      )
    case 'moment':
      return sendOptimistic(
        'recordMoment',
        {
          ...base,
          kind: event.kind,
          players: event.players,
          ...(event.teamId === undefined ? {} : { teamId: event.teamId }),
        },
        write,
      )
  }
}

/** Take a line out: one more event. False if it is no longer standing. */
function takeOut(id: MatchEventId): Promise<boolean> {
  const targetId = standing(id)
  const target = collections().matchEvents.get(targetId)
  if (!target || !effectiveEvents(eventsOf(target.matchId)).some((row) => row.id === targetId)) {
    return Promise.resolve(reportStale())
  }
  const base = stamp(target.matchId)
  return sendOptimistic(
    'voidEvent',
    { eventId: base.id, matchId: base.matchId, at: base.at, seq: base.seq, targetId },
    () => collections().matchEvents.utils.writeInsert({ ...base, type: 'void', targetId }),
  ).saved
}

/** Put a line back with the same content. */
function putBack(event: PlayEvent): Promise<boolean> {
  const copy: PlayEvent = { ...event, ...stamp(event.matchId) }
  replacedBy.set(standing(event.id), copy.id)
  return append(copy).saved
}

function logged(event: PlayEvent): Promise<unknown> {
  return append(event).shown
}

/** Optimistic. Resolves to the new event's id as soon as it is on screen. */
export async function recordGoal(input: {
  matchId: string
  teamId: string
  scorerId?: string
  assistId?: string
  penalty?: boolean
  /** Scored in extra time. Absent: whether the match is in extra time now. */
  extraTime?: boolean
  minute?: MatchMinute | null
  /** Markdown as typed; blank is none. */
  description?: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: GoalEvent = {
    ...base,
    type: 'goal',
    teamId: TeamId.parse(input.teamId),
    ...(input.scorerId === undefined ? {} : { scorerId: PlayerId.parse(input.scorerId) }),
    ...(input.assistId === undefined ? {} : { assistId: PlayerId.parse(input.assistId) }),
    ...(input.penalty === true ? { penalty: true as const } : {}),
    ...extraTimeFor(base.matchId, input.extraTime),
    ...minuteFor(base.matchId, input.minute),
    ...descriptionOf(input.description),
  }
  await logged(event)
  return event.id
}

/**
 * Optimistic. A goal into one's own net: `teamId` is the team of whoever put it
 * in, and the goal counts for the other side.
 */
export async function recordOwnGoal(input: {
  matchId: string
  teamId: string
  playerId?: string
  /** Put in during extra time. Absent: whether the match is in extra time now. */
  extraTime?: boolean
  minute?: MatchMinute | null
  description?: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: OwnGoalEvent = {
    ...base,
    type: 'ownGoal',
    teamId: TeamId.parse(input.teamId),
    ...(input.playerId === undefined ? {} : { playerId: PlayerId.parse(input.playerId) }),
    ...extraTimeFor(base.matchId, input.extraTime),
    ...minuteFor(base.matchId, input.minute),
    ...descriptionOf(input.description),
  }
  await logged(event)
  return event.id
}

/** Optimistic. Resolves to the new event's id as soon as it is on screen. */
export async function recordCard(input: {
  matchId: string
  teamId: string
  playerId: string
  card: CardColour
  minute?: MatchMinute | null
  description?: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: CardEvent = {
    ...base,
    type: 'card',
    teamId: TeamId.parse(input.teamId),
    playerId: PlayerId.parse(input.playerId),
    card: input.card,
    ...minuteFor(base.matchId, input.minute),
    ...descriptionOf(input.description),
  }
  await logged(event)
  return event.id
}

/** Optimistic. A moment of the match: a save, a miss, a foul, a comment. */
export async function recordMoment(input: {
  matchId: string
  kind: MomentKind
  teamId?: string
  /** The protagonist first. */
  players: readonly string[]
  minute?: MatchMinute | null
  description?: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: MomentEvent = {
    ...base,
    type: 'moment',
    kind: input.kind,
    players: input.players.map((id) => PlayerId.parse(id)),
    ...(input.teamId === undefined ? {} : { teamId: TeamId.parse(input.teamId) }),
    ...minuteFor(base.matchId, input.minute),
    ...descriptionOf(input.description),
  }
  await logged(event)
  return event.id
}

/**
 * A change with whoever it brings in marked as a reforco when they are not of
 * the side's team at this moment (its board team in a pelada, its roster in a
 * championship), as a loan is marked at kick-off. Someone already in the
 * side's squad was settled then and is left as they are.
 */
function withLoanMarked(matchId: MatchId, teamId: TeamId, change: LineupChange): LineupChange {
  if (change.kind !== 'swap' && change.kind !== 'in' && change.kind !== 'join') return change
  if (change.reinforcement !== undefined) return change
  const match = collections().matches.get(matchId)
  if (!match) return change
  const side = teamId === match.homeTeamId ? 'home' : 'away'
  const now = sideNow(match, eventsOf(matchId), side)
  const entrant = entrantOf(change)
  if (!now || entrant === undefined || squadOf(now.lineup).includes(entrant)) return change
  return isLoan(sideTeamNow(match, teamId), entrant) ? { ...change, reinforcement: true } : change
}

/**
 * Optimistic. A side changes while its match is played: someone comes in,
 * goes out or joins its bench, two trade places, or the same people are
 * arranged anew. Never a board move.
 */
export async function recordSubstitution(input: {
  matchId: string
  teamId: string
  change: LineupChange
  minute?: MatchMinute | null
}): Promise<void> {
  const base = stamp(MatchId.parse(input.matchId))
  const teamId = TeamId.parse(input.teamId)
  const event: SubstitutionEvent = {
    ...base,
    type: 'substitution',
    teamId,
    change: withLoanMarked(base.matchId, teamId, input.change),
    ...minuteFor(base.matchId, input.minute),
  }
  await logged(event)
}

/**
 * Optimistic. Takes one line out of the log, on one tap of its bin. A goal
 * with its scorer, assist, minute and words is gone with it, so the toast
 * offers to put the line back for a few seconds.
 */
export function removeEvent(event: PlayEvent): void {
  void takeOut(event.id).then((taken) => {
    if (taken) showRemoved({ id: 'removed.event' }, () => putBack(event))
  })
}

/**
 * Optimistic. The board's own "Desfazer": takes out the match's last line.
 * False if there is none. The board says so itself, so there is no toast.
 */
export function undoLastEvent(input: { matchId: string }): boolean {
  const target = lastUndoable(eventsOf(MatchId.parse(input.matchId)))
  if (!target) return false
  void takeOut(target.id)
  return true
}

/** A line that is edited in place: everything but a substitution, which is taken out and logged again. */
export type EditableEvent = Exclude<PlayEvent, SubstitutionEvent>

export function isEditable(event: MatchEvent | undefined): event is EditableEvent {
  return (
    event?.type === 'goal' ||
    event?.type === 'ownGoal' ||
    event?.type === 'card' ||
    event?.type === 'moment'
  )
}

/** What a line says, without its identity and place in the log. */
export function contentOf(event: EditableEvent): PlayContent {
  /* The schema keeps only what a line says, and drops its identity and place. */
  return PlayContent.parse(event)
}

/** Replace a line by a new version of it in the same position of the log. */
function replaceLine(original: EditableEvent, content: PlayContent) {
  const base = stamp(original.matchId)
  const line: PlayEvent = {
    ...content,
    id: MatchEventId.parse(newId()),
    matchId: original.matchId,
    at: original.at,
    seq: original.seq,
    recordedBy: base.recordedBy,
    source: original.source,
    status: original.status,
  }
  replacedBy.set(original.id, line.id)
  const { shown } = sendOptimistic(
    'amendEvent',
    {
      eventId: base.id,
      matchId: original.matchId,
      at: base.at,
      seq: base.seq,
      targetId: original.id,
      replacementId: line.id,
      content,
    },
    () =>
      collections().matchEvents.utils.writeInsert([
        { ...base, type: 'void', targetId: original.id },
        line,
      ]),
  )
  return { line, shown }
}

/**
 * Optimistic. Edit a line with the whole new version of it, which may be of
 * another kind (a goal that was an own goal). Resolves to the new version's id.
 */
export async function amendEvent(input: {
  eventId: string
  content: PlayContent
}): Promise<MatchEventId | undefined> {
  const original = collections().matchEvents.get(standing(MatchEventId.parse(input.eventId)))
  if (!isEditable(original)) return undefined
  const { line, shown } = replaceLine(original, input.content)
  await shown
  return line.id
}

/**
 * Optimistic. Name who scored or passed, after the board's tap. Give only what
 * changes; `null` clears it. Resolves to the new version's id.
 */
export async function amendGoal(input: {
  eventId: string
  scorerId?: string | null
  assistId?: string | null
}): Promise<MatchEventId | undefined> {
  const original = collections().matchEvents.get(standing(MatchEventId.parse(input.eventId)))
  if (original?.type !== 'goal') return undefined
  function next(given: string | null | undefined, current: PlayerId | undefined) {
    if (given === undefined) return current
    return given === null ? undefined : PlayerId.parse(given)
  }
  const content = contentOf(original)
  if (content.type !== 'goal') return undefined
  const { scorerId, assistId, ...rest } = content
  const scorer = next(input.scorerId, scorerId)
  const assist = next(input.assistId, assistId)
  return amendEvent({
    eventId: original.id,
    content: {
      ...rest,
      ...(scorer === undefined ? {} : { scorerId: scorer }),
      ...(assist === undefined ? {} : { assistId: assist }),
    },
  })
}

/**
 * Fix who started, and who of them was a reforco in this match alone.
 * Confirmed first: it changes who gets credit for the match.
 */
export function correctLineups(input: {
  matchId: string
  changes: { teamId: string; lineup: Lineup; reinforcements?: PlayerId[] }[]
}): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  const base = stamp(matchId)
  return send('correctLineups', {
    matchId,
    at: base.at,
    seq: base.seq,
    changes: input.changes.map((change) => ({
      ...change,
      eventId: MatchEventId.parse(newId()),
    })),
  })
}

/*
 * Beyond normal time, live (design/match-deciders.md): extra time, the
 * shoot-out and its kicks. Optimistic like goals and never refetched on
 * success. None records a way back: the board's own buttons are it.
 */

/** Take out a line beside play: extra time, a shoot-out, a kick or a decider. */
function takeOutLine(matchId: MatchId, targetId: MatchEventId): Promise<boolean> {
  const standing = standingLines(eventsOf(matchId), ['period', 'shootout', 'kick', 'decider'])
  if (!standing.some((line) => line.id === targetId)) return Promise.resolve(reportStale())
  const base = stamp(matchId)
  return sendOptimistic(
    'voidEvent',
    { eventId: base.id, matchId, at: base.at, seq: base.seq, targetId },
    () => collections().matchEvents.utils.writeInsert({ ...base, type: 'void', targetId }),
  ).saved
}

/** Optimistic. Extra time begins; goals logged while it stands are flagged by themselves. */
export async function startExtraTime(input: {
  matchId: string
  goldenGoal?: boolean
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const golden = input.goldenGoal === true ? { goldenGoal: true as const } : {}
  const event: PeriodEvent = { ...base, type: 'period', period: 'extraTime', ...golden }
  await sendOptimistic(
    'recordPeriod',
    { eventId: base.id, matchId: base.matchId, at: base.at, seq: base.seq, ...golden },
    () => collections().matchEvents.utils.writeInsert(event),
  ).shown
  return event.id
}

/**
 * Optimistic. The running clock stops (`running` false) or goes on. The way
 * back is the same button again; no toast, the clock shows it.
 */
export function setClockRunning(input: { matchId: string; running: boolean }): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: ClockEvent = { ...base, type: 'clock', running: input.running }
  return sendOptimistic(
    'recordClock',
    { eventId: base.id, matchId: base.matchId, at: base.at, seq: base.seq, running: input.running },
    () => collections().matchEvents.utils.writeInsert(event),
  ).saved
}

/** Optimistic. A shoot-out starts, live. Resolves to its line's id. */
export async function startShootout(input: {
  matchId: string
  bestOf: number
  style: ShootoutStyle
  firstTeamId: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const first = TeamId.parse(input.firstTeamId)
  const event: ShootoutEvent = {
    ...base,
    type: 'shootout',
    style: input.style,
    bestOf: input.bestOf,
    first,
  }
  await sendOptimistic(
    'recordShootout',
    {
      eventId: base.id,
      matchId: base.matchId,
      at: base.at,
      seq: base.seq,
      style: input.style,
      bestOf: input.bestOf,
      first,
    },
    () => collections().matchEvents.utils.writeInsert(event),
  ).shown
  return event.id
}

/** Optimistic. One kick of the standing shoot-out. Resolves to the kick's id. */
export async function recordKick(input: {
  matchId: string
  shootoutId: string
  teamId: string
  /** The highest standing order of the shoot-out plus 1. */
  order: number
  outcome: KickOutcome
  takerId?: string
  keeperId?: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const people = {
    ...(input.takerId === undefined ? {} : { takerId: PlayerId.parse(input.takerId) }),
    ...(input.keeperId === undefined ? {} : { keeperId: PlayerId.parse(input.keeperId) }),
  }
  const content = {
    shootoutId: MatchEventId.parse(input.shootoutId),
    teamId: TeamId.parse(input.teamId),
    order: input.order,
    outcome: input.outcome,
    ...people,
  }
  const event: KickEvent = { ...base, type: 'kick', ...content }
  await sendOptimistic(
    'recordKick',
    { eventId: base.id, matchId: base.matchId, at: base.at, seq: base.seq, ...content },
    () => collections().matchEvents.utils.writeInsert(event),
  ).shown
  return event.id
}

/**
 * Optimistic. Edit a kick: its outcome, kicker or keeper. The new version
 * keeps its shoot-out and order. Resolves to the new version's id.
 */
export async function amendKick(input: {
  kick: KickEvent
  content: { teamId: TeamId; outcome: KickOutcome; takerId?: PlayerId; keeperId?: PlayerId }
}): Promise<MatchEventId | undefined> {
  const original = collections().matchEvents.get(standing(input.kick.id))
  if (original?.type !== 'kick') {
    reportStale()
    return undefined
  }
  const base = stamp(original.matchId)
  const line: KickEvent = {
    ...input.content,
    type: 'kick',
    shootoutId: original.shootoutId,
    order: original.order,
    id: MatchEventId.parse(newId()),
    matchId: original.matchId,
    at: original.at,
    seq: original.seq,
    recordedBy: base.recordedBy,
    source: original.source,
    status: original.status,
  }
  replacedBy.set(original.id, line.id)
  await sendOptimistic(
    'amendKick',
    {
      eventId: base.id,
      matchId: original.matchId,
      at: base.at,
      seq: base.seq,
      targetId: original.id,
      replacementId: line.id,
      content: input.content,
    },
    () =>
      collections().matchEvents.utils.writeInsert([
        { ...base, type: 'void', targetId: original.id },
        line,
      ]),
  ).shown
  return line.id
}

/**
 * Optimistic. The board's "Desfazer última": takes out the standing
 * shoot-out's last kick. False if there is none. No toast: the board shows it.
 */
export function undoLastKick(input: { matchId: string }): boolean {
  const matchId = MatchId.parse(input.matchId)
  const match = collections().matches.get(matchId)
  if (!match) return false
  const shootout = deciderOf(match, eventsOf(matchId))
  const last = shootout?.kind === 'shootout' ? shootout.kicks.at(-1) : undefined
  if (!last) return false
  void takeOutLine(matchId, last.id)
  return true
}

/** Optimistic. "Remover cobrança": one kick of the standing shoot-out out, whichever it is. */
export function removeKick(kick: KickEvent): Promise<boolean> {
  return takeOutLine(kick.matchId, standing(kick.id))
}

/**
 * Optimistic. Takes back the match's standing extra time, shoot-out or
 * decider line (the caller says which): play resumes, its goals stay.
 */
export function cancelDecider(input: { matchId: string; eventId: string }): Promise<boolean> {
  return takeOutLine(MatchId.parse(input.matchId), MatchEventId.parse(input.eventId))
}
