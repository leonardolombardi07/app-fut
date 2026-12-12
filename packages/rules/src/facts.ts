import {
  type GroupId,
  type Instant,
  type NetworkCard,
  type Player,
  type PlayerId,
  type ScopeFact,
  type TrustProfile,
} from '@repo/domain'

/** An outsider's card as a fact: nobody by that id, a minor (never matched across groups), or the card. */
export type NetworkFact =
  { kind: 'unknown' } | { kind: 'minor' } | { kind: 'card'; card: NetworkCard }

/*
 * What a command asks by name instead of reading rows (C22.8 part 2, decision
 * 15, docs/design/notes/w25-handlers-move.md section 8, "Facts"). The three
 * heavy readers each needed one answer that the screens already compute from
 * a group's whole record or from every group: a fact hands the command that
 * answer and never the rows behind it, so declaring it loads nothing.
 *
 * Each fact is computed with the same `@repo/domain` function the helper used.
 * Today `memoryFacts` in `@repo/mocks` answers from memory with the scans the
 * helpers did; the scoped loader answers from a narrow query and may keep an
 * answer until the group's `scope_heads` row moves (`networkCard` is a
 * person's across groups, kept by the person and the day it is asked on).
 */
export type Facts = {
  /** [s] What an entry policy asks about one person in one group: games, show-up rate, vouch, debt. */
  trustProfile: (groupId: GroupId, player: Player) => TrustProfile
  /** [r] Everyone who ever answered a day of the group: with its members, who may be a party in its caixa. */
  attendees: (groupId: GroupId) => ReadonlySet<PlayerId>
  /**
   * [h] What the network may know on the day `at` about someone, by a Person's
   * id or a Player's: their Person and every Player linked to it, across groups.
   */
  networkCard: (id: string, at: Instant) => NetworkFact
}

/** The facts, each ask told to the guard, which reports or refuses one the command did not declare. */
export function declaredFacts(facts: Facts, asked: (fact: ScopeFact) => void): Facts {
  return {
    trustProfile(groupId, player) {
      asked('trustProfile')
      return facts.trustProfile(groupId, player)
    },
    attendees(groupId) {
      asked('attendees')
      return facts.attendees(groupId)
    },
    networkCard(id, at) {
      asked('networkCard')
      return facts.networkCard(id, at)
    },
  }
}
