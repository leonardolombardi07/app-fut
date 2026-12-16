import {
  CommandEnvelope,
  commands,
  resourceNames,
  scopeOf,
  type CommandName,
  type ResourceName,
  type ScopeRef,
} from '@repo/domain'
import {
  Need,
  NeedsLoop,
  ScopedCopy,
  maxScopedPasses,
  mintsCodesFor,
  scopedPass,
  takeAnswers,
  wasApplied,
  type Answer,
  type ApiResponse,
  type Pass,
  type Question,
  type ScopedCommand,
} from '@repo/rules'
import { note } from './context'
import { newEntityId } from './entity-id'
import { answer, scopedBase, type Loaded } from './scoped-load'
import { readStart, ScopeCopies, type RunStart } from './scoped-copies'
import { scopeWatch } from './scope-watch'
import { database, text, textOrNull, whole, type Queryable, type Row } from './sql'
import {
  Importing,
  Outdated,
  ReplayRefused,
  openAreas,
  rowShape,
  simulatedChecks,
  type Arrival,
  type WriteOptions,
  type Written,
} from './store'
import {
  Again,
  Behind,
  EngineSwitched,
  Overlay,
  addressScope,
  changesOf,
  effectOf,
  maxAttempts,
  pgArray,
  sqlState,
  storePlan,
  syncTyped,
  tableName,
  takeLocks,
  type Planned,
} from './typed-store'

/*
 * The scoped runner (C22.8 part 2, step 5, slice 1;
 * docs/design/notes/w25-handlers-move.md section 8): a command runs over the
 * rows it asks for, read in SQL in its own transaction after its locks,
 * never over every row. Beside the typed engine's `typedWrite`, whose
 * contract it keeps (the same locks, versions, plan and store); `execute`
 * does not use it yet (step 6 runs it as a shadow, step 7 switches).
 *
 * The handlers are synchronous, so it asks, then runs again (`scopedPass`):
 * a pass that needs a row, a command id, an extent, a probe or a fact
 * throws `Need`; the runner answers it in SQL (`scoped-load.ts`) and runs
 * the command again from the start with the same clock and the same ids.
 * The plan asks the same way: every row it writes is read first, so its
 * version is checked. The guard is strict here, and only here: over part of
 * the store a read outside the declaration would answer wrong, so it is a
 * `500` and a `scope.outside` line, never a quiet answer.
 */

/**
 * What a caller may give a run beside the arrival: the clock and the ids of
 * the run it is compared with (the shadow of step 6 and the proofs), so a
 * plan that creates a row is the same plan; and a hook told every batch of
 * questions with the answers read for them.
 */
export type ScopedGiven = {
  at?: Date
  minted?: readonly string[]
  answered?: (questions: readonly Question[], answers: readonly Answer[]) => void
  /** The copies scopes are read from: this instance's by default, `null` to read every scope whole. */
  copies?: ScopeCopies | null
}

/** This instance's copies of the scopes it ran on (`scoped-copies.ts`). */
export const scopeCopies = new ScopeCopies()

/** What one run planned, or answered without writing. */
export type Ran =
  | { kind: 'answered'; response: ApiResponse; repeated: boolean; passes: number }
  | {
      kind: 'planned'
      response: ApiResponse
      repeated: boolean
      passes: number
      planned: Planned
      effect: ReturnType<typeof effectOf>
    }

/** A pass's writes on an overlay over what was read, which `changesOf` and `effectOf` read. */
function overlayOf(pass: Pass, loaded: Loaded, copy: ScopedCopy): Overlay {
  const overlay = new Overlay(scopedBase(loaded, copy))
  for (const [resource, puts] of pass.puts) overlay.puts.set(resource, new Map(puts))
  for (const [key, deletion] of pass.deletions) {
    const [kind = '', id = ''] = key.split('\u0000')
    overlay.deletions.set(`${kind}:${id}`, deletion)
  }
  for (const commandId of pass.processed) overlay.processed.add(commandId)
  return overlay
}

