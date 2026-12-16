import {
  CommandEnvelope,
  commands,
  idsNamedBy,
  rowKey,
  scopeOf,
  StoredAvailability,
  type CommandName,
  type GroupId,
  type Instant,
  type Player,
  type PlayerId,
  type ResourceName,
  type Row,
  type TrustProfile,
} from '@repo/domain'
import { reachOf, type OutsideRead } from './scope-guard'
import { type BookingTarget, type Probes } from './probes'
import { type Facts, type NetworkFact } from './facts'
import { createMockBackend, type ApiResponse, type OpenAreas } from './backend'
import { type Db, type Deletion, type DeletionKind } from './db'

/*
 * The scoped runner's core (C22.8 part 2, step 5,
 * docs/design/notes/w25-handlers-move.md section 8): a command runs over a
 * copy that holds only what it asked for, never over every row.
 *
 * The handlers are synchronous, so the runner asks, then runs again. The copy
 * answers only what it holds: a key it never looked up, a command id, a
 * probe or a fact it has no answer for throws `Need`, naming the question.
 * The driver answers it (in SQL in the API, from a whole store in the money
 * and trust suite), the copy takes the answer in, and the command runs again
 * from the start on a fresh overlay, with the same clock and the same minted
 * ids. Nothing ever falls back to an answer computed over the copy: over a
 * part, an address would read as free and a trust profile as no games.
 *
 * Before the handler runs, the attempt asks in one batch for what every
 * command reads (the actor, the command id, every key the input names) and
 * then for the extents its declaration reaches (`commandScopes`, resolved by
 * the scope guard's `reachOf`), so most commands need two passes. The guard
 * runs strict: a read outside the declaration throws `OutsideScope`.
 *
 * What the copy holds, and the readers the guard does not watch (they read
 * the store whole), with what makes each answer whole:
 * - `get`, `deletion`, `wasProcessed`: by key; a key not looked up throws.
 * - `rows`: every held row of the resource. Whole for what a command may
 *   scan because each reached group, championship, venue, club and person is
 *   loaded as a whole extent, wider than the guard's `isInside`, which cuts.
 * - The actor's Players (`playersOf`, the guard's `playersOfPerson`): a
 *   person's extent holds every Player linked to them.
 * - A membership by its id (the guard's `membershipPlace`): the Players
 *   holding any key of the input as their membership.
 * - The venues a club runs (the guard's `reachOf`): a club's extent.
 * - `deletions()` (every tombstone) cannot be answered from a part: throws.
 */

/** A question the copy could not answer. */
export type Question =
  /** These keys, in every resource, with their tombstones. */
  | { kind: 'keys'; keys: readonly string[] }
  | { kind: 'processed'; commandId: string }
  /** A person's extent: their Person, every Player linked to them, their own rows, invitations to any of them. */
  | { kind: 'person'; id: string }
  /** The Players holding any of these as their membership (`players.membership_id`). */
  | { kind: 'memberships'; ids: readonly string[] }
  /**
   * Every row of a stored scope: `g:` a group (and the bookings it asked
   * for, which sit in their venue's scope), `k:` a championship no group
   * runs, `v:` a venue, `c:` a club and the venues it runs.
   */
  | { kind: 'extent'; scope: string }
  | { kind: 'probe'; ask: ProbeAsk }
  | { kind: 'fact'; ask: FactAsk }

export type ProbeAsk =
  | { name: 'addressUsers'; address: string }
  | { name: 'codeHolders'; code: string }
  | { name: 'venueInUse'; venueId: string }
  | { name: 'courtInUse'; courtId: string }
  | { name: 'bookingsFor'; target: BookingTarget }
  | { name: 'seriesCups'; seriesId: string }
  | { name: 'venueReach'; actor: string }

export type FactAsk =
  | { name: 'trustProfile'; groupId: GroupId; player: Player }
  | { name: 'attendees'; groupId: GroupId }
  | { name: 'networkCard'; id: string; at: Instant }

