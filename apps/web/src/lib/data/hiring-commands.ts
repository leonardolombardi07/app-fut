import {
  LedgerEntryId,
  LocalDate,
  type Centavos,
  type CommandInput,
  type Session,
  ApplicantId,
  OpenCallId,
} from '@repo/domain'
import { newId } from './clock'
import { send } from './send'

/* Others act on the answers to a call, so each is confirmed first. */

export function withdrawApplication(input: { callId: string; playerId: string }): Promise<boolean> {
  return send('withdrawApplication', {
    callId: OpenCallId.parse(input.callId),
    applicantId: ApplicantId.parse(input.playerId),
  })
}

export type ContactChange = CommandInput<'setContact'>

/** One channel of the viewer's own contact; a `null` entry removes it. Live. */
export function setContact(change: ContactChange): Promise<boolean> {
  return send('setContact', change)
}

/**
 * An expense of the session, shared by the pot, as the caixa's goalkeeper
 * shortcut records it. A mistake is reversed in the caixa.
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
