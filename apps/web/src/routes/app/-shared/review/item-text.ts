import { type ReviewItem } from '@repo/domain'
import { type IntlShape } from 'react-intl'

/** How many things an item is about: lines, matches, players or goals. */
export function countOf(item: ReviewItem): number {
  switch (item.kind) {
    case 'nothingLogged':
    case 'logMatches':
      return 1
    case 'presenceUnchecked':
      return item.confirmed
    case 'confirmedNotPlayed':
    case 'absentButPlayed':
      return item.playerIds.length
    case 'goalsWithoutScorer':
    case 'scorerNotOnSide':
    case 'pendingClaims':
    case 'goalsWithoutMinute':
      return item.matches.reduce((sum, row) => sum + row.eventIds.length, 0)
    case 'matchesWithoutLineups':
      return item.matchIds.length
    case 'tallyAboveMatches':
      return item.missing
    case 'tallyUnnamed':
      return item.goals
  }
}

/** An item in words: what it is, and a line on what to do. */
export function itemText(intl: IntlShape, item: ReviewItem): { title: string; hint: string } {
  const count = countOf(item)
  return {
    title: intl.formatMessage({ id: `dataReview.item.${item.kind}` }),
    hint: intl.formatMessage({ id: `dataReview.item.${item.kind}.hint` }, { count }),
  }
}