/** Keys the run wrote that it never read: the plan needs their stored versions. */
function unreadWrites(pass: Pass, loaded: Loaded, copy: ScopedCopy): string[] {
  const unread = new Set<string>()
  for (const [resource, puts] of pass.puts) {
    for (const key of puts.keys()) {
      if (loaded.get(resource)?.get(key) === undefined && !copy.keysKnown.has(key)) unread.add(key)
    }
  }
  return [...unread]
}

/**
 * Whether the caller's command was applied before this run, by the handlers'
 * own rule (`wasApplied`: the caller's key, then the bare id), over what the
 * run asked. Asking the bare id alone missed every caller's resend.
 */
function repeatedIn(copy: ScopedCopy, actorId: string | null, commandId: string): boolean {
  return wasApplied({ wasProcessed: (id) => copy.processed.get(id) === true }, actorId, commandId)
}

/**
 * What the first pass will be followed by, asked with it so the run reads
 * once: the whole of each scope the command locked (its reach, nearly
 * always), and the person part of each other Player that is the one who
 * acts. Through the copies these cost no row when the copies are current;
 * otherwise they read what the second pass would have.
 */
function ahead(
  start: RunStart | undefined,
  asked: readonly Question[],
  actorId: string | null,
): Question[] {
  if (start === undefined) return []
  const extra: Question[] = []
  function has(question: Question): boolean {
    return asked.some((one) => JSON.stringify(one) === JSON.stringify(question))
  }
  for (const scope of start.locked) {
    const question: Question = { kind: 'extent', scope }
    if (!has(question)) extra.push(question)
  }
  for (const id of actorId === null ? [] : (start.selves.get(actorId) ?? [])) {
    const question: Question = { kind: 'person', id }
    if (!has(question)) extra.push(question)
  }
  return extra
}

/** Run, answer what it asks, run again; then plan, answering what the plan asks the same way. */
async function runAndPlan(
  tx: Queryable,
  command: ScopedCommand,
  commandId: string,
  answered: ScopedGiven['answered'],
  copies: ScopeCopies | undefined,
  start: RunStart | undefined,
): Promise<Ran> {
  const copy = new ScopedCopy()
  const loaded: Loaded = new Map()
  const minted: string[] = []
  for (let passes = 1; passes <= maxScopedPasses; passes += 1) {
    try {
      const result = scopedPass(command, copy, minted)
      const repeated = repeatedIn(copy, command.actorId, commandId)
      if (result.response.status !== 204) {
        return { kind: 'answered', response: result.response, repeated, passes }
      }
      /* The plan reads each written row as stored: ask every one not read yet, at once. */
      const unread = unreadWrites(result.pass, loaded, copy)
      if (unread.length > 0) throw new Need([{ kind: 'keys', keys: unread }])
      const overlay = overlayOf(result.pass, loaded, copy)
      const plan = changesOf(overlay)
      const effect = effectOf(plan, overlay, result.minted.length)
      return {
        kind: 'planned',
        response: result.response,
        repeated,
        passes,
        planned: { plan, changed: result.changed, minted: result.minted, at: command.at },
        effect,
      }
    } catch (error) {
      if (!(error instanceof Need)) throw error
      const questions =
        passes === 1
          ? [...error.questions, ...ahead(start, error.questions, command.actorId)]
          : error.questions
      const answers = await answer(tx, loaded, questions, copies, start, (scope) =>
        copy.has({ kind: 'extent', scope }),
      )
      answered?.(questions, answers)
      takeAnswers(copy, questions, answers)
    }
  }
  throw new NeedsLoop(`${command.name} asked more than ${String(maxScopedPasses)} times`)
}

/**
 * The head, checked as the typed engine checks it, without reading any row;
 * with copies, read with the heads they are judged by (`readStart`).
 */
