import { commandDocs } from '@repo/domain'
import { OutsideScope } from '@repo/rules'
import { writeLine } from './context'
import { recordEvent } from './events'
import { database, text, whole, type Queryable } from './sql'
import type { Ran } from './scoped-runner'
import { type Arrival } from './store'
import { canonical, type Planned } from './typed-store'

/*
 * The scoped runner's shadow (C22.8 step 6; docs/design/notes/w25-handlers-move.md,
 * "Step 6: the shadow"). While the old runner still stores every command,
 * each arrival is also planned by the scoped runner, in the same
 * transaction, under the same locks, with the same clock and ids, and the
 * two are compared. Nothing the shadow does reaches the person: it runs
 * under a savepoint that is always rolled back, a failure of its own is
 * counted and never thrown, and its count is written after the command
 * commits, best effort. What is kept is the command's name, how the old
 * runner ended it and what differed, each from a fixed set: no actor, no id,
 * no input (owner decision 4 of 2026-12-13). The switch (step 7) waits for a
 * week with no difference and every money and trust command applied at least
 * once (`shadowReport`).
 *
 * Off unless `SCOPED_SHADOW=1`: the release that carries it turns it on.
 */

/** What can differ between the two runs, and what can stop the shadow. */
export const shadowKinds = [
  /** The answer (status or body). */
  'answer',
  /** Whether the command id was found applied. */
  'repeated',
  /** The rows planned (written, removed, tombstones, the applied id, the resources changed). */
  'rows',
  /** Who the change is told to and who may read it: the subjects and the audience. */
  'readers',
  /** The money effect the plan shows (confirmed-first commands). */
  'effect',
  /** How many ids the run took. */
  'ids',
  /**
   * The plan wrote a scope the scoped runner would not have locked: it would
   * take that lock and run again, as the old runner does on `Again('scope')`.
   * Counted, but not a difference `clean` looks at (a new group always does it).
   */
  'scope',
  /** A read outside the command's declaration (the switch would answer 500). */
  'outside',
  /** The scoped run failed for another reason (the switch would answer 500). */
  'failed',
] as const

export type ShadowKind = (typeof shadowKinds)[number]

/** How the old runner ended the command: only `applied` exercises a plan. */
export const shadowEnds = ['applied', 'repeated', 'answered'] as const

export type ShadowEnd = (typeof shadowEnds)[number]

/** One command's shadow: its name, its HTTP status, how it ended and what differed (none: the same). */
export type ShadowOutcome = {
  command: string
  status: number
  ended: ShadowEnd
  kinds: ShadowKind[]
}

/** Kinds that keep the shadow from being clean. */
function differs(kind: ShadowKind): boolean {
  return kind !== 'scope'
}

/** Read per write, so the setting changes with the environment, not a restart. */
export function shadowOn(): boolean {
  return process.env.SCOPED_SHADOW === '1'
}

/** What the old runner did, as the shadow compares it. */
export type RealRun = {
  response: { status: number }
  repeated: boolean
  planned: Planned | undefined
  effect: unknown
  at: Date
  minted: readonly string[]
}

/**
 * Plan `arrival` in the scoped runner inside `tx` and compare it with `real`.
 * Never throws and never leaves `tx` changed: a savepoint is taken first and
 * rolled back after, whatever the shadow read or failed on (it only reads,
 * but a statement it should not have run must never reach the store). A name
 * the contract does not know is not shadowed: it is the caller's text.
 */
export async function runShadow(
  tx: Queryable,
  arrival: Arrival,
  real: RealRun,
): Promise<ShadowOutcome | undefined> {
  const command = arrival.name
  if (!Object.hasOwn(commandDocs, command)) return undefined
  const ended: ShadowEnd = real.repeated
    ? 'repeated'
    : real.planned === undefined
      ? 'answered'
      : 'applied'
  await tx.query('SAVEPOINT scoped_shadow')
  let kinds: ShadowKind[]
  try {
    const { shadowPlan } = await import('./scoped-runner')
    const { ran, held } = await shadowPlan(tx, arrival, real.at, real.minted)
    kinds = differences(real, ran, held)
  } catch (error) {
    kinds = [error instanceof OutsideScope ? 'outside' : 'failed']
    /* Never the message: it may hold a row's key or a statement's values. */
    writeLine({
      level: 'warn',
      event: 'shadow.failed',
      command,
      kind: kinds[0],
      ...(error instanceof OutsideScope
        ? { read: error.read.kind, resource: error.read.resource }
        : { error: error instanceof Error ? error.name : 'unknown' }),
    })
  } finally {
    await tx.query('ROLLBACK TO SAVEPOINT scoped_shadow')
    await tx.query('RELEASE SAVEPOINT scoped_shadow')
  }
  return { command, status: real.response.status, ended, kinds }
}

/**
 * The same value whatever the order of its arrays: the two runners may list
 * the same rows, readers or names in a different order, which is no
 * difference in what is stored.
 */
function unordered(value: unknown): string {
  function normal(inner: unknown): unknown {
    if (Array.isArray(inner)) {
      return inner
        .map((one) => normal(one))
        .sort((a, b) => canonical(a).localeCompare(canonical(b)))
    }
    if (inner instanceof Set) return normal([...inner])
    if (typeof inner === 'object' && inner !== null && !(inner instanceof Date)) {
      return Object.fromEntries(Object.entries(inner).map(([key, one]) => [key, normal(one)]))
    }
    return inner
  }
  return canonical(normal(value))
}

