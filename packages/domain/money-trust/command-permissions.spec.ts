import { describe, expect, it } from 'vitest'
import {
  actionsChecked,
  can,
  commandNames,
  commandPermissions,
  type CommandName,
  type CommandPermission,
} from '../src'

/* The command-to-permission map (C22.8): who may send each command, in one place the API and the app share. */

function gate(name: CommandName): CommandPermission {
  return commandPermissions[name]
}

describe('the command-to-permission map', () => {
  it('names every command of the contract, and nothing else', () => {
    expect(Object.keys(commandPermissions).sort()).toEqual([...commandNames].sort())
  })

  it('gates the caixa on its own rules or on ledger.edit', () => {
    for (const name of [
      'registerPayment',
      'claimPayment',
      'confirmPaymentClaim',
      'recordExpense',
      'reverseEntry',
    ] as const) {
      expect(gate(name)).toEqual({ kind: 'ledger' })
    }
    for (const name of ['setGroupFees', 'addCharge', 'chargeMonthly', 'splitCourt'] as const) {
      expect(gate(name)).toEqual({ kind: 'group', action: 'ledger.edit' })
    }
  })

  it('never lets a member or a guest pass a group action that moves money, trust or the roster', () => {
    const memberActions = new Set(['session.answer', 'media.add'])
    for (const name of commandNames) {
      const permission = gate(name)
      if (permission.kind !== 'group' || memberActions.has(permission.action)) continue
      for (const action of actionsChecked(permission)) {
        expect([name, can('member', action), can('guest', action)]).toEqual([name, false, false])
        expect([name, can('admin', action)]).toEqual([name, true])
      }
    }
  })

  it('checks ratings only on top of the roster when adding players, and the roster where one is copied from', () => {
    expect(gate('addPlayers')).toEqual({
      kind: 'group',
      action: 'roster.edit',
      also: 'ratings.edit',
      source: 'roster.edit',
    })
    expect(actionsChecked(gate('addPlayers'))).toEqual(['roster.edit', 'ratings.edit'])
    /* Only adding players copies from another group. */
    for (const name of commandNames) {
      const permission = gate(name)
      if (name === 'addPlayers' || permission.kind !== 'group') continue
      expect([name, permission.source]).toEqual([name, undefined])
    }
  })

  it('leaves trust to the person and its own rules', () => {
    expect(gate('verifyIdentity')).toEqual({ kind: 'person' })
    expect(gate('setContact')).toEqual({ kind: 'person' })
    expect(gate('claimProfile')).toEqual({ kind: 'rule', rule: 'profileClaim' })
    expect(gate('reviewPlayer')).toEqual({ kind: 'rule', rule: 'review' })
    expect(gate('vouchFor')).toEqual({ kind: 'rule', rule: 'vouch' })
    expect(gate('joinByInvite')).toEqual({ kind: 'rule', rule: 'invite' })
    expect(gate('setEntryPolicy')).toEqual({ kind: 'group', action: 'policy.edit' })
    expect(gate('setTie')).toEqual({ kind: 'group', action: 'ties.edit' })
    for (const name of [
      'verifyIdentity',
      'setContact',
      'claimProfile',
      'reviewPlayer',
      'vouchFor',
    ] as const) {
      expect([name, actionsChecked(gate(name))]).toEqual([name, []])
    }
  })

  it('operates a match by where it is played', () => {
    expect(gate('recordGoal')).toEqual({ kind: 'match' })
    expect(actionsChecked(gate('recordGoal'))).toEqual(['board.operate', 'competition.manage'])
    expect(actionsChecked(gate('issueRuling'))).toEqual(['competition.manage'])
  })
})
