import { ApiError, BatchOutcome, knownReason } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { appendsOnly, harness, ids, people } from './fixture'

/*
 * Why a conflict was refused (C30.8): a typed reason beside the code and the
 * English message, which stay as they were. A refusal still writes nothing.
 */

function payment(entryId: string, amount: number) {
  return { entryId, groupId: ids.group, from: people.member, to: 'pot', amount, method: 'cash' }
}

describe('refusal reasons', () => {
  it('says a payment sent again under a new command id was already saved, and writes nothing', () => {
    const world = harness()
    const added = appendsOnly(world, () => {
      world.ok('registerPayment', payment('pay-1', 2400), 'admin')
      const before = world.snapshot()
      const answer = world.send('registerPayment', payment('pay-1', 2400), 'admin')
      expect(answer).toEqual({
        status: 409,
        body: {
          error: {
            code: 'conflict',
            message: 'This id is taken',
            reason: { id: 'alreadySaved', kind: 'stale' },
          },
        },
      })
      expect(world.snapshot()).toBe(before)
    })
    expect(added.map((row) => row.id)).toEqual(['pay-1'])
  })

  it('says a rule refused it, not that something changed: the last organizer stays', () => {
    const world = harness()
    const before = world.snapshot()
    const answer = world.send(
      'removeMember',
      { membershipId: `m-${people.admin}-${ids.group}` },
      'admin',
    )
    expect(answer).toEqual({
      status: 409,
      body: {
        error: {
          code: 'conflict',
          message: 'A group needs at least one organizer',
          reason: { id: 'lastOne', kind: 'refused', subject: 'group' },
        },
      },
    })
    expect(world.snapshot()).toBe(before)
  })

  it('carries the reason inside a batch, as a single refusal does', async () => {
    const world = harness({ subjects: true })
    world.ok('registerPayment', payment('pay-1', 2400), 'admin')
    const before = world.snapshot()
    const answered = await world.backend.executeBatch(
      {
        commands: [
          { name: 'registerPayment', commandId: 'c-again', input: payment('pay-1', 2400) },
        ],
      },
      people.admin,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    expect(answered.body.outcomes).toEqual([
      {
        outcome: 'refused',
        commandId: 'c-again',
        status: 409,
        error: {
          code: 'conflict',
          message: 'This id is taken',
          reason: { id: 'alreadySaved', kind: 'stale' },
        },
      },
    ])
    expect(world.snapshot()).toBe(before)
  })

  it('reads a refusal from any API: none, an unknown reason, or one it cannot read', () => {
    const old = { error: { code: 'conflict', message: 'This id is taken' } }
    expect(ApiError.parse(old)).toEqual(old)
    /* A newer API's reason this build does not know: kept, so `kind` still decides a reload. */
    const newer = ApiError.parse({
      error: { code: 'conflict', message: 'm', reason: { id: 'someday', kind: 'refused' } },
    })
    expect(newer.error.reason).toEqual({ id: 'someday', kind: 'refused' })
    /* Shown by its kind: a rule said no, so never "it changed". */
    expect(knownReason(newer.error.reason)).toEqual({ id: 'notNow' })
    expect(knownReason({ id: 'someday', kind: 'stale' })).toBeUndefined()
    /* One it cannot read at all: dropped, never the whole refusal. */
    const unreadable = { code: 'conflict', message: 'm', reason: { id: 'x', kind: 'later' } }
    expect(ApiError.parse({ error: unreadable }).error).toEqual({ code: 'conflict', message: 'm' })
    const outcome = BatchOutcome.parse({
      outcome: 'refused',
      commandId: 'c',
      status: 409,
      error: unreadable,
    })
    expect(outcome.outcome === 'refused' ? outcome.error : undefined).toEqual({
      code: 'conflict',
      message: 'm',
    })
    expect(knownReason({ id: 'closed', kind: 'refused', subject: 'call' })).toEqual({
      id: 'closed',
      subject: 'call',
    })
  })
})
