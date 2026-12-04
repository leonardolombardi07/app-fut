import {
  Markdown,
  MatchEventId,
  MatchId,
  PlayContent,
  PlayerId,
  TeamId,
  effectiveEvents,
  lastUndoable,
  minuteAt,
  sideStart,
  reinforcementsOf,
  type CardColour,
  type CardEvent,
  type GoalEvent,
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
import { remember, rememberUntilRefused, sameValue, type ChangeLabel } from './history'
import { currentPlayerId } from './persona'
import { reportStale, send, sendOptimistic } from './send'

/*
 * The match log, append-only: every function here appends. Undoing a line
 * appends a `void`; redoing appends the line again, under a new id. Every line
 * of play is optimistic and in the undo history (architecture.md, section 19).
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
 * An edited or restored line is a new event with a new id. History holds the
 * ids it saw, so it follows them forward to the line that stands today.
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
  return { minute: minuteAt(match.startedAt, now()) }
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

function logged(event: PlayEvent, label: ChangeLabel): Promise<unknown> {
  const { shown, saved } = append(event)
  rememberUntilRefused({ label, undo: () => takeOut(event.id), redo: () => putBack(event) }, saved)
  return shown
}

/** Optimistic. Resolves to the new event's id as soon as it is on screen. */
export async function recordGoal(input: {
  matchId: string
  teamId: string
  scorerId?: string
  assistId?: string
  penalty?: boolean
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
    ...minuteFor(base.matchId, input.minute),
    ...descriptionOf(input.description),
  }
  await logged(event, { id: 'change.goal' })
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
  minute?: MatchMinute | null
  description?: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: OwnGoalEvent = {
    ...base,
    type: 'ownGoal',
    teamId: TeamId.parse(input.teamId),
    ...(input.playerId === undefined ? {} : { playerId: PlayerId.parse(input.playerId) }),
    ...minuteFor(base.matchId, input.minute),
    ...descriptionOf(input.description),
  }
  await logged(event, { id: 'change.ownGoal' })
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
  await logged(event, { id: 'change.card' })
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
  await logged(event, { id: 'change.moment' })
  return event.id
}

/** Optimistic. Someone comes in, goes out, or two trade places. */
export async function recordSubstitution(input: {
  matchId: string
  teamId: string
  change: LineupChange
  minute?: MatchMinute | null
}): Promise<void> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: SubstitutionEvent = {
    ...base,
    type: 'substitution',
    teamId: TeamId.parse(input.teamId),
    change: input.change,
    ...minuteFor(base.matchId, input.minute),
  }
  await logged(event, { id: 'change.substitution' })
}

/** Optimistic. Takes one line out of the log. */
export function removeEvent(event: PlayEvent): void {
  rememberUntilRefused(
    {
      label: { id: 'change.eventRemoved' },
      announce: true,
      undo: () => putBack(event),
      redo: () => takeOut(event.id),
    },
    takeOut(event.id),
  )
}

/** Optimistic. The board's undo: the match's last line. False if there is none. */
export function undoLastEvent(input: { matchId: string }): boolean {
  const target = lastUndoable(eventsOf(MatchId.parse(input.matchId)))
  if (!target) return false
  const event = effectiveEvents(eventsOf(target.matchId)).find((row) => row.id === target.id)
  if (!event) return false
  /* The board says it itself, so no notice over its buttons. */
  rememberUntilRefused(
    {
      label: { id: 'change.eventRemoved' },
      undo: () => putBack(event),
      redo: () => takeOut(event.id),
    },
    takeOut(event.id),
  )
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
  const { shown, saved } = sendOptimistic(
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
  return { line, shown, saved }
}

function rewrite(id: MatchEventId, content: PlayContent): Promise<boolean> {
  const current = collections().matchEvents.get(standing(id))
  const stands =
    isEditable(current) &&
    effectiveEvents(eventsOf(current.matchId)).some((event) => event.id === current.id)
  return stands ? replaceLine(current, content).saved : Promise.resolve(reportStale())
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
  const before = contentOf(original)
  const { line, shown, saved } = replaceLine(original, input.content)
  rememberUntilRefused(
    {
      label: { id: 'change.eventEdited' },
      undo: () => rewrite(line.id, before),
      redo: () => rewrite(line.id, input.content),
    },
    saved,
  )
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
 * Confirmed first: it changes who gets credit for the match. Undoable while
 * the sides are still as it left them.
 */
export async function correctLineups(input: {
  matchId: string
  changes: { teamId: string; lineup: Lineup; reinforcements?: PlayerId[] }[]
}): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  function started(): typeof input.changes {
    const match = collections().matches.get(matchId)
    if (!match) return []
    const events = eventsOf(matchId)
    return input.changes.flatMap(({ teamId }) => {
      const side = teamId === match.homeTeamId ? 'home' : 'away'
      const start = sideStart(match, events, side)
      return start
        ? [{ teamId, lineup: start.lineup, reinforcements: reinforcementsOf(start) }]
        : []
    })
  }
  const before = started()

  function write(changes: typeof input.changes): Promise<boolean> {
    const base = stamp(matchId)
    return send('correctLineups', {
      matchId,
      at: base.at,
      seq: base.seq,
      changes: changes.map((change) => ({ ...change, eventId: MatchEventId.parse(newId()) })),
    })
  }

  if (!(await write(input.changes))) return false
  const after = started()
  remember({
    label: { id: 'change.lineups' },
    undo: () => (sameValue(started(), after) ? write(before) : Promise.resolve(reportStale())),
    redo: () => (sameValue(started(), before) ? write(after) : Promise.resolve(reportStale())),
  })
  return true
}
