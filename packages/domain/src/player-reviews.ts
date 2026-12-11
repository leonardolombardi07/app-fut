import { AttributeGroup, attributesIn, type AttributeName } from './attributes'
import { type Instant, type PlayerId } from './ids'
import { type Standing } from './permissions'
import { type Player } from './player'
import {
  minReviewersShown,
  reviewAccess,
  reviewSummary,
  reviewTrend,
  type Consensus,
  type Review,
  type ReviewTrendPoint,
} from './review'

/*
 * What one viewer may read of one player's reviews in a group
 * (data-loading.md section 15, `playerReviews`; architecture.md section 26,
 * "Who reads what"). The consensus is worked out from every review on the
 * server, and only what the viewer may read leaves it: nobody but the
 * organizers learns who said what, and under `minReviewersShown` reviewers
 * only they get a number. The organizers read the reviews themselves through
 * history pages; this answer never carries another person's review.
 */

export type PlayerReviewsView = {
  /** `everything`: the organizers; `consensus`: the numbers; `tooFew`: under three reviewers; `none`: nothing. */
  access: 'everything' | 'consensus' | 'tooFew' | 'none'
  /** How many reviewers count now; absent for `none`. */
  reviewers: number | null
  /** The main score; only with `everything` or `consensus`. */
  overall: Consensus | null
  /** Each voice apart and the latest review's date: the organizers' alone. */
  voices: { organizer: Consensus | null; player: Consensus | null } | null
  lastAt: Instant | null
  /** Per group, then per detail, in display order: to others only from three reviewers. */
  groups: { group: AttributeGroup; consensus: Consensus }[]
  details: { group: AttributeGroup; name: AttributeName; consensus: Consensus }[]
  /** Some group or detail was rated but too few rated it to show. */
  attributesHeld: boolean
  /** The consensus over time: to others only the points three or more people made. */
  trend: ReviewTrendPoint[]
  /** The viewer's own reviews of the player, withdrawn ones included, newest first. */
  mine: Review[]
}

export function playerReviewsOf(input: {
  /** Every review of this player in this group. */
  reviews: readonly Review[]
  viewer: { standing: Standing; isSelf: (playerId: PlayerId) => boolean }
  player: Pick<Player, 'ageBand' | 'adultFrom'>
  at: Instant
}): PlayerReviewsView {
  const summary = reviewSummary(input.reviews)
  const access = reviewAccess({
    viewer: input.viewer.standing,
    player: input.player,
    reviewers: summary.current.length,
    at: input.at,
  }).kind
  const mine = input.reviews
    .filter((review) => input.viewer.isSelf(review.reviewerId))
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
  const everything = access === 'everything'
  const reads = everything || access === 'consensus'
  function shown(consensus: Consensus | undefined): consensus is Consensus {
    return consensus !== undefined && (everything || consensus.reviewers >= minReviewersShown)
  }
  const groups: PlayerReviewsView['groups'] = []
  const details: PlayerReviewsView['details'] = []
  let held = false
  for (const group of AttributeGroup.options) {
    const consensus = summary.groups.get(group)
    if (shown(consensus)) groups.push({ group, consensus })
    else if (consensus !== undefined) held = true
    for (const { name } of attributesIn(group)) {
      const detail = summary.details.get(name)
      if (shown(detail)) details.push({ group, name, consensus: detail })
      else if (detail !== undefined) held = true
    }
  }
  return {
    access,
    reviewers: access === 'none' ? null : summary.current.length,
    overall: reads ? summary.overall : null,
    voices: everything ? summary.voices : null,
    lastAt: everything ? summary.lastAt : null,
    groups: reads ? groups : [],
    details: reads ? details : [],
    attributesHeld: reads && held,
    trend: reads
      ? reviewTrend(input.reviews).filter(
          (point) => everything || point.reviewers >= minReviewersShown,
        )
      : [],
    mine,
  }
}
