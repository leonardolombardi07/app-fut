import { describe, expect, it } from 'vitest'
import {
  PlayerId,
  centavos,
  courtLeftOut,
  courtSplit,
  type Billing,
  type CourtSplit,
} from '../src/index'

/*
 * The court split (architecture.md section 20, "Members and how they pay"):
 * everyone present counts for an equal part; members billed monthly and a
 * hired goalkeeper are left out and their parts go to the pot; everyone else
 * pays exactly the same part. The shares always add up to the court's price.
 */

function people(billings: readonly (Billing | 'none')[]) {
  const present = billings.map((_, index) => PlayerId.parse(`p${String(index)}`))
  const billingOf = new Map(present.map((id, index) => [id, billings[index] ?? 'none']))
  function membershipOf(playerId: PlayerId) {
    const billing = billingOf.get(playerId)
    return billing === undefined || billing === 'none' ? undefined : { billing }
  }
  return { present, membershipOf }
}

function total(split: CourtSplit): number {
  return split.shares.reduce((sum, share) => sum + share.amount, 0)
}

describe('courtSplit', () => {
  it('divides it all among the present when nobody is left out', () => {
    const { present, membershipOf } = people(['unset', 'dropIn', 'none'])
    const split = courtSplit(centavos(10000), present, membershipOf)
    expect(split.shares.map((share) => share.amount)).toEqual([3334, 3333, 3333])
    expect(split.pot).toBe(0)
    expect(split.leftOut).toEqual([])
  })

  it('leaves monthly members and a hired keeper out, their parts to the pot', () => {
    const { present, membershipOf } = people(['monthly', 'unset', 'hired', 'dropIn', 'none'])
    const split = courtSplit(centavos(10000), present, membershipOf)
    expect(split.leftOut).toEqual([
      { playerId: present[0], reason: 'monthly' },
      { playerId: present[2], reason: 'hired' },
    ])
    expect(split.payers).toEqual([present[1], present[3], present[4]])
    /* The part is the price over everyone present, not over those who pay. */
    expect(split.each).toBe(2000)
    expect(split.pot).toBe(4000)
    expect(split.shares).toEqual([
      { party: present[1], amount: 2000 },
      { party: present[3], amount: 2000 },
      { party: present[4], amount: 2000 },
      { party: 'pot', amount: 4000 },
    ])
  })

  it('gives the pot all of it when everyone present is left out', () => {
    const { present, membershipOf } = people(['monthly', 'hired'])
    const split = courtSplit(centavos(9001), present, membershipOf)
    expect(split.payers).toEqual([])
    expect(split.shares).toEqual([{ party: 'pot', amount: 9001 }])
  })

  it('records nothing when nobody was there', () => {
    expect(courtSplit(centavos(10000), [], () => undefined).shares).toEqual([])
  })

  it('always adds up to the price, every payer paying the same, never more than a fair part', () => {
    const mixes: (Billing | 'none')[][] = [
      ['unset'],
      ['monthly', 'unset', 'unset'],
      ['hired', 'monthly', 'dropIn', 'none', 'unset', 'unset', 'monthly'],
      ['dropIn', 'dropIn', 'dropIn', 'dropIn', 'dropIn', 'dropIn', 'hired'],
    ]
    for (const mix of mixes) {
      const { present, membershipOf } = people(mix)
      for (let price = 1; price < 3000; price += 97) {
        const split = courtSplit(centavos(price), present, membershipOf)
        expect(total(split)).toBe(price)
        const paid = split.shares.filter((share) => share.party !== 'pot')
        expect(paid.map((share) => share.party)).toEqual(split.payers)
        const fair = Math.ceil(price / present.length)
        for (const share of paid) expect(share.amount).toBeLessThanOrEqual(fair)
        if (split.leftOut.length > 0) {
          expect(new Set(paid.map((share) => share.amount)).size).toBeLessThanOrEqual(1)
        }
        expect(split.payers.length + split.leftOut.length).toBe(present.length)
      }
    }
  })

  it('reads the reason from the billing alone', () => {
    expect(courtLeftOut(undefined)).toBeUndefined()
    expect(courtLeftOut({ billing: 'unset' })).toBeUndefined()
    expect(courtLeftOut({ billing: 'dropIn' })).toBeUndefined()
    expect(courtLeftOut({ billing: 'monthly' })).toBe('monthly')
    expect(courtLeftOut({ billing: 'hired' })).toBe('hired')
  })
})