/** A probe's answer, by the probe it answers. */
export type ProbeAnswer =
  | { name: 'addressUsers'; value: ReturnType<Probes['addressUsers']> }
  | { name: 'codeHolders'; value: ReturnType<Probes['codeHolders']> }
  | { name: 'venueInUse'; value: boolean }
  | { name: 'courtInUse'; value: boolean }
  | { name: 'bookingsFor'; value: ReturnType<Probes['bookingsFor']> }
  | { name: 'seriesCups'; value: ReturnType<Probes['seriesCups']> }
  | { name: 'venueReach'; value: ReturnType<Probes['venueReach']> }

export type FactAnswer =
  | { name: 'trustProfile'; value: TrustProfile }
  | { name: 'attendees'; value: readonly PlayerId[] }
  | { name: 'networkCard'; value: NetworkFact }

/** A row found by a driver. */
export type Found = { resource: ResourceName; row: Row<ResourceName> }

/** What a driver answers to one question: rows found (each then known by key), and the answer itself. */
export type Answer =
  | { kind: 'rows'; rows: readonly Found[]; deletions: readonly Deletion[] }
  | { kind: 'processed'; done: boolean }
  | { kind: 'probe'; answer: ProbeAnswer }
  | { kind: 'fact'; answer: FactAnswer }

/** Thrown when the copy has no answer: the driver answers `questions` and the command runs again. */
export class Need extends Error {
  constructor(readonly questions: readonly Question[]) {
    super(`The scoped runner needs: ${questions.map(describe).join('; ')}`)
    this.name = 'Need'
  }
}

/** Thrown when a run keeps asking past its bound, or asks again what it was answered. */
export class NeedsLoop extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NeedsLoop'
  }
}

function describe(question: Question): string {
  switch (question.kind) {
    case 'keys':
      return `keys ${question.keys.join(',')}`
    case 'processed':
      return `command ${question.commandId}`
    case 'person':
      return `person ${question.id}`
    case 'memberships':
      return `memberships ${question.ids.join(',')}`
    case 'extent':
      return `extent ${question.scope}`
    case 'probe':
      return `probe ${question.ask.name}`
    case 'fact':
      return `fact ${question.ask.name}`
  }
}

const deletionKinds: readonly DeletionKind[] = [
  'session',
  'competition',
  'group',
  'venue',
  'teamDraft',
]

/** A question's identity: asked twice, the second asking is a loop. */
export function questionKey(question: Question): string {
  switch (question.kind) {
    case 'keys':
      return `keys\u0000${[...question.keys].sort().join('\u0000')}`
    case 'processed':
      return `processed\u0000${question.commandId}`
    case 'person':
      return `person\u0000${question.id}`
    case 'memberships':
      return `memberships\u0000${[...question.ids].sort().join('\u0000')}`
    case 'extent':
      return `extent\u0000${question.scope}`
    case 'probe':
      return `probe\u0000${probeKey(question.ask)}`
    case 'fact':
      return `fact\u0000${factKey(question.ask)}`
  }
}

function probeKey(ask: ProbeAsk): string {
  switch (ask.name) {
    case 'addressUsers':
      return `addressUsers\u0000${ask.address}`
    case 'codeHolders':
      return `codeHolders\u0000${ask.code}`
    case 'venueInUse':
      return `venueInUse\u0000${ask.venueId}`
    case 'courtInUse':
      return `courtInUse\u0000${ask.courtId}`
    case 'bookingsFor':
      return `bookingsFor\u0000${JSON.stringify([
        [...(ask.target.sessions ?? [])].sort(),
        [...(ask.target.competitions ?? [])].sort(),
        ask.target.group ?? null,
      ])}`
    case 'seriesCups':
      return `seriesCups\u0000${ask.seriesId}`
    case 'venueReach':
      return `venueReach\u0000${ask.actor}`
  }
}

