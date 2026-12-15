import { describe, expect, it } from 'vitest'
import {
  commandDoc,
  commandNames,
  commandPermissions,
  commandScopes,
  type CommandName,
  type HistoryPart,
  type ScopeAsk,
} from '../src'

/*
 * What each command reads (C22.8 part 2): the declarations the scope guard
 * and the API's loader follow. A command that moves money must read the
 * group's money; a command of the match day must never load a group's
 * history.
 */

/** A declaration for an input that names everything by placeholder ids. */
function declared(name: CommandName): ScopeAsk {
  const entry = commandScopes[name] as (input: unknown) => ScopeAsk
  return entry(sampleInput(name))
}

/**
 * An input shaped enough for an entry to read its ids: every field an entry
 * reads is an id, an array of ids or a small object of them.
 */
function sampleInput(name: CommandName): unknown {
  const base: Record<string, unknown> = {
    groupId: 'g',
    sessionId: 's',
    competitionId: 'k',
    matchId: 'm',
    membershipId: 'ms',
    playerId: 'p',
    claimId: 'c',
    poolId: 'pl',
    targetId: 't',
    mediaId: 'md',
    noteId: 'n',
    reviewId: 'r',
    callId: 'oc',
    draftId: 'd',
    inviteId: 'i',
    invitationId: 'gi',
    pollId: 'po',
    attendanceId: 'a',
    venueId: 'v',
    clubId: 'cl',
    bookingId: 'b',
    seriesId: 'se',
    players: [{ playerId: 'p' }],
    groupIds: ['g', 'g2'],
    unusedUploads: [
      { kind: 'photo', id: 'ph', playerId: 'q' },
      { kind: 'attachment', id: 'at', groupId: 'g3' },
      { kind: 'mediaFile', id: 'mf', owner: { kind: 'venue', venueId: 'v2' } },
    ],
    divisions: name === 'startSeason' ? [{ competitionId: 'k' }] : ['k'],
    context: { kind: 'session', sessionId: 's' },
    about: { kind: 'session', sessionId: 's' },
    kind: 'session',
  }
  return base
}

function partsOf(ask: ScopeAsk): Set<HistoryPart> {
  return new Set((ask.history ?? []).flatMap((part) => part.parts))
}

/** The commands that write the ledger or a payment claim. */
const writesMoney = [
  'addCharge',
  'chargeDropIns',
  'chargeMonthly',
  'claimPayment',
  'confirmPaymentClaim',
  'finishSession',
  'recordExpense',
  'recordOpening',
  'refusePaymentClaim',
  'registerPayment',
  'reverseEntry',
  'splitCourt',
  'withdrawPaymentClaim',
] as const satisfies readonly CommandName[]

describe('what each command reads', () => {
  it('names every command of the contract, and nothing else', () => {
    expect(Object.keys(commandScopes).sort()).toEqual([...commandNames].sort())
  })

  it('flags as money every command that writes money', () => {
    for (const name of writesMoney) expect(commandDoc(name).money, name).toBe(true)
  })

  it('reads the money of the group for every command that writes money', () => {
    for (const name of writesMoney) {
      const ask = declared(name)
      const whole = (ask.whole ?? []).length > 0
      expect(whole || partsOf(ask).has('money'), name).toBe(true)
    }
  })

  it('asks who may be a party in the caixa as a fact, never loading the record', () => {
    for (const name of [
      'registerPayment',
      'claimPayment',
      'confirmPaymentClaim',
      'addCharge',
      'recordExpense',
      'createPool',
      'editPool',
    ] as const) {
      const ask = declared(name)
      expect(ask.facts ?? [], name).toContain('attendees')
      expect(partsOf(ask).has('record'), name).toBe(false)
    }
  })

  it('applies the entry policy from a fact, never loading the record or the money', () => {
    for (const name of ['answerSession', 'applyToCall'] as const) {
      const ask = declared(name)
      expect(ask.facts ?? [], name).toContain('trustProfile')
      const parts = partsOf(ask)
      expect(parts.has('record') || parts.has('money'), name).toBe(false)
    }
    expect(declared('applyToCall').facts ?? []).toContain('networkCard')
  })

  it('never loads a history on the match day', () => {
    for (const name of commandNames) {
      if (commandPermissions[name].kind !== 'match') continue
      const ask = declared(name)
      expect(ask.history ?? [], name).toEqual([])
      expect(ask.whole ?? [], name).toEqual([])
    }
  })

  it('reads a whole group only where a Player is folded into another or forgotten, or a group is deleted or restored', () => {
    const whole = commandNames.filter((name) => (declared(name).whole ?? []).length > 0)
    expect(whole.sort()).toEqual(
      [
        'answerGroupInvitation',
        'deleteGroup',
        'erasePerson',
        'forgetPlayer',
        'linkPlayer',
        'mergePlayers',
        'restoreGroup',
      ].sort(),
    )
  })

  /*
   * What a command writes outside its input's rows is locked before it plans
   * (`writes`): a trust command that changes a Person names that Person, and a
   * person named only to be read (a payer, an applicant) is never locked.
   */
  it('locks the Person a trust command writes (the claimant, the one verified), and no person it only reads', () => {
    function writing(kind: 'me' | 'people'): CommandName[] {
      return commandNames.filter((name) => (declared(name).writes ?? []).includes(kind)).sort()
    }
    expect(writing('people')).toEqual(['verifyIdentity'])
    expect(writing('me')).toEqual(
      [
        'cancelErasure',
        'claimProfile',
        'erasePerson',
        'postAvailability',
        'requestErasure',
        'setContact',
        'setPersonCode',
        'updatePerson',
        'withdrawAvailability',
      ].sort(),
    )
    expect(declared('verifyIdentity').people).toEqual(['p'])
    expect(declared('claimProfile').people).toEqual(['p'])
  })

  /* Erasure reads the core of every group the person plays in, named by the caller (C27.14). */
  it('reads the core of each group an erasure names, and whether its code is still free on cancel', () => {
    expect(declared('requestErasure').core).toEqual([{ group: 'g' }, { group: 'g2' }])
    expect(declared('cancelErasure').core).toEqual([{ group: 'g' }, { group: 'g2' }])
    expect(declared('cancelErasure').probes).toEqual(['codeFree'])
    /* Day 8 writes in each of them: the vouches, invitations, applications and media tags it ends. */
    expect(declared('erasePerson').whole).toEqual([
      { group: 'g' },
      { group: 'g2' },
      { group: 'g3' },
    ])
    /* An upload no row uses is read where it is kept: a receipt's group, a photo's Player, a picture's venue. */
    expect(declared('erasePerson').people).toEqual(['q'])
    expect(declared('erasePerson').venues).toEqual([{ row: 'venues', id: 'v2' }])
  })

  it('takes the address lock for a new championship, and locks the group it makes', () => {
    const entry = commandScopes.createCompetition as (input: unknown) => ScopeAsk
    expect(entry({ competitionId: 'k', groupId: 'g' }).writes).toEqual(['address'])
    const opened = entry({ competitionId: 'k', newGroup: { groupId: 'ng', membershipId: 'ms' } })
    expect(opened.writes).toEqual(['address'])
    expect(opened.core).toEqual([{ group: 'ng' }])
  })
})