async function checkHead(
  tx: Queryable,
  copies: ScopeCopies | undefined,
  scopes: readonly string[],
  actor: string | null,
): Promise<{ seq: number; epoch: string; start: RunStart | undefined }> {
  if (copies === undefined) {
    const [meta] = await tx.query(
      'SELECT seq, epoch, shape, importing, engine, typed_seq FROM store_meta WHERE id = 1',
    )
    if (!meta) throw new Error('The store was not set up')
    return { ...checkMeta(meta), start: undefined }
  }
  const start = await readStart(tx, copies, scopes, actor)
  return { ...checkMeta(start.meta), start }
}

/** The head as the typed engine checks it, from `store_meta`'s row (`seq, epoch, shape, importing, engine, typed_seq`). */
export function checkMeta(meta: Row): { seq: number; epoch: string } {
  if (text(meta, 'engine') !== 'typed') throw new EngineSwitched('rows')
  const seq = whole(meta, 'seq')
  if (whole(meta, 'typed_seq') < seq) throw new Behind()
  const shape = whole(meta, 'shape')
  if (shape > rowShape.reads) throw new Outdated(shape)
  if (textOrNull(meta, 'importing') !== null) throw new Importing()
  return { seq, epoch: text(meta, 'epoch') }
}

/**
 * What a command's declaration says it writes, before anything is read
 * (`ScopeWrite` in `@repo/domain`): the groups its `core` and `whole` name
 * (a group it creates too), the actor's Person, the address lock; and
 * the memberships and people whose scopes one statement resolves.
 */
type DeclaredLocks = { scopes: string[]; memberships: string[]; people: string[] }

function isCommandName(name: string): name is CommandName {
  return Object.hasOwn(commands, name)
}

function declaredLocks(name: string, input: unknown, actor: string | null): DeclaredLocks {
  const locks: DeclaredLocks = { scopes: [], memberships: [], people: [] }
  if (!isCommandName(name)) return locks
  const parsed = commands[name].input.safeParse(input)
  if (!parsed.success) return locks
  /* Sound: `name` selected the schema that produced `parsed.data`. */
  const ask = scopeOf(name, parsed.data as never)
  function place(ref: ScopeRef): void {
    if ('group' in ref) locks.scopes.push(`g:${ref.group}`)
    else if ('membership' in ref) locks.memberships.push(ref.membership)
  }
  for (const ref of [...(ask.core ?? []), ...(ask.whole ?? [])]) place(ref)
  for (const write of ask.writes ?? []) {
    if (write === 'me') {
      if (actor !== null) locks.scopes.push(`p:${actor}`)
    } else if (write === 'address') locks.scopes.push(addressScope)
    else {
      for (const person of ask.people ?? []) {
        if (typeof person === 'string') locks.people.push(person)
        else if ('membership' in person) locks.memberships.push(person.membership)
      }
    }
  }
  return locks
}

/**
 * The first guess of the scopes a command writes: those of the rows its input
 * names (a person's aside, as `guessScopes` does), the address lock when it
 * gives an address, and what its declaration says it writes
 * (`declaredLocks`). Read before the locks, so only to choose them: what the
 * command runs on is read after, and a plan outside them runs again.
 */
