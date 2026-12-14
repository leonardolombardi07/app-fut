import { z } from 'zod'
import { Instant, PlayerId } from './ids'

/*
 * "Melhores da pelada": everyone at a session ranks the players they thought
 * best, and the ballots are combined into one ranking (architecture.md
 * section 18, "The best of the session").
 *
 * The weighting follows the rating's (`computeRating`): the organizers' view
 * is a seed whose share shrinks as the players' ballots come in, so the
 * organizers decide alone only when nobody else voted, and never outvote a
 * session that did.
 */

/** The longest ballot: a top five. The best one alone, or nothing, is as valid. */
export const maxRanked = 5

/**
 * Points per place, fixed whatever the ballot's length: a ballot naming only
 * the best gives them what a full ballot gives its first, no more.
 */
export const placePoints = [5, 4, 3, 2, 1] as const

/** Whose voice a ballot is, stamped by the server from the voter's standing when it is cast. */
export const BallotVoice = z.enum(['organizer', 'player'])
export type BallotVoice = z.infer<typeof BallotVoice>

/** An ordered top list, best first. Empty is "no ranking". */
export const Ranking = z
  .array(PlayerId)
  .max(maxRanked)
  .refine((ranking) => new Set(ranking).size === ranking.length, 'A player is ranked once')
export type Ranking = z.infer<typeof Ranking>

/** One person's ranking of a session. A ballot is never empty: taking it back removes it. */
export const RankedBallot = z.object({
  voterId: PlayerId,
  voice: BallotVoice,
  ranking: Ranking.refine((ranking) => ranking.length > 0, 'A ballot ranks someone'),
  at: Instant,
})
export type RankedBallot = z.infer<typeof RankedBallot>

/**
 * Put `playerId` at `to` (0 is the best), or take it off with `null`. The one
 * move behind dragging, tapping and the keyboard. A player added to a full
 * ballot pushes the last one off, unless put past its end, which changes
 * nothing; on a shorter ballot an index past the end appends.
 */
export function moveInRanking(
  ranking: readonly PlayerId[],
  playerId: PlayerId,
  to: number | null,
): PlayerId[] {
  const rest = ranking.filter((id) => id !== playerId)
  if (to === null) return rest
  const at = Math.max(0, Math.min(to, rest.length))
  if (!ranking.includes(playerId) && at >= maxRanked) return [...ranking]
  return [...rest.slice(0, at), playerId, ...rest.slice(at)].slice(0, maxRanked)
}

/** One player's place in a ranking. */
export const BestStanding = z.object({
  playerId: PlayerId,
  /** 1 is the best. Players level on score and first places share a place. */
  place: z.number().int().positive(),
  /** 0 to 100: share of the most points possible, so 100 is everyone's first. */
  score: z.number().nonnegative(),
  /** Weighted share of ballots that put them first, 0 to 1. Breaks level scores. */
  firsts: z.number().nonnegative(),
})
export type BestStanding = z.infer<typeof BestStanding>

export const BestPart = z.object({
  voice: BallotVoice,
  ballots: z.number().int().nonnegative(),
  /** Share of the combined score, 0 to 1. The parts add up to 1 when anyone voted. */
  weight: z.number().nonnegative(),
  standings: z.array(BestStanding),
})
export type BestPart = z.infer<typeof BestPart>

/**
 * The combined ranking and each voice's own. Computed by the server from
 * every ballot and never stored; a reader is sent what of it shows
 * (`bestShown`), never who ranked whom.
 */
export const BestOf = z.object({
  standings: z.array(BestStanding),
  parts: z.object({ organizer: BestPart, player: BestPart }),
})
export type BestOf = z.infer<typeof BestOf>

/** The players' share never goes past this: the organizers keep a voice. */
const maxPlayersWeight = 0.8
/** Player ballots at which the players hold half of `maxPlayersWeight`. */
const playersHalfLife = 3

/** How much each voice counts, given how many ballots each part has. */
export function voiceWeights(counts: { organizer: number; player: number }): {
  organizer: number
  player: number
} {
  if (counts.player === 0) return { organizer: counts.organizer > 0 ? 1 : 0, player: 0 }
  if (counts.organizer === 0) return { organizer: 0, player: 1 }
  const player = (maxPlayersWeight * counts.player) / (counts.player + playersHalfLife)
  return { organizer: 1 - player, player }
}

type Sums = Map<PlayerId, { score: number; firsts: number }>

/** Each part averages its own ballots, so four organizers weigh as one. */
function partSums(ballots: readonly RankedBallot[]): Sums {
  const sums: Sums = new Map()
  const best = placePoints[0]
  for (const ballot of ballots) {
    ballot.ranking.forEach((playerId, index) => {
      const points = placePoints[index] ?? 0
      const sum = sums.get(playerId) ?? { score: 0, firsts: 0 }
      sum.score += points / best / ballots.length
      if (index === 0) sum.firsts += 1 / ballots.length
      sums.set(playerId, sum)
    })
  }
  return sums
}

/* Scores are sums of fractions; equal ones may differ in the last bits. */
const level = 1e-9

/** `a - b`, or 0 when they are level within rounding. */
function apart(a: number, b: number): number {
  return Math.abs(a - b) < level ? 0 : a - b
}