function factKey(ask: FactAsk): string {
  switch (ask.name) {
    case 'trustProfile':
      /* The Player row is part of the question: the fact reads its Person through it. */
      return `trustProfile\u0000${ask.groupId}\u0000${JSON.stringify(ask.player)}`
    case 'attendees':
      return `attendees\u0000${ask.groupId}`
    case 'networkCard':
      return `networkCard\u0000${ask.id}\u0000${ask.at}`
  }
}

type Held = { row: Row<ResourceName> | undefined }

/**
 * What a scoped run has read so far, kept across its passes: rows by key
 * (found or known absent), tombstones by key, command ids, extents and the
 * answers to probes and facts. A driver fills it; a pass reads it through
 * `Pass`.
 */
/** What a copy answers for a key it was never asked. */
export const notAsked: unique symbol = Symbol('notAsked')

export class ScopedCopy {
  readonly rows = new Map<ResourceName, Map<string, Held>>()
  /** Keys looked up in every resource. */
  readonly keysKnown = new Set<string>()
  readonly deletions = new Map<string, Deletion>()
  readonly processed = new Map<string, boolean>()
  /** Questions answered, by `questionKey`: extents, people, memberships, probes, facts. */
  readonly answered = new Map<string, Answer>()

  private table(resource: ResourceName): Map<string, Held> {
    let table = this.rows.get(resource)
    if (table === undefined) this.rows.set(resource, (table = new Map<string, Held>()))
    return table
  }

  /** Take in a driver's answer to a question. Answers whether anything was learnt. */
  take(question: Question, answer: Answer): boolean {
    const key = questionKey(question)
    const before = this.answered.size + this.keysKnown.size + this.processed.size
    if (answer.kind === 'rows') {
      for (const found of answer.rows) {
        /* Rows come unparsed: a post of shape 18 is read under the old name (C30.15). */
        const row =
          found.resource === 'availabilities'
            ? (StoredAvailability.safeParse(found.row).data ?? found.row)
            : found.row
        this.table(found.resource).set(rowKey(found.resource, row), { row })
      }
      for (const deletion of answer.deletions) {
        this.deletions.set(`${deletion.kind}\u0000${deletion.id}`, deletion)
      }
    }
    if (answer.kind === 'probe') this.admitProbeRows(answer.answer)
    switch (question.kind) {
      case 'keys':
        for (const one of question.keys) this.keysKnown.add(one)
        break
      case 'processed':
        if (answer.kind === 'processed') this.processed.set(question.commandId, answer.done)
        break
      case 'person':
      case 'memberships':
      case 'extent':
      case 'probe':
      case 'fact':
        this.answered.set(key, answer)
    }
    return this.answered.size + this.keysKnown.size + this.processed.size > before
  }

  /** A probe's rows are read by key afterwards (a court given back, an address's users). */
  private admitProbeRows(answer: ProbeAnswer): void {
    const put = (resource: ResourceName, rows: readonly Row<ResourceName>[]): void => {
      for (const row of rows) this.table(resource).set(rowKey(resource, row), { row })
    }
    switch (answer.name) {
      case 'addressUsers':
        put('sessions', answer.value.sessions)
        put('competitions', answer.value.competitions)
        break
      case 'codeHolders':
        put('people', answer.value.people)
        put('players', answer.value.players)
        break
      case 'bookingsFor':
        put('bookings', answer.value)
        break
      case 'seriesCups':
        put('competitions', answer.value)
        break
      case 'venueReach':
        put('groups', answer.value.adminOf)
        put('clubs', answer.value.managerOf)
        break
      case 'venueInUse':
      case 'courtInUse':
        break
    }
  }

  get(resource: ResourceName, key: string): Row<ResourceName> | undefined {
    const found = this.lookup(resource, key)
    if (found === notAsked) throw new Need([{ kind: 'keys', keys: [key] }])
    return found
  }

  /** A row, `undefined` when it is known to be absent, or `notAsked` when its key was never asked. */
  lookup(resource: ResourceName, key: string): Row<ResourceName> | undefined | typeof notAsked {
    const held = this.rows.get(resource)?.get(key)
    if (held !== undefined) return held.row
    return this.keysKnown.has(key) ? undefined : notAsked
  }