async function guessScopes(
  tx: Queryable,
  name: string,
  input: unknown,
  actor: string | null,
  copies: ScopeCopies | undefined,
): Promise<string[]> {
  const keys = new Set<string>()
  const named = { address: false }
  function walk(value: unknown): void {
    if (typeof value === 'string') keys.add(value)
    else if (Array.isArray(value)) for (const inner of value) walk(inner)
    else if (typeof value === 'object' && value !== null) {
      if ('slug' in value) named.address = true
      for (const inner of Object.values(value)) walk(inner)
    }
  }
  walk(input)
  const declared = declaredLocks(name, input, actor)
  const found = new Set<string>([...declared.scopes, ...(named.address ? [addressScope] : [])])
  if (declared.memberships.length > 0 || declared.people.length > 0) {
    /* A membership's group by `players_by_membership`; a named person's own scopes. */
    const records = await tx.query(
      `SELECT scope FROM players WHERE NOT gone AND (body->>'membershipId' = ANY($1::text[]) OR key = ANY($1::text[]))
       UNION SELECT scope FROM people WHERE key = ANY($2::text[])
       UNION SELECT 'p:' || (body->>'personId') FROM players WHERE key = ANY($2::text[]) AND body->>'personId' IS NOT NULL
       UNION SELECT scope FROM players WHERE key = ANY($2::text[]) AND scope LIKE 'p:%'`,
      [pgArray(declared.memberships), pgArray(declared.people)],
    )
    for (const record of records) found.add(text(record, 'scope'))
  }
  /* The copies know where the rows they hold live: no statement, as the typed engine guesses from its cache. */
  const held = copies?.guess(keys) ?? []
  if (held.length > 0) return [...new Set([...found, ...held])].sort()
  if (keys.size > 0) {
    const parts = resourceNames.map(
      (resource: ResourceName) =>
        `SELECT scope FROM ${tableName(resource)} WHERE key = ANY($1::text[])`,
    )
    for (const record of await tx.query(parts.join('\nUNION\n'), [pgArray([...keys])])) {
      const scope = text(record, 'scope')
      if (!scope.startsWith('p:')) found.add(scope)
    }
  }
  return [...found].sort()
}

function parsedBody(arrival: Arrival): unknown {
  if (arrival.body === '') return null
  try {
    return JSON.parse(arrival.body) as unknown
  } catch {
    return null
  }
}

/**
 * Run a command through the scoped runner and store what it changed, as
 * `typedWrite` does for an arrival: the same answer, rows, change feed,
 * subjects and log line. Upgrades and the operator's changes stay on
 * `typedWrite`, which holds everything for them.
 */
