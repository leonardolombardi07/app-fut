import {
  LedgerEntryId,
  LocalDate,
  type Centavos,
  type CommandInput,
  type Session,
} from '@repo/domain'
import { newId } from './clock'
import { send } from './send'

/*
 * Hiring someone from the network for a session (a goalkeeper, most often)
 * and how people reach each other outside the app. Others act on the answers
 * to a call, so each is confirmed first.
 */

/** A request taken back by the player, or a booking cancelled by either side. */
export function withdrawApplication(input: { callId: string; playerId: string }): Promise<boolean> {
  return send('withdrawApplication', input)
}

export type ContactChange = CommandInput<'setContact'>

/** One channel of the viewer's own contact; a `null` entry removes it. Live. */
export function setContact(change: ContactChange): Promise<boolean> {
  return send('setContact', change)
}

/**
 * The pot pays a booked goalkeeper: an expense of the session, shared by the
 * pot, as the caixa's goalkeeper shortcut records it. Money is confirmed
 * first; a mistake is reversed in the caixa.
 */
export function recordKeeperPayment(input: {
  session: Pick<Session, 'id' | 'groupId'>
  amount: Centavos
  /** Names the keeper, who is not a party of the group's caixa. */
  title: string
  /** The session's day, as "YYYY-MM-DD". */
  date: string
}): Promise<boolean> {
  return send('recordExpense', {
    entryId: LedgerEntryId.parse(newId()),
    groupId: input.session.groupId,
    title: input.title,
    category: 'goalkeeper',
    amount: input.amount,
    paidBy: 'pot',
    date: LocalDate.parse(input.date),
    split: { method: 'equal', among: ['pot'] },
    sessionId: input.session.id,
  })
}