  deletion(kind: DeletionKind, id: string): Deletion | undefined {
    const found = this.deletionLookup(kind, id)
    if (found === notAsked) throw new Need([{ kind: 'keys', keys: [id] }])
    return found
  }

  deletionLookup(kind: DeletionKind, id: string): Deletion | undefined | typeof notAsked {
    const found = this.deletions.get(`${kind}\u0000${id}`)
    if (found !== undefined) return found
    return this.keysKnown.has(id) ? undefined : notAsked
  }

  wasProcessed(commandId: string): boolean {
    const done = this.processed.get(commandId)
    if (done === undefined) throw new Need([{ kind: 'processed', commandId }])
    return done
  }

  /** Every held row of a resource. */
  held(resource: ResourceName): Row<ResourceName>[] {
    const found: Row<ResourceName>[] = []
    for (const held of this.rows.get(resource)?.values() ?? []) {
      if (held.row !== undefined) found.push(held.row)
    }
    return found
  }

  has(question: Question): boolean {
    switch (question.kind) {
      case 'keys':
        return question.keys.every((key) => this.keysKnown.has(key))
      case 'processed':
        return this.processed.has(question.commandId)
      case 'person':
      case 'memberships':
      case 'extent':
      case 'probe':
      case 'fact':
        return this.answered.has(questionKey(question))
    }
  }

  /** The answer to a probe asked before; asks otherwise. */
  probe(ask: ProbeAsk): ProbeAnswer {
    const answer = this.answered.get(questionKey({ kind: 'probe', ask }))
    if (answer?.kind !== 'probe') throw new Need([{ kind: 'probe', ask }])
    return answer.answer
  }

  /** The answer to a fact asked before; asks otherwise. */
  fact(ask: FactAsk): FactAnswer {
    const answer = this.answered.get(questionKey({ kind: 'fact', ask }))
    if (answer?.kind !== 'fact') throw new Need([{ kind: 'fact', ask }])
    return answer.answer
  }
}

type Put = { row: Row<ResourceName> } | { gone: true }

/**
 * One run of the command over the copy: what it writes is its own, and is
 * dropped when the run asks for more. `puts`, `deletions` and `processed`
 * have the shape of the API's overlay, which stores them.
 */
export class Pass {
  readonly puts = new Map<ResourceName, Map<string, Put>>()
  readonly deletions = new Map<string, Deletion | null>()
  readonly processed = new Set<string>()
  /*
   * Keys the copy was never asked, read as absent so the run goes on and
   * finds the rest: a command that checks forty fixture ids asks them in one
   * batch, not forty passes. A pass that missed anything is thrown away.
   */
  readonly missed = new Set<string>()

  constructor(readonly copy: ScopedCopy) {}

  private own(resource: ResourceName): Map<string, Put> {
    let table = this.puts.get(resource)
    if (table === undefined) this.puts.set(resource, (table = new Map<string, Put>()))
    return table
  }

  get(resource: ResourceName, key: string): Row<ResourceName> | undefined {
    const put = this.puts.get(resource)?.get(key)
    if (put !== undefined) return 'row' in put ? put.row : undefined
    const found = this.copy.lookup(resource, key)
    if (found !== notAsked) return found
    this.missed.add(key)
    return undefined
  }

  rows(resource: ResourceName): Row<ResourceName>[] {
    const own = this.puts.get(resource)
    const result: Row<ResourceName>[] = []
    for (const row of this.copy.held(resource)) {
      if (own?.has(rowKey(resource, row)) !== true) result.push(row)
    }
    for (const put of own?.values() ?? []) if ('row' in put) result.push(put.row)
    return result
  }