export async function scopedWrite(
  origin: string | null,
  options: WriteOptions & { arrival: Arrival },
  given: ScopedGiven = {},
): Promise<Written & { passes: number }> {
  const { arrival, replay, dryRun } = options
  const body = parsedBody(arrival)
  const envelope = CommandEnvelope.safeParse(body)
  /* A replay holds everything, as in the typed engine: it is rare and touches anything. */
  let exclusive = replay !== undefined
  let held: string[] | undefined
  const reasons: string[] = []
  let waited = { global: 0, scopes: 0, head: 0 }
  for (let attempt = 1; ; attempt += 1) {
    if (attempt >= 3) exclusive = true
    const written: Omit<Written, 'response'> = {
      seq: 0,
      rows: 0,
      skipped: false,
      made: 0,
      repeated: false,
      effect: undefined,
      head: 0,
      wrote: [],
      signals: [],
    }
    let passes = 0
    try {
      const response = await database().transaction(async (tx) => {
        const copies = given.copies === null ? undefined : (given.copies ?? scopeCopies)
        held ??= await guessScopes(
          tx,
          arrival.name,
          envelope.success ? envelope.data.input : null,
          arrival.actor,
          copies,
        )
        const locks = await takeLocks(tx, exclusive, held)
        waited = {
          ...waited,
          global: waited.global + locks.global,
          scopes: waited.scopes + locks.scopes,
        }
        const head = await checkHead(tx, copies, exclusive ? [] : held, arrival.actor)
        written.head = head.seq
        if (head.epoch === replay?.lostEpoch) {
          throw new ReplayRefused(
            'sameEpoch',
            'This store still has the epoch of the store the commands were read from: change the epoch first (backend.mjs epoch), straight after the restore',
          )
        }
        const command: ScopedCommand = {
          name: arrival.name,
          body,
          actorId: arrival.actor,
          at: replay?.at ?? given.at ?? new Date(),
          ...(replay === undefined
            ? given.minted === undefined
              ? {}
              : { minted: given.minted }
            : { minted: replay.minted }),
          mint: newEntityId,
          simulatedChecks: simulatedChecks(),
          mintsCodes: mintsCodesFor(replay?.minted),
          open: openAreas(),
          ...(scopeWatch.outside === undefined ? {} : { outside: scopeWatch.outside }),
        }
        const ran = await runAndPlan(
          tx,
          command,
          envelope.success ? envelope.data.commandId : arrival.commandId,
          given.answered,
          copies,
          head.start,
        )
        passes = ran.passes
        written.repeated = ran.repeated
        if (ran.kind === 'answered') return ran.response
        const { planned } = ran
        written.made = planned.minted.length
        written.effect = ran.effect
        if (
          replay !== undefined &&
          !ran.repeated &&
          planned.minted.length !== replay.minted.length
        ) {
          throw new ReplayRefused(
            'idMismatch',
            `The command asked for ${String(planned.minted.length)} ids and the log has ${String(replay.minted.length)}: the rules changed since it was applied`,
          )
        }
        if (!exclusive) {
          const scopes = held
          const outside = planned.plan.scopes.filter((scope) => !scopes.includes(scope))
          if (outside.length > 0) throw new Again('scope', outside)
        }
        if (dryRun) return ran.response
        await storePlan(tx, origin, options, planned, written, (ms) => {
          waited = { ...waited, head: waited.head + ms }
        })
        return ran.response
      })
      note({
        engine: 'scoped',
        scopes: exclusive ? ['*'] : (held ?? []),
        lockWaitGlobalMs: Math.round(waited.global),
        lockWaitScopesMs: Math.round(waited.scopes),
        headWaitMs: Math.round(waited.head),
        attempts: attempt,
        passes,
        ...(reasons.length > 0 ? { retried: reasons.join(',') } : {}),
        ...(written.rows > 0 ? { changeSeq: written.seq, rowsChanged: written.rows } : {}),
      })
      return { response, ...written, passes }
    } catch (error) {
      if (attempt >= maxAttempts) throw error
      if (error instanceof Again) {
        reasons.push(error.reason)
        if (error.reason === 'behind') await syncTyped()
        held = [...new Set([...(held ?? []), ...error.scopes])].sort()
        continue
      }
      if (error instanceof Behind) {
        reasons.push('behind')
        await syncTyped()
        continue
      }
      const state = sqlState(error)
      if (state === '40P01' || state === '40001') {
        reasons.push('deadlock')
        continue
      }
      if (state === '23505') {
        reasons.push('unique')
        continue
      }
      throw error
    }
  }
}

/**
 * The shadow's run (step 6, `shadow.ts`): plan `arrival` through the scoped
 * runner inside `tx`, the real write's transaction before it stores, with
 * the real run's clock and ids, storing nothing. It reads under the locks the
 * real write holds and through this instance's copies, as the switch will;
 * `held` is what the scoped runner would have locked itself.
 */
export async function shadowPlan(
  tx: Queryable,
  arrival: Arrival,
  at: Date,
  minted: readonly string[],
): Promise<{ ran: Ran; held: string[] }> {
  const body = parsedBody(arrival)
  const envelope = CommandEnvelope.safeParse(body)
  const held = await guessScopes(
    tx,
    arrival.name,
    envelope.success ? envelope.data.input : null,
    arrival.actor,
    scopeCopies,
  )
  const head = await checkHead(tx, scopeCopies, held, arrival.actor)
  const command: ScopedCommand = {
    name: arrival.name,
    body,
    actorId: arrival.actor,
    at,
    minted,
    mint: newEntityId,
    simulatedChecks: simulatedChecks(),
    mintsCodes: true,
    open: openAreas(),
  }
  const ran = await runAndPlan(
    tx,
    command,
    envelope.success ? envelope.data.commandId : arrival.commandId,
    undefined,
    scopeCopies,
    head.start,
  )
  return { ran, held }
}
