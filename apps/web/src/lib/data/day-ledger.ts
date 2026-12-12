import { type GroupId, type LedgerEntry, type PlayerId, type SessionId } from '@repo/domain'
import { useEffect } from 'react'
import { askHistorySliceAhead, useHistorySlice } from './named-queries'
import { useStanding } from './insights'

/**
 * A pelada's money: every caixa entry of the day, its reversals and the
 * payments that settle its charges (`session=` on the ledger's history
 * pages), never the whole ledger. What a day's screens decide from: the
 * court already recorded, the goalkeepers paid, who still owes for it. Waits
 * for every page. Someone from outside the group reads no caixa: nothing is
 * asked for them, and they get no entries.
 */
export function useDayLedger(
  groupId: GroupId,
  sessionId: SessionId,
  viewer: PlayerId,
): readonly LedgerEntry[] {
  const { standing } = useStanding(groupId, viewer)
  return useHistorySlice('ledger', groupId, { session: sessionId }, standing !== 'outsider')
}

/** Asks for the day's money while the day's screen waits for its other reads. */
export function useAskDayLedger(groupId: GroupId, sessionId: SessionId, viewer: PlayerId): void {
  const { standing } = useStanding(groupId, viewer)
  const asked = standing !== 'outsider'
  useEffect(() => {
    askHistorySliceAhead('ledger', viewer, groupId, { session: sessionId }, asked)
  }, [groupId, sessionId, viewer, asked])
}