function rank(sums: Sums): BestStanding[] {
  const rows = [...sums]
    .map(([playerId, sum]) => ({ playerId, score: sum.score * 100, firsts: sum.firsts }))
    .filter((row) => row.score > 0)
    .sort(
      (a, b) =>
        apart(b.score, a.score) ||
        apart(b.firsts, a.firsts) ||
        a.playerId.localeCompare(b.playerId),
    )
  const standings: BestStanding[] = []
  rows.forEach((row, index) => {
    const before = standings[index - 1]
    const shared =
      before !== undefined &&
      apart(before.score, row.score) === 0 &&
      apart(before.firsts, row.firsts) === 0
    standings.push({ ...row, place: shared ? before.place : index + 1 })
  })
  return standings
}

/** The combined ranking, and each voice's own ranking with its weight. */
export function bestOf(ballots: readonly RankedBallot[]): BestOf {
  const organizers = ballots.filter((ballot) => ballot.voice === 'organizer')
  const players = ballots.filter((ballot) => ballot.voice === 'player')
  const weights = voiceWeights({ organizer: organizers.length, player: players.length })
  const organizerSums = partSums(organizers)
  const playerSums = partSums(players)

  const combined: Sums = new Map()
  for (const [sums, weight] of [
    [organizerSums, weights.organizer],
    [playerSums, weights.player],
  ] as const) {
    for (const [playerId, sum] of sums) {
      const row = combined.get(playerId) ?? { score: 0, firsts: 0 }
      row.score += sum.score * weight
      row.firsts += sum.firsts * weight
      combined.set(playerId, row)
    }
  }

  return {
    standings: rank(combined),
    parts: {
      organizer: {
        voice: 'organizer',
        ballots: organizers.length,
        weight: weights.organizer,
        standings: rank(organizerSums),
      },
      player: {
        voice: 'player',
        ballots: players.length,
        weight: weights.player,
        standings: rank(playerSums),
      },
    },
  }
}

/** A place in the combined ranking, with nothing of what made it. */
export const BestPlace = z.object({
  playerId: PlayerId,
  /** 1 is the best. Players level on score and first places share a place. */
  place: z.number().int().positive(),
})
export type BestPlace = z.infer<typeof BestPlace>

/** A voice shows its part from this many ballots (the owner's decision 60, 2026-12-14). */
export const shownPartBallots = 2

/**
 * A ranked vote's result as every reader is sent it (decision 60). `full`:
 * the combined ranking with its scores and each voice's part, as `bestOf`
 * counts it. `order`: the combined places alone, while a voice has fewer than
 * `shownPartBallots` ballots: a part of one ballot is that ballot, and the
 * scores, first places, weights or counts of the other part would let it be
 * worked back. The same for every reader, the one who cast it included.
 */
export const BestShown = z.discriminatedUnion('detail', [
  z.object({
    detail: z.literal('full'),
    standings: z.array(BestStanding),
    parts: z.object({ organizer: BestPart, player: BestPart }),
  }),
  z.object({ detail: z.literal('order'), standings: z.array(BestPlace) }),
])
export type BestShown = z.infer<typeof BestShown>
export type BestShownFull = Extract<BestShown, { detail: 'full' }>

/** What of `best` every reader is sent: all of it, or the order alone (decision 60). */
export function bestShown(best: BestOf): BestShown {
  const { organizer, player } = best.parts
  if (organizer.ballots >= shownPartBallots && player.ballots >= shownPartBallots) {
    return { detail: 'full', ...best }
  }
  return {
    detail: 'order',
    standings: best.standings.map(({ playerId, place }) => ({ playerId, place })),
  }
}

/**
 * `best` as the web app of f849ab12 reads it (`result.best`, which it parses
 * whole): all of it when it shows, else the order with every score, first
 * place, weight and count at 0, so a tab opened before this release still
 * shows the order and nothing to work a ballot back from. Goes the release
 * after the one that brings `result.shown` (docs/roadmap.md).
 */
export function bestOfBefore(shown: BestShown): BestOf {
  if (shown.detail === 'full') return { standings: shown.standings, parts: shown.parts }
  function empty(voice: BallotVoice): BestPart {
    return { voice, ballots: 0, weight: 0, standings: [] }
  }
  return {
    standings: shown.standings.map((row) => ({ ...row, score: 0, firsts: 0 })),
    parts: { organizer: empty('organizer'), player: empty('player') },
  }
}

/**
 * A ranked vote's result as the reader has it: the server's when the row
 * carries one (the ballots then hold only the reader's own), else worked out
 * from the ballots, which are then all of them (the server's own rows).
 */
export function bestOfServed(poll: {
  ballots: readonly RankedBallot[]
  result?: { shown: BestShown } | undefined
}): BestShown {
  return poll.result?.shown ?? bestShown(bestOf(poll.ballots))
}

/** How many ballots a ranked vote holds, all voices together; only a full result says. */
export function ballotCount(best: BestShownFull): number {
  return best.parts.organizer.ballots + best.parts.player.ballots
}

/** Who the ranking crowns: the one first place, never a shared one. */
export function bestOfWinner(standings: readonly BestPlace[]): PlayerId | null {
  const [first, second] = standings
  if (first === undefined) return null
  return second?.place === first.place ? null : first.playerId
}
