import {
  reviewSummary,
  type GroupId,
  type PlayerId,
  type QueryInput,
  type QueryResult,
  type Review,
  type ReviewSummary,
} from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueryKept, useWholeHistory } from './named-queries'

/**
 * What the viewer may read of one player's reviews in a group, worked out on
 * the server (`playerReviews`): under three reviewers only the organizers get
 * a number, and nobody gets another person's review. Waits for the first
 * answer; `undefined` when the group refused it (the viewer is not in it).
 */
export function usePlayerReviewsView(
  groupId: GroupId,
  playerId: PlayerId,
): QueryResult<'playerReviews'> | undefined {
  return useNamedQueryKept('playerReviews', { groupId, playerId })
}

/**
 * Every review of one player, for the organizers' list of who said what: the
 * history pages filtered by player, read to the end, since the summary
 * weighs them all. Only the organizers may read them.
 */
export function usePlayerReviewRows(
  groupId: GroupId,
  playerId: PlayerId,
): { summary: ReviewSummary; complete: boolean; failed: boolean; more: () => void } {
  const { rows, complete, failed, more } = useWholeHistory('reviews', groupId, { player: playerId })
  const summary = useMemo(() => reviewSummary(rows as readonly Review[]), [rows])
  return { summary, complete, failed, more }
}

/**
 * What the review form may be about, in the order it offers them, and why an
 * overall impression is refused if it is (`reviewOptions`). Keeps the last
 * answer while a new anchor is asked, so the form never blanks; `undefined`
 * only before the first answer came or when the group refused it.
 */
export function useReviewOptions(
  input: QueryInput<'reviewOptions'>,
): QueryResult<'reviewOptions'> | undefined {
  return useNamedQueryKept('reviewOptions', input)
}