  db(): Db {
    const view: Db = {
      rows: <Name extends ResourceName>(name: Name) => this.rows(name) as Row<Name>[],
      get: <Name extends ResourceName>(name: Name, key: string) =>
        this.get(name, key) as Row<Name> | undefined,
      put: (name, row) => {
        this.own(name).set(rowKey(name, row), { row })
      },
      remove: (name, key) => {
        this.own(name).set(key, { gone: true })
      },
      wasProcessed: (commandId) =>
        this.processed.has(commandId) || this.copy.wasProcessed(commandId),
      markProcessed: (commandId) => {
        this.processed.add(commandId)
      },
      deletions: () => {
        throw new Error(
          'Every tombstone was asked of a scoped run, which holds only part of the store',
        )
      },
      deletion: (kind, id) => {
        const mine = this.deletions.get(`${kind}\u0000${id}`)
        if (mine !== undefined) return mine ?? undefined
        const found = this.copy.deletionLookup(kind, id)
        if (found !== notAsked) return found
        this.missed.add(id)
        return undefined
      },
      markDeleted: (deletion) => {
        this.deletions.set(`${deletion.kind}\u0000${deletion.id}`, deletion)
      },
      unmarkDeleted: (kind, id) => {
        this.deletions.set(`${kind}\u0000${id}`, null)
      },
      sync() {
        /* The driver loads; nothing to take in. */
      },
      commit() {
        /* The driver stores the difference. */
      },
    }
    return view
  }
}

/** A driver answered another question than the one asked: a bug in the driver. */
function mismatch(asked: string, answered: string): never {
  throw new Error(`Asked ${asked}, answered ${answered}`)
}

/** The ports of a pass: each answers only from the copy, and asks otherwise. */
function portsOf(copy: ScopedCopy): { probes: Probes; facts: Facts } {
  return {
    probes: {
      addressUsers(address) {
        const found = copy.probe({ name: 'addressUsers', address })
        return found.name === 'addressUsers' ? found.value : mismatch('addressUsers', found.name)
      },
      codeHolders(code) {
        const found = copy.probe({ name: 'codeHolders', code })
        return found.name === 'codeHolders' ? found.value : mismatch('codeHolders', found.name)
      },
      venueInUse(venueId) {
        const found = copy.probe({ name: 'venueInUse', venueId })
        return found.name === 'venueInUse' ? found.value : mismatch('venueInUse', found.name)
      },
      courtInUse(courtId) {
        const found = copy.probe({ name: 'courtInUse', courtId })
        return found.name === 'courtInUse' ? found.value : mismatch('courtInUse', found.name)
      },
      bookingsFor(target) {
        const found = copy.probe({ name: 'bookingsFor', target })
        return found.name === 'bookingsFor' ? found.value : mismatch('bookingsFor', found.name)
      },
      seriesCups(seriesId) {
        const found = copy.probe({ name: 'seriesCups', seriesId })
        if (found.name !== 'seriesCups') return mismatch('seriesCups', found.name)
        /* The guard lets these championships be read whole: their stored scopes must be held whole. */
        const extents: Question[] = found.value
          .map((cup) => ({
            kind: 'extent' as const,
            scope: cup.groupId === undefined ? `k:${cup.id}` : `g:${cup.groupId}`,
          }))
          .filter((extent) => !copy.has(extent))
        if (extents.length > 0) throw new Need(extents)
        return found.value
      },
      venueReach(actor) {
        const found = copy.probe({ name: 'venueReach', actor })
        return found.name === 'venueReach' ? found.value : mismatch('venueReach', found.name)
      },
    },
    facts: {
      trustProfile(groupId, player) {
        const found = copy.fact({ name: 'trustProfile', groupId, player })
        return found.name === 'trustProfile' ? found.value : mismatch('trustProfile', found.name)
      },
      attendees(groupId) {
        const found = copy.fact({ name: 'attendees', groupId })
        return found.name === 'attendees' ? new Set(found.value) : mismatch('attendees', found.name)
      },
      networkCard(id, at) {
        const found = copy.fact({ name: 'networkCard', id, at })
        return found.name === 'networkCard' ? found.value : mismatch('networkCard', found.name)
      },
    },
  }
}

