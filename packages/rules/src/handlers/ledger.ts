/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  type AttachmentId,
  billingOf,
  claimedCharges,
  type CompetitionId,
  effectiveEntries,
  type GroupId,
  type LedgerAccess,
  ledgerAccess,
  LedgerEntryId,
  mayAmend,
  mayClaimPayment,
  mayDecideClaim,
  mayEditPool,
  mayRecordExpense,
  mayRecordOpening,
  mayRecordPayment,
  paidCharges,
  type Party,
  type PaymentClaim,
  type PlayerId,
  type PoolId,
  poolProblem,
  resolveSplit,
  type SessionId,
  standingOpening,
  supersededIds,
} from '@repo/domain'
import { isActor, membershipsOf } from '../standing'
import {
  actingIn,
  allow,
  type Context,
  factsOf,
  found,
  groupLedger,
  type Handlers,
  presentAt,
  recordCourt,
  refuse,
  refuseTakenId,
  signedIn,
  standingOf,
} from './shared'

/** The signed-in actor and what the group lets them do in the caixa. */
function ledgerActor(ctx: Context, groupId: GroupId): { actor: PlayerId; access: LedgerAccess } {
  const group = found(ctx.db.get('groups', groupId), 'Group')
  const access = ledgerAccess(standingOf(ctx, groupId, signedIn(ctx)), group.ledger)
  if (access.sees === 'none') refuse('forbidden', 'Not a member of this group')
  return { actor: actingIn(ctx, groupId), access }
}

/**
 * Money moves only between the pot and people of the group: members, or
 * anyone who came to one of its sessions.
 */
function knownParties(ctx: Context, groupId: GroupId, parties: readonly Party[]): void {
  const known = new Set<PlayerId>()
  for (const row of membershipsOf(ctx.db)) {
    if (row.groupId === groupId) known.add(row.playerId)
  }
  for (const playerId of factsOf(ctx).attendees(groupId)) known.add(playerId)
  if (parties.some((party) => party !== 'pot' && !known.has(party))) {
    refuse('invalid', 'Not a player of this group')
  }
}

function groupSession(ctx: Context, groupId: GroupId, sessionId: SessionId): void {
  const session = found(ctx.db.get('sessions', sessionId), 'Session')
  if (session.groupId !== groupId) refuse('invalid', 'A session of another group')
}

function ledgerCompetition(ctx: Context, groupId: GroupId, competitionId: CompetitionId): void {
  const competition = found(ctx.db.get('competitions', competitionId), 'Competition')
  if (competition.groupId !== groupId) refuse('invalid', 'A championship of another group')
}

/** A rateio of this group, and only its members (or the pot) in what happens inside it. */
function inPool(ctx: Context, groupId: GroupId, poolId: PoolId, parties: readonly Party[]): void {
  const pool = found(ctx.db.get('pools', poolId), 'Rateio')
  if (pool.groupId !== groupId) refuse('invalid', 'A rateio of another group')
  if (poolProblem(pool, parties) !== undefined) refuse('invalid', 'Not a member of this rateio')
}

/** What a payment names, checked the same whoever records it and whenever. */
type PaymentFacts = {
  from: Party
  to: Party
  amount: number
  settles?: LedgerEntryId | undefined
  poolId?: PoolId | undefined
  sessionId?: SessionId | undefined
  competitionId?: CompetitionId | undefined
}

/**
 * The checks every payment passes, recorded by hand (`registerPayment`), said
 * by its payer (`claimPayment`) or confirmed later (`confirmPaymentClaim`,
 * which runs them again: a fee may have been paid or reversed meanwhile).
 * Parties of the group; a fee is settled by its own player, to the pot, in
 * full, once; a rateio, pelada or championship of the group.
 */
