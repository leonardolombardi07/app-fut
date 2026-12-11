import { describe, expect, it } from 'vitest'
import { computeRating, minReviewersShown, peerOf, skillScore, trimmedMean } from '../src'

/*
 * The rating's peer part (data-loading.md section 15): reviews count only
 * from `minReviewersShown` reviewers, for everyone alike, so nobody can work
 * a lone review back out of a rating they are shown.
 */

const overall = skillScore(60)
const results = { won: 2, drawn: 1, lost: 1 }

describe('the rating from reviews', () => {
  it('leaves the rating where it was until three people reviewed', () => {
    const none = computeRating({ overall, peer: null, results })
    for (const scores of [[95], [95, 20]]) {
      const peer = peerOf(scores)
      expect(peer, String(scores.length)).toBeNull()
      expect(computeRating({ overall, peer, results }), String(scores.length)).toEqual(none)
    }
  })

  it('counts them from three on, by their trimmed mean and their number', () => {
    const scores = [80, 70, 90, 40, 100]
    const peer = peerOf(scores)
    expect(minReviewersShown).toBe(3)
    expect(peer).toEqual({ mean: trimmedMean(scores), count: scores.length })
    const rating = computeRating({ overall, peer, results })
    const part = rating.parts.find((entry) => entry.source === 'peer')
    expect(part?.value).toBe(skillScore(80))
    expect(part?.weight).toBeGreaterThan(0)
    expect(rating.value).not.toBe(computeRating({ overall, peer: null, results }).value)
  })
})