/** What a scoped run is given. */
export type ScopedCommand = {
  name: string
  body: unknown
  actorId: string | null
  /** The command's clock: the same in every pass. */
  at: Date
  /** Ids to hand out first, in order (a replay's); more are minted with `mint`. */
  minted?: readonly string[]
  mint: () => string
  simulatedChecks?: boolean
  /** Mint a person's code here (`Context.mintsCodes`): from `mint`'s ids, so a replay keeps it. */
  mintsCodes?: boolean
  open?: Partial<OpenAreas>
  /** Told each read outside the declaration, before it throws. */
  outside?: (read: OutsideRead) => void
}

/** A finished pass: what it answered, what it wrote, the ids it took and the resources it said it changed. */
type PassResult = {
  response: ApiResponse
  pass: Pass
  minted: string[]
  changed: Set<ResourceName>
}

/** A finished scoped run: the answer, the last pass's writes, the ids it took, and how many passes. */
export type ScopedOutcome = PassResult & { passes: number }

/** What a run asks before its handler: who acts, the command id, and every key the input names. */
function firstQuestions(command: ScopedCommand, held: ScopedCopy): Question[] {
  const questions: Question[] = []
  if (command.actorId !== null) {
    const person: Question = { kind: 'person', id: command.actorId }
    if (!held.has(person)) questions.push(person)
  }
  const envelope = CommandEnvelope.safeParse(command.body)
  if (!envelope.success) return questions
  const processed: Question = { kind: 'processed', commandId: envelope.data.commandId }
  if (!held.has(processed)) questions.push(processed)
  const keys = new Set<string>()
  idsNamedBy(envelope.data.input, keys)
  const unknown = [...keys].filter((key) => !held.keysKnown.has(key)).sort()
  if (unknown.length > 0) {
    questions.push({ kind: 'keys', keys: unknown })
    questions.push({ kind: 'memberships', ids: unknown })
  }
  return questions
}

function isCommandName(name: string): name is CommandName {
  return Object.hasOwn(commands, name)
}

/** The extents the command's declaration reaches, not yet held. */
function extentQuestions(command: ScopedCommand, held: ScopedCopy): Question[] {
  if (!isCommandName(command.name)) return []
  const envelope = CommandEnvelope.safeParse(command.body)
  if (!envelope.success) return []
  const input = commands[command.name].input.safeParse(envelope.data.input)
  if (!input.success) return []
  const raw = {
    get: <Name extends ResourceName>(name: Name, key: string) =>
      held.get(name, key) as Row<Name> | undefined,
    rows: <Name extends ResourceName>(name: Name) => held.held(name) as Row<Name>[],
  }
  const selves = new Set<string>()
  if (command.actorId !== null) {
    selves.add(command.actorId)
    for (const player of held.held('players') as Row<'players'>[]) {
      if (player.personId === command.actorId) selves.add(player.id)
    }
  }
  const reach = reachOf(raw, scopeOf(command.name, input.data as never), selves)
  const wanted: Question[] = []
  for (const group of reach.groups) wanted.push({ kind: 'extent', scope: `g:${group}` })
  for (const competition of reach.competitions) {
    const row = raw.get('competitions', competition)
    wanted.push({
      kind: 'extent',
      scope: row?.groupId === undefined ? `k:${competition}` : `g:${row.groupId}`,
    })
  }
  for (const venue of reach.venues) wanted.push({ kind: 'extent', scope: `v:${venue}` })
  for (const club of reach.clubs) wanted.push({ kind: 'extent', scope: `c:${club}` })
  for (const person of reach.persons) wanted.push({ kind: 'person', id: person })
  const seen = new Set<string>()
  return wanted.filter((question) => {
    const key = questionKey(question)
    if (seen.has(key) || held.has(question)) return false
    seen.add(key)
    return true
  })
}

/**
 * One pass: ask what is missing, or run the command over the copy. Throws
 * `Need` with what to answer; anything else it throws is the run's end
 * (`OutsideScope` is a bug in a declaration, never a refusal).
 */