function checkPayment(ctx: Context, groupId: GroupId, payment: PaymentFacts): void {
  knownParties(ctx, groupId, [payment.from, payment.to])
  if (payment.settles !== undefined) {
    const charge = found(ctx.db.get('ledger', payment.settles), 'Charge')
    const matches =
      charge.kind === 'charge' &&
      charge.groupId === groupId &&
      charge.playerId === payment.from &&
      payment.to === 'pot' &&
      charge.amount === payment.amount
    if (!matches) refuse('invalid', 'A payment settles its own charge, to the pot, in full')
    if (paidCharges(groupLedger(ctx, groupId)).has(charge.id)) {
      refuse('conflict', 'This charge is already marked as paid', {
        id: 'alreadyDone',
        subject: 'payment',
      })
    }
    if (supersededIds(groupLedger(ctx, groupId)).has(charge.id)) {
      refuse('conflict', 'This charge was reversed', { id: 'gone', subject: 'payment' })
    }
  }
  if (payment.poolId !== undefined) {
    inPool(ctx, groupId, payment.poolId, [payment.from, payment.to])
  }
  if (payment.sessionId !== undefined) groupSession(ctx, groupId, payment.sessionId)
  if (payment.competitionId !== undefined) {
    ledgerCompetition(ctx, groupId, payment.competitionId)
  }
}

function groupClaims(ctx: Context, groupId: GroupId): PaymentClaim[] {
  return ctx.db.rows('paymentClaims').filter((claim) => claim.groupId === groupId)
}

