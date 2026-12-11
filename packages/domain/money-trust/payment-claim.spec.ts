import { describe, expect, it } from 'vitest'
import {
  GroupId,
  Instant,
  LedgerEntryId,
  PaymentClaim,
  PaymentClaimId,
  PlayerId,
  centavos,
  claimedByPlayer,
  claimedCharges,
  defaultLedgerSettings,
  ledgerAccess,
  mayClaimPayment,
  mayDecideClaim,
  pendingClaims,
  seesClaim,
} from '../src'

/*
 * Who may say they paid, who decides, who reads a claim, and what of it
 * counts while nobody has decided (architecture.md section 20, "Paid, said
 * and confirmed").
 */

const bruno = PlayerId.parse('bruno')
const carla = PlayerId.parse('carla')

function claim(id: string, playerId: PlayerId, amount: number, more: object = {}): PaymentClaim {
  return PaymentClaim.parse({
    id: PaymentClaimId.parse(id),
    groupId: GroupId.parse('group'),
    playerId,
    amount,
    at: Instant.parse(`2026-12-1${id.length}T10:00:00.000Z`),
    state: 'pending',
    ...more,
  })
}

describe('payment claims', () => {
  const organizer = ledgerAccess('admin', defaultLedgerSettings)
  const member = ledgerAccess('member', { recording: 'members', visibility: 'everything' })
  const guest = ledgerAccess('guest', defaultLedgerSettings)
  const outsider = ledgerAccess('outsider', defaultLedgerSettings)

  it('lets anyone in the group claim and only the caixa managers decide', () => {
    expect([organizer, member, guest, outsider].map(mayClaimPayment)).toEqual([
      true,
      true,
      true,
      false,
    ])
    /* Even a member who records and sees everything does not confirm money reaching the pot. */
    expect([organizer, member, guest, outsider].map(mayDecideClaim)).toEqual([
      true,
      false,
      false,
      false,
    ])
  })

  it('shows a claim to its payer and the managers, never to the rest of the group', () => {
    const own = claim('a', bruno, 1000)
    expect(seesClaim(organizer, carla, own)).toBe(true)
    expect(seesClaim(member, bruno, own)).toBe(true)
    expect(seesClaim(member, carla, own)).toBe(false)
  })

  it('counts only what is still pending, and the fees it names', () => {
    const fee = LedgerEntryId.parse('fee')
    const claims = [
      claim('aa', bruno, 1000, { settles: fee }),
      claim('a', bruno, 500),
      claim('b', bruno, 700, {
        state: 'refused',
        decidedBy: carla,
        decidedAt: '2026-12-12T10:00:00.000Z',
      }),
      claim('c', carla, 300, { state: 'withdrawn', decidedAt: '2026-12-12T10:00:00.000Z' }),
    ]
    expect(claimedByPlayer(claims, bruno)).toBe(centavos(1500))
    expect(claimedByPlayer(claims, carla)).toBe(centavos(0))
    expect([...claimedCharges(claims)]).toEqual([fee])
    expect(pendingClaims(claims).map((each) => each.id)).toEqual(['a', 'aa'])
  })
})
