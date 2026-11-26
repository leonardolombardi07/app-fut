import {
  LedgerEntryId,
  LocalDate,
  type Centavos,
  type CommandInput,
  type Session,
} from '@repo/domain'
import { newId } from './clock'
import { collections } from './collections'
import { currentPlayerId } from './persona'
import { reversible, send } from './send'

/*
 * Hiring someone from the network for a session (a goalkeeper, most often)
 * and how people reach each other outside the app.
 *
 * Undo: answers on a call are not in the history (others act on them, as for
 * applications). A contact channel is, like the player's other details: it is
 * the player's own, and putting it back changes nothing anyone acted on.
 */

/** A request taken back by the player, or a booking cancelled by either side. Not undoable. */
export function withdrawApplication(input: { callId: string; playerId: string }): Promise<boolean> {
  return send('withdrawApplication', input)
}

export type ContactChange = CommandInput<'setContact'>

/** What one channel of the viewer's contact is now, in the command's own shape. */
function storedContact(channel: ContactChange['channel']): ContactChange | undefined {
  const player = collections().players.get(currentPlayerId())
  if (!player) return undefined
  const contact = player.contact
  switch (channel) {
    case 'whatsapp':
      return { channel, entry: contact?.whatsapp ?? null }
    case 'phone':
      return { channel, entry: contact?.phone ?? null }
    case 'instagram':
      return { channel, entry: contact?.instagram ?? null }
  }
}

/** One channel of the viewer's own contact; a `null` entry removes it. Live, with undo. */
export function setContact(change: ContactChange): Promise<boolean> {
  return reversible({
    label: { id: 'change.contact' },
    read: () => storedContact(change.channel),
    write: (value) => send('setContact', value),
    next: change,
  })
}

/**
 * The pot pays a booked goalkeeper: an expense of the session, shared by the
 * pot, as the caixa's goalkeeper shortcut records it. Money is confirmed
 * first and never in the undo history; a mistake is reversed in the caixa.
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
