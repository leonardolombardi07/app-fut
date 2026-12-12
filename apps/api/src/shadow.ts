import { commandDocs } from '@repo/domain'
import { OutsideScope } from '@repo/rules'
import { describeError, writeLine } from './context'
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
 * commits, best effort. What is kept is the command's name and what
 * differed, from a fixed set: no actor, no id, no input (owner decision 2 of
 * 2026-12-13). The switch (step 7) waits for a week with no difference and
 * every money and trust command seen (`shadowReport`).
 *
 * Off unless `SCOPED_SHADOW=1`: the release that carries it turns it on.
 */

/** What can differ between the two runs, and what can stop the shadow. */
export const shadowKinds = [
  /** The answer (status or body). */
  'answer',
  /** Whether the command id was found applied. */
  'repeated',
  /** The rows planned (written, removed, tombstones, the applied id). */
  'rows',
  /** The money effect the plan shows (confirmed-first commands). */
  'effect',
  /** How many ids the run took. */
  'ids',
  /** The plan wrote a scope the scoped runner would not have locked: it would run again. */
  'scope',
  /** A read outside the command's declaration (the switch would answer 500). */
  'outside',
  /** The scoped run failed for another reason (the switch would answer 500). */
  'failed',
] as const

export type ShadowKind = (typeof shadowKinds)[number]

/** One command's shadow: its name and what differed (none: the same). */
export type ShadowOutcome = { command: string; kinds: ShadowKind[] }

/** Read per write, so the setting changes with the environment, not a restart. */
export function shadowOn(): boolean {
  return process.env.SCOPED_SHADOW === '1'
}

/** What the old runner did, as the shadow compares it. */
export type RealRun = {
  response: unknown
  repeated: boolean
  planned: Planned | undefined
  effect: unknown
  at: Date
  minted: readonly string[]
}

/**
 * Plan `arrival` in the scoped runner inside `tx` and compare it with `real`.
 * Never throws and never leaves `tx` changed: a savepoint is taken first and
 * rolled back after, whatever the shadow read or failed on.
 */
export async function runShadow(
  tx: Queryable,
  arrival: Arrival,
  real: RealRun,
): Promise<ShadowOutcome> {
  const command = arrival.name
  await tx.query('SAVEPOINT scoped_shadow')
  let kinds: ShadowKind[]
  try {
    const { shadowPlan } = await import('./scoped-runner')
    const { ran, held } = await shadowPlan(tx, arrival, real.at, real.minted)
    kinds = differences(real, ran, held)
  } catch (error) {
    kinds = [error instanceof OutsideScope ? 'outside' : 'failed']
    writeLine({
      level: 'warn',
      event: 'shadow.failed',
      command,
      kind: kinds[0],
      error: error instanceof OutsideScope ? error.message : describeError(error),
    })
  } finally {
    await tx.query('ROLLBACK TO SAVEPOINT scoped_shadow')
    await tx.query('RELEASE SAVEPOINT scoped_shadow')
  }
  return { command, kinds }
}

function differences(real: RealRun, ran: Ran, held: readonly string[]): ShadowKind[] {
  const kinds = new Set<ShadowKind>()
  if (canonical(real.response) !== canonical(ran.response)) kinds.add('answer')
  if (real.repeated !== ran.repeated) kinds.add('repeated')
  const shadowPlanned = ran.kind === 'planned' ? ran : undefined
  if ((real.planned === undefined) !== (shadowPlanned === undefined)) {
    kinds.add('answer')
  } else if (real.planned !== undefined && shadowPlanned !== undefined) {
    const mine = real.planned.plan
    const theirs = shadowPlanned.planned.plan
    if (
      canonical([mine.writes, mine.processed, mine.keys]) !==
      canonical([theirs.writes, theirs.processed, theirs.keys])
    ) {
      kinds.add('rows')
    }
    if (canonical(real.effect) !== canonical(shadowPlanned.effect)) kinds.add('effect')
    if (real.planned.minted.length !== shadowPlanned.planned.minted.length) kinds.add('ids')
    if (theirs.scopes.some((scope) => !held.includes(scope))) kinds.add('scope')
  }
  return shadowKinds.filter((kind) => kinds.has(kind))
}

/** Keep one command's outcome: after its write committed, never holding its answer back. */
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
    status: null,
    code: outcome.kinds.length === 0 ? 'same' : outcome.kinds.join(','),
    message: null,
    detail: undefined,
  })
}

/** The money and trust commands, from the contract's own flags: each must be seen before the switch. */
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
  /** Per command name: how many were seen, how many were the same, and each kind of difference counted. */
  commands: {
    command: string
    seen: number
    same: number
    kinds: Partial<Record<ShadowKind, number>>
  }[]
  /** The money and trust commands not seen in the window. */
  moneyAndTrustUnseen: string[]
  /** Whether the window has no difference and every money and trust command was seen. */
  clean: boolean
}

/** What the shadow saw in the last `days` (kept 30 days with the other events). Counts only. */
export async function shadowReport(
  days: number,
  db: Queryable = database(),
): Promise<ShadowReport> {
  const records = await db.query(
    `SELECT command, code, count(*)::integer AS n FROM store_events
     WHERE kind = 'shadow' AND at > now() - make_interval(days => $1::integer)
     GROUP BY command, code`,
    [days],
  )
  const byCommand = new Map<string, ShadowReport['commands'][number]>()
  for (const record of records) {
    const command = text(record, 'command')
    const code = text(record, 'code')
    const n = whole(record, 'n')
    const entry = byCommand.get(command) ?? { command, seen: 0, same: 0, kinds: {} }
    entry.seen += n
    if (code === 'same') entry.same += n
    else {
      for (const kind of code.split(',')) {
        const known = shadowKinds.find((one) => one === kind)
        if (known !== undefined) entry.kinds[known] = (entry.kinds[known] ?? 0) + n
      }
    }
    byCommand.set(command, entry)
  }
  const commands = [...byCommand.values()].sort((a, b) => a.command.localeCompare(b.command))
  const moneyAndTrustUnseen = moneyAndTrust().filter((name) => !byCommand.has(name))
  return {
    days,
    commands,
    moneyAndTrustUnseen,
    clean: moneyAndTrustUnseen.length === 0 && commands.every((entry) => entry.same === entry.seen),
  }
}