/** Attachments must have been uploaded to this group. */
function groupAttachments(
  ctx: Context,
  groupId: GroupId,
  ids: readonly AttachmentId[] | undefined,
): AttachmentId[] {
  for (const id of ids ?? []) {
    const attachment = found(ctx.db.get('attachments', id), 'Attachment')
    if (attachment.groupId !== groupId) refuse('invalid', 'An attachment of another group')
  }
  return [...(ids ?? [])]
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const ledgerHandlers = {
  setGroupFees(ctx, input) {
    allow(ctx, input.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', {
      ...group,
      ...(input.monthlyFee === undefined ? {} : { monthlyFee: input.monthlyFee }),
      ...(input.dropInFee === undefined ? {} : { dropInFee: input.dropInFee }),
    })
  },
  createPool(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    if (!access.manage && !access.recordOwn) refuse('forbidden', 'Not allowed to create a rateio')
    if (ctx.db.get('pools', input.poolId))
      refuse('conflict', 'This rateio id is taken', { id: 'alreadySaved' })
    knownParties(ctx, input.groupId, input.members)
    ctx.db.put('pools', {
      id: input.poolId,
      groupId: input.groupId,
      name: input.name,
      members: input.members,
      createdBy: actor,
      createdAt: ctx.now,
    })
  },
  editPool(ctx, input) {
    const pool = found(ctx.db.get('pools', input.poolId), 'Rateio')
    const { actor, access } = ledgerActor(ctx, pool.groupId)
    if (!mayEditPool(access, actor, pool)) refuse('forbidden', 'Not allowed to edit this rateio')
    knownParties(ctx, pool.groupId, input.members)
    ctx.db.put('pools', { ...pool, name: input.name, members: input.members })
  },
  setLedgerSettings(ctx, input) {
    allow(ctx, input.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', { ...group, ledger: input.settings })
  },
  registerPayment(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    /*
     * Mock of the provider's webhook: a player "paying by Pix" confirms their own
     * payment to the pot. With a real provider only the webhook can do this, so
     * where checks are not simulated (the real API) the payer's word is refused
     * and an organizer records what reached the pot.
     */
    const paysOwnPix = input.from === actor && input.to === 'pot' && input.method === 'pix'
    if (!mayRecordPayment(access, actor, input)) {
      if (!paysOwnPix) refuse('forbidden', 'Not allowed to record this payment')
      if (!ctx.simulatedChecks) {
        refuse('simulated', 'A payer cannot confirm their own Pix here: an organizer records it')
      }
    }
    refuseTakenId(ctx, 'ledger', input.entryId)
    checkPayment(ctx, input.groupId, input)
    if (input.replacesId !== undefined) {
      const target = found(ctx.db.get('ledger', input.replacesId), 'Entry')
      if (target.groupId !== input.groupId || target.kind !== 'payment') {
        refuse('invalid', 'Only a payment of this group can be edited')
      }
      if (target.settles !== undefined) refuse('invalid', 'A fee is marked paid, not edited')
      if (!mayAmend(access, actor, target)) refuse('forbidden', 'Not allowed to edit this payment')
      /* Compare-and-set: editing a version someone already replaced or reversed is refused. */
      if (supersededIds(groupLedger(ctx, input.groupId)).has(target.id)) {
        refuse('conflict', 'This payment was changed in the meantime', {
          id: 'changed',
          subject: 'payment',
        })
      }
    }
    const { entryId, attachments, ...payment } = input
    ctx.db.put('ledger', {
      ...payment,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'payment',
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },
  claimPayment(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    if (!mayClaimPayment(access)) refuse('forbidden', 'Not a member of this group')
    refuseTakenId(ctx, 'paymentClaims', input.claimId)
    const { claimId, attachments, ...facts } = input
    checkPayment(ctx, input.groupId, { ...facts, from: actor, to: 'pot' })
    if (input.settles !== undefined) {
      if (claimedCharges(groupClaims(ctx, input.groupId)).has(input.settles)) {
        refuse('conflict', 'This fee already has a claim waiting', {
          id: 'already',
          subject: 'claim',
        })
      }
    }
    /* A receipt is the payer's own: never a file someone else uploaded. */
    for (const id of groupAttachments(ctx, input.groupId, attachments)) {
      if (ctx.db.get('attachments', id)?.uploadedBy !== actor) {
        refuse('invalid', 'A receipt the payer did not upload')
      }
    }
    ctx.db.put('paymentClaims', {
      ...facts,
      id: claimId,
      playerId: actor,
      attachments: [...(attachments ?? [])],
      at: ctx.now,
      state: 'pending',
    })
  },
  confirmPaymentClaim(ctx, input) {
    const claim = found(ctx.db.get('paymentClaims', input.claimId), 'Claim')
    const { actor, access } = ledgerActor(ctx, claim.groupId)
    if (!mayDecideClaim(access)) refuse('forbidden', 'Only an organizer confirms a payment')
    if (claim.state !== 'pending')
      refuse('conflict', 'This claim was already decided', { id: 'alreadyDone', subject: 'claim' })
    refuseTakenId(ctx, 'ledger', input.entryId)
    /* Run again: the fee may have been marked paid or reversed since the claim. */
    checkPayment(ctx, claim.groupId, { ...claim, from: claim.playerId, to: 'pot' })
    ctx.db.put('ledger', {
      id: input.entryId,
      groupId: claim.groupId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'payment',
      from: claim.playerId,
      to: 'pot',
      amount: claim.amount,
      ...(claim.method === undefined ? {} : { method: claim.method }),
      ...(claim.settles === undefined ? {} : { settles: claim.settles }),
      ...(claim.poolId === undefined ? {} : { poolId: claim.poolId }),
      ...(claim.sessionId === undefined ? {} : { sessionId: claim.sessionId }),
      ...(claim.competitionId === undefined ? {} : { competitionId: claim.competitionId }),
      ...(claim.note === undefined ? {} : { note: claim.note }),
      attachments: claim.attachments,
    })
    ctx.db.put('paymentClaims', {
      ...claim,
      state: 'confirmed',
      decidedBy: actor,
      decidedAt: ctx.now,
      entryId: input.entryId,
    })
  },
  refusePaymentClaim(ctx, input) {
    const claim = found(ctx.db.get('paymentClaims', input.claimId), 'Claim')
    const { actor, access } = ledgerActor(ctx, claim.groupId)
    if (!mayDecideClaim(access)) refuse('forbidden', 'Only an organizer refuses a payment')
    if (claim.state !== 'pending')
      refuse('conflict', 'This claim was already decided', { id: 'alreadyDone', subject: 'claim' })
    ctx.db.put('paymentClaims', {
      ...claim,
      state: 'refused',
      decidedBy: actor,
      decidedAt: ctx.now,
      ...(input.reason === undefined ? {} : { reason: input.reason }),
    })
  },
  withdrawPaymentClaim(ctx, input) {
    const claim = found(ctx.db.get('paymentClaims', input.claimId), 'Claim')
    if (!isActor(ctx.db, signedIn(ctx), claim.playerId)) {
      refuse('forbidden', 'Only who made the claim takes it back')
    }
    if (claim.state !== 'pending')
      refuse('conflict', 'This claim was already decided', { id: 'alreadyDone', subject: 'claim' })
    ctx.db.put('paymentClaims', { ...claim, state: 'withdrawn', decidedAt: ctx.now })
  },
  addCharge(ctx, input) {
    const actor = allow(ctx, input.groupId, 'ledger.edit')
    refuseTakenId(ctx, 'ledger', input.entryId)
    knownParties(ctx, input.groupId, [input.playerId])
    if (input.sessionId !== undefined) groupSession(ctx, input.groupId, input.sessionId)
    if (input.competitionId !== undefined) {
      ledgerCompetition(ctx, input.groupId, input.competitionId)
    }
    const { entryId, attachments, ...charge } = input
    ctx.db.put('ledger', {
      ...charge,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'charge',
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },
  recordExpense(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    const resolved = resolveSplit(input.amount, input.split)
    if ('problem' in resolved) refuse('invalid', `The split does not work: ${resolved.problem}`)
    if (!mayRecordExpense(access, actor, { paidBy: input.paidBy, shares: resolved.shares })) {
      refuse('forbidden', 'Not allowed to record this expense')
    }
    refuseTakenId(ctx, 'ledger', input.entryId)
    knownParties(ctx, input.groupId, [input.paidBy, ...resolved.shares.map((share) => share.party)])
    if (input.poolId !== undefined) {
      inPool(ctx, input.groupId, input.poolId, [
        input.paidBy,
        ...resolved.shares.map((share) => share.party),
      ])
    }
    if (input.sessionId !== undefined) groupSession(ctx, input.groupId, input.sessionId)
    if (input.competitionId !== undefined) {
      ledgerCompetition(ctx, input.groupId, input.competitionId)
    }
    if (input.replacesId !== undefined) {
      const target = found(ctx.db.get('ledger', input.replacesId), 'Entry')
      if (target.groupId !== input.groupId || target.kind !== 'expense') {
        refuse('invalid', 'Only an expense of this group can be edited')
      }
      if (!mayAmend(access, actor, target)) refuse('forbidden', 'Not allowed to edit this expense')
      /* Compare-and-set: editing a version someone already replaced or reversed is refused. */
      if (supersededIds(groupLedger(ctx, input.groupId)).has(target.id)) {
        refuse('conflict', 'This expense was changed in the meantime', {
          id: 'changed',
          subject: 'payment',
        })
      }
    }
    const { entryId, split, attachments, ...expense } = input
    ctx.db.put('ledger', {
      ...expense,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'expense',
      method: split.method,
      shares: resolved.shares,
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },
  recordOpening(ctx, input) {
    allow(ctx, input.groupId, 'ledger.edit')
    /* Recorded as the organizer's Player in this group, as every ledger row names them. */
    const { actor, access } = ledgerActor(ctx, input.groupId)
    if (!mayRecordOpening(access)) refuse('forbidden', 'Only an organizer sets the opening balance')
    refuseTakenId(ctx, 'ledger', input.entryId)
    const ledger = groupLedger(ctx, input.groupId)
    const standing = standingOpening(ledger)
    if (input.replacesId === undefined) {
      /* One stands at a time: a second would count the same cash twice. */
      if (standing !== undefined)
        refuse('conflict', 'The caixa already has an opening balance', {
          id: 'already',
          subject: 'balance',
        })
    } else {
      const target = found(ctx.db.get('ledger', input.replacesId), 'Entry')
      if (target.groupId !== input.groupId || target.kind !== 'opening') {
        refuse('invalid', 'Only the opening balance of this group can be corrected')
      }
      /* Compare-and-set: correcting a version someone already replaced or reversed is refused. */
      if (supersededIds(ledger).has(target.id)) {
        refuse('conflict', 'The opening balance was changed in the meantime', {
          id: 'changed',
          subject: 'balance',
        })
      }
    }
    const { entryId, attachments, ...opening } = input
    ctx.db.put('ledger', {
      ...opening,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'opening',
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },
  reverseEntry(ctx, input) {
    const target = found(ctx.db.get('ledger', input.targetId), 'Entry')
    const { actor, access } = ledgerActor(ctx, target.groupId)
    if (!mayAmend(access, actor, target)) refuse('forbidden', 'Not allowed to reverse this entry')
    refuseTakenId(ctx, 'ledger', input.entryId)
    if (target.kind === 'reversal')
      refuse('conflict', 'A reversal cannot be reversed', { id: 'notNow', subject: 'reversal' })
    if (supersededIds(groupLedger(ctx, target.groupId)).has(target.id)) {
      refuse('conflict', 'This entry was already reversed or replaced', {
        id: 'gone',
        subject: 'payment',
      })
    }
    ctx.db.put('ledger', {
      id: input.entryId,
      groupId: target.groupId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'reversal',
      reversesId: target.id,
      attachments: [],
    })
  },
  chargeDropIns(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', session.groupId), 'Group')
    if (group.dropInFee <= 0) return
    const dropIns = new Set(
      membershipsOf(ctx.db)
        .filter((row) => row.groupId === group.id && billingOf(row) === 'dropIn')
        .map((row) => row.playerId),
    )
    const charged = new Set(
      effectiveEntries(groupLedger(ctx, group.id)).flatMap((entry) =>
        entry.kind === 'charge' && entry.sessionId === session.id ? [entry.playerId] : [],
      ),
    )
    for (const attendance of presentAt(ctx, session)) {
      if (!dropIns.has(attendance.playerId) || charged.has(attendance.playerId)) continue
      ctx.db.put('ledger', {
        id: LedgerEntryId.parse(ctx.newId()),
        groupId: group.id,
        playerId: attendance.playerId,
        at: ctx.now,
        recordedBy: actor,
        kind: 'charge',
        amount: group.dropInFee,
        reason: 'dropIn',
        sessionId: session.id,
        attachments: [],
      })
    }
  },
  chargeMonthly(ctx, input) {
    const actor = allow(ctx, input.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    if (group.monthlyFee <= 0) return
    /* A fee that was reversed can be charged again; one that stands, never twice. */
    const charged = new Set(
      effectiveEntries(groupLedger(ctx, group.id)).flatMap((entry) =>
        entry.kind === 'charge' && entry.reason === 'monthly' && entry.period === input.period
          ? [entry.playerId]
          : [],
      ),
    )
    for (const membership of membershipsOf(ctx.db)) {
      const owes = membership.groupId === group.id && billingOf(membership) === 'monthly'
      if (!owes || charged.has(membership.playerId)) continue
      ctx.db.put('ledger', {
        id: LedgerEntryId.parse(ctx.newId()),
        groupId: group.id,
        playerId: membership.playerId,
        at: ctx.now,
        recordedBy: actor,
        kind: 'charge',
        amount: group.monthlyFee,
        reason: 'monthly',
        period: input.period,
        attachments: [],
      })
    }
  },
  splitCourt(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'ledger.edit')
    const outcome = recordCourt(ctx, session, actor, input.entryId)
    if (outcome === 'already')
      refuse('conflict', 'The court was already split for this session', {
        id: 'already',
        subject: 'courtSplit',
      })
    if (outcome === 'nobody')
      refuse('conflict', 'Nobody was present to split the court', {
        id: 'notNow',
        subject: 'courtSplit',
      })
  },
  setSessionCourtCost(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
    const split = effectiveEntries(groupLedger(ctx, session.groupId)).some(
      (entry) =>
        entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === session.id,
    )
    if (split)
      refuse('conflict', 'The court was already split for this session', {
        id: 'already',
        subject: 'courtSplit',
      })
    ctx.db.put('sessions', { ...session, courtCost: input.courtCost })
  },
} satisfies Handlers
