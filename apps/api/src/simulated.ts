import { randomUUID } from 'node:crypto'
import {
  displayName,
  supersededIds,
  type LedgerEntry,
  type PaymentEntry,
  type Player,
} from '@repo/domain'
import { membershipsOf, type Db } from '@repo/mocks'
import { z } from 'zod'
import { newEntityId } from './entity-id'
import { execute, read } from './store'

/*
 * The way back from the checks the prototype only pretends to make, written
 * by the real API before it refused them (C23.6, code `simulated`): identity
 * verification that verified nothing, and a payer confirming their own Pix to
 * the pot. Counting is read-only. The identity flag is cleared by a row
 * upgrade (`upgrades.ts`); a payment is never edited: it is reversed by the
 * contract's own `reverseEntry`, recorded as an organizer the operator names,
 * so it is in the command log and in the caixa like any reversal.
 */

/** A payment to the pot by Pix whose payer recorded it: what only a provider's webhook should do. */
function ownPix(entry: LedgerEntry): entry is PaymentEntry {
  return (
    entry.kind === 'payment' &&
    entry.to === 'pot' &&
    entry.method === 'pix' &&
    entry.from === entry.recordedBy
  )
}

function nameOf(db: Db, playerId: string): string {
  const player: Player | undefined = db.get('players', playerId)
  return player === undefined ? playerId : displayName(player)
}

function isOrganizer(db: Db, groupId: string, playerId: string): boolean {
  return membershipsOf(db).some(
    (row) => row.groupId === groupId && row.playerId === playerId && row.role === 'admin',
  )
}

export type SimulatedCount = {
  identity: { playerId: string; name: string }[]
  payments: {
    entryId: string
    groupId: string
    group: string
    payerId: string
    payer: string
    amount: number
    at: string
    settles: string | null
    /** An organizer of the group may record a payment to the pot anyway: theirs was not the payer's word alone. */
    payerIsOrganizer: boolean
    /** Already reversed or replaced: it counts for nothing and needs no reversal. */
    superseded: boolean
  }[]
}

function countIn(db: Db): SimulatedCount {
  const identity: SimulatedCount['identity'] = [
    ...db
      .rows('players')
      .filter((player) => player.account.kind === 'claimed' && player.account.identityVerified)
      .map((player) => ({ playerId: player.id, name: displayName(player) })),
    /* From P2 a verified identity is a Person's (docs/design/person-player.md). */
    ...db
      .rows('people')
      .filter((person) => person.identityVerified)
      .map((person) => ({ playerId: person.id, name: displayName(person) })),
  ]
  const ledger = db.rows('ledger')
  const gone = supersededIds(ledger)
  const payments = ledger.filter(ownPix).map((entry) => ({
    entryId: entry.id,
    groupId: entry.groupId,
    group: db.get('groups', entry.groupId)?.name ?? entry.groupId,
    payerId: entry.from,
    payer: nameOf(db, entry.from),
    amount: entry.amount,
    at: entry.at,
    settles: entry.settles ?? null,
    payerIsOrganizer: isOrganizer(db, entry.groupId, entry.from),
    superseded: gone.has(entry.id),
  }))
  return { identity, payments }
}

/** What these checks already wrote. Reads only. */
export async function countSimulated(): Promise<SimulatedCount> {
  return (await read((_backend, db) => countIn(db))).result
}

export const ReverseOwnPix = z.object({
  entryId: z.string().min(1),
  /** The organizer the reversal is recorded as: an admin of the payment's group. */
  as: z.string().min(1),
  /** Say what would be done and write nothing. */
  dry: z.boolean(),
})

export type ReverseAnswer =
  | { done: false; reason: 'notFound' | 'notOwnPix' | 'superseded' | 'notOrganizer' }
  | {
      done: boolean
      dry: boolean
      entryId: string
      group: string
      payer: string
      amount: number
      as: string
      /** The reversal's own id, once written. */
      reversalId: string | null
      /** The command's answer, once sent: 204, or a refusal. */
      status: number | null
      refusal: unknown
    }

/**
 * Reverse one payment the payer confirmed themself: a new `reverseEntry` as
 * the named organizer, through the operator's channel. The payment stays in
 * the log; a fee it settled is unpaid again. Checked first in one read, and
 * the command checks it all again when it runs.
 */
export async function reverseOwnPix(input: z.infer<typeof ReverseOwnPix>): Promise<ReverseAnswer> {
  const { result: checked } = await read((_backend, db) => {
    const entry = db.get('ledger', input.entryId)
    if (entry === undefined) return { ok: false as const, reason: 'notFound' as const }
    if (!ownPix(entry)) return { ok: false as const, reason: 'notOwnPix' as const }
    const ledger = db.rows('ledger').filter((row) => row.groupId === entry.groupId)
    if (supersededIds(ledger).has(entry.id)) {
      return { ok: false as const, reason: 'superseded' as const }
    }
    if (!isOrganizer(db, entry.groupId, input.as)) {
      return { ok: false as const, reason: 'notOrganizer' as const }
    }
    return {
      ok: true as const,
      group: db.get('groups', entry.groupId)?.name ?? entry.groupId,
      payer: nameOf(db, entry.from),
      amount: entry.amount,
      as: nameOf(db, input.as),
    }
  })
  if (!checked.ok) return { done: false, reason: checked.reason }
  const plan = {
    dry: input.dry,
    entryId: input.entryId,
    group: checked.group,
    payer: checked.payer,
    amount: checked.amount,
    as: checked.as,
  }
  if (input.dry) return { ...plan, done: false, reversalId: null, status: null, refusal: null }
  const reversalId = newEntityId()
  const commandId = randomUUID()
  const response = await execute(
    'reverseEntry',
    { commandId, input: { entryId: reversalId, targetId: input.entryId } },
    input.as,
    null,
    commandId,
    { kind: 'operator' },
  )
  return {
    ...plan,
    done: response.status === 204,
    reversalId: response.status === 204 ? reversalId : null,
    status: response.status,
    refusal: 'body' in response ? response.body : null,
  }
}