/** A plan's parts but the scopes, which the two runners are expected to take differently. */
function planParts(
  plan: Record<string, unknown>,
  changed: ReadonlySet<string>,
): { rows: string; readers: string } {
  const rows: Record<string, unknown> = { changedNames: changed }
  const readers: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(plan)) {
    if (key === 'scopes') continue
    if (key === 'subjects' || key === 'audience') readers[key] = value
    else rows[key] = value
  }
  return { rows: unordered(rows), readers: unordered(readers) }
}

function differences(real: RealRun, ran: Ran, held: readonly string[]): ShadowKind[] {
  const kinds = new Set<ShadowKind>()
  if (canonical(real.response) !== canonical(ran.response)) kinds.add('answer')
  if (real.repeated !== ran.repeated) kinds.add('repeated')
  const shadowPlanned = ran.kind === 'planned' ? ran : undefined
  if ((real.planned === undefined) !== (shadowPlanned === undefined)) {
    kinds.add('answer')
  } else if (real.planned !== undefined && shadowPlanned !== undefined) {
    const mine = planParts(real.planned.plan, real.planned.changed)
    const theirs = planParts(shadowPlanned.planned.plan, shadowPlanned.planned.changed)
    if (mine.rows !== theirs.rows) kinds.add('rows')
    if (mine.readers !== theirs.readers) kinds.add('readers')
    if (canonical(real.effect) !== canonical(shadowPlanned.effect)) kinds.add('effect')
    if (real.planned.minted.length !== shadowPlanned.planned.minted.length) kinds.add('ids')
    if (shadowPlanned.planned.plan.scopes.some((scope) => !held.includes(scope))) {
      kinds.add('scope')
    }
  }
  return shadowKinds.filter((kind) => kinds.has(kind))
}

/**
 * Keep one command's outcome, after its write committed. Awaited, as
 * `observe` keeps its events: a function may be frozen once it answers, so a
 * write left running could be lost. `recordEvent` gives up after 2 s and
 * never throws.
 */
export async function recordShadow(outcome: ShadowOutcome): Promise<void> {
  await recordEvent({
    kind: 'shadow',
    requestId: null,
    traceId: null,
    actor: null,
    clientId: null,
    route: null,
    command: outcome.command,
    commandId: null,
    status: outcome.status,
    code: outcome.kinds.length === 0 ? 'same' : outcome.kinds.join(','),
    message: null,
    detail: { ended: outcome.ended },
  })
}

/** The money and trust commands, from the contract's own flags: each must be applied before the switch. */
export function moneyAndTrust(): string[] {
  return (
    Object.entries(commandDocs)
      /* The flags are only ever `true`: present means set. */
      .filter(([, doc]) => 'money' in doc || 'trust' in doc)
      .map(([name]) => name)
      .sort()
  )
}

export type ShadowReport = {
  days: number
  /**
   * Per command name: how many were seen, how each ended (`applied` is the
   * only one that exercises a plan), how many were the same in every way, and
   * each kind of difference counted.
   */
  commands: {
    command: string
    seen: number
    ended: Record<ShadowEnd, number>
    same: number
    kinds: Partial<Record<ShadowKind, number>>
  }[]
  /** The money and trust commands with no `applied` run in the window (seen only refused or resent, or not at all). */
  moneyAndTrustNotApplied: string[]
  /**
   * No difference of a kind that counts (every kind but `scope`), and every
   * money and trust command applied at least once. Reads this database only:
   * a command driven by hand on a preview is reported by that preview's own
   * database.
   */
  clean: boolean
}

/** What the shadow saw in the last `days` (kept 30 days with the other events). Counts only. */
export async function shadowReport(
  days: number,
  db: Queryable = database(),
): Promise<ShadowReport> {
  const records = await db.query(
    `SELECT command, code, coalesce(detail::jsonb ->> 'ended', 'answered') AS ended, count(*)::integer AS n
     FROM store_events
     WHERE kind = 'shadow' AND at > now() - make_interval(days => $1::integer)
     GROUP BY 1, 2, 3`,
    [days],
  )
  const byCommand = new Map<string, ShadowReport['commands'][number]>()
  let differing = 0
  for (const record of records) {
    const command = text(record, 'command')
    const code = text(record, 'code')
    const ended = shadowEnds.find((one) => one === text(record, 'ended')) ?? 'answered'
    const n = whole(record, 'n')
    const entry = byCommand.get(command) ?? {
      command,
      seen: 0,
      ended: { applied: 0, repeated: 0, answered: 0 },
      same: 0,
      kinds: {},
    }
    entry.seen += n
    entry.ended[ended] += n
    if (code === 'same') entry.same += n
    else {
      const kinds = code.split(',').flatMap((kind) => shadowKinds.filter((one) => one === kind))
      for (const kind of kinds) entry.kinds[kind] = (entry.kinds[kind] ?? 0) + n
      if (kinds.some(differs)) differing += n
    }
    byCommand.set(command, entry)
  }
  const commands = [...byCommand.values()].sort((a, b) => a.command.localeCompare(b.command))
  const moneyAndTrustNotApplied = moneyAndTrust().filter(
    (name) => (byCommand.get(name)?.ended.applied ?? 0) === 0,
  )
  return {
    days,
    commands,
    moneyAndTrustNotApplied,
    clean: moneyAndTrustNotApplied.length === 0 && differing === 0,
  }
}