export function scopedPass(command: ScopedCommand, copy: ScopedCopy, minted: string[]): PassResult {
  const first = firstQuestions(command, copy)
  if (first.length > 0) throw new Need(first)
  const extents = extentQuestions(command, copy)
  if (extents.length > 0) throw new Need(extents)
  const pass = new Pass(copy)
  const changed = new Set<ResourceName>()
  const told: OutsideRead[] = []
  function tell(): void {
    for (const read of told) command.outside?.(read)
  }
  let taken = 0
  const backend = createMockBackend({
    db: pass.db(),
    now: () => command.at,
    newId() {
      const id = minted[taken] ?? command.minted?.[taken] ?? command.mint()
      if (taken >= minted.length) minted.push(id)
      taken += 1
      return id
    },
    signals: {
      publish(names) {
        for (const name of names) changed.add(name)
      },
    },
    simulatedChecks: command.simulatedChecks === true,
    mintsCodes: command.mintsCodes === true,
    open: command.open ?? {},
    scopeGuard: { mode: 'strict', outside: (read) => told.push(read) },
    ports: portsOf(copy),
  })
  let response: ReturnType<typeof backend.execute>
  try {
    response = backend.execute(command.name, command.body, command.actorId)
  } catch (error) {
    /*
     * What a pass that read a key as absent throws or tells is not the run's,
     * nor what it went on to ask: ask the keys, then run again.
     */
    if (pass.missed.size > 0) throw new Need([{ kind: 'keys', keys: [...pass.missed] }])
    tell()
    throw error
  }
  if (pass.missed.size > 0) throw new Need([{ kind: 'keys', keys: [...pass.missed] }])
  tell()
  return { response, pass, minted: minted.slice(0, taken), changed }
}

/** At most this many passes: a pass learns every key it reads, so passes count how deep reads chain, not how many there are. */
export const maxScopedPasses = 24

/** Take in a driver's answers; a batch that teaches nothing is a loop. */
export function takeAnswers(
  copy: ScopedCopy,
  questions: readonly Question[],
  answers: readonly Answer[],
): void {
  let any = false
  for (const [index, question] of questions.entries()) {
    const answer = answers[index]
    if (answer === undefined) throw new NeedsLoop(`No answer to ${describe(question)}`)
    if (copy.take(question, answer)) any = true
  }
  if (!any) {
    throw new NeedsLoop(`Asked again what was answered: ${questions.map(describe).join('; ')}`)
  }
}

/** Run a command over a copy, answering its questions with `answer`, synchronously. */
export function runScopedSync(
  command: ScopedCommand,
  copy: ScopedCopy,
  answer: (questions: readonly Question[]) => readonly Answer[],
): ScopedOutcome {
  const minted: string[] = []
  for (let passes = 1; passes <= maxScopedPasses; passes += 1) {
    try {
      return { ...scopedPass(command, copy, minted), passes }
    } catch (error) {
      if (!(error instanceof Need)) throw error
      takeAnswers(copy, error.questions, answer(error.questions))
    }
  }
  throw new NeedsLoop(`${command.name} asked more than ${String(maxScopedPasses)} times`)
}

/** Run a command over a copy, answering its questions with `answer` (the API's, in SQL). */
export async function runScoped(
  command: ScopedCommand,
  copy: ScopedCopy,
  answer: (questions: readonly Question[]) => Promise<readonly Answer[]>,
): Promise<ScopedOutcome> {
  const minted: string[] = []
  for (let passes = 1; passes <= maxScopedPasses; passes += 1) {
    try {
      return { ...scopedPass(command, copy, minted), passes }
    } catch (error) {
      if (!(error instanceof Need)) throw error
      takeAnswers(copy, error.questions, await answer(error.questions))
    }
  }
  throw new NeedsLoop(`${command.name} asked more than ${String(maxScopedPasses)} times`)
}

export { deletionKinds }
