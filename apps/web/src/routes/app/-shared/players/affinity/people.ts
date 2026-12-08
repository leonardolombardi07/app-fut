import {
  bondOf,
  displayName,
  fullName,
  pairKey,
  type Bonds,
  type Membership,
  type MemberRole,
  type Player,
  type PlayerId,
  type Tie,
} from '@repo/domain'
import { needlesOf, normalize } from '@/lib/search'
import { type Level } from '../search'

export type Person = { player: Player; search: string; role: MemberRole }

/** Who a person is in the group, for the filters: hired goalkeepers are members. */
export const kinds = ['members', 'guests', 'organizers'] as const
export type Kind = (typeof kinds)[number]

const kindOfRole = {
  member: 'members',
  guest: 'guests',
  admin: 'organizers',
} as const satisfies Record<MemberRole, Kind>

export function kindOf(person: Person): Kind {
  return kindOfRole[person.role]
}

/** None chosen is everyone. */
export function ofKinds(chosen: ReadonlySet<Kind>, person: Person): boolean {
  return chosen.size === 0 || chosen.has(kindOf(person))
}

/** `a` before `b` by name. */
export type Pair = { key: string; a: Person; b: Person; kind: Tie['kind'] }

export function peopleOf(
  memberships: readonly Membership[],
  players: ReadonlyMap<PlayerId, Player>,
): Person[] {
  return memberships
    .flatMap((membership) => {
      const player = players.get(membership.playerId)
      return player === undefined
        ? []
        : [
            {
              player,
              search: normalize(`${displayName(player)} ${fullName(player)}`),
              role: membership.role,
            },
          ]
    })
    .sort((x, y) => displayName(x.player).localeCompare(displayName(y.player), 'pt-BR'))
}

/** Apart first, then together (the order of the app's controls), each by name. A tie with someone who left is kept, unseen. */
export function pairsOf(ties: readonly Tie[], people: readonly Person[]): Pair[] {
  const rank = new Map(people.map((person, index) => [person.player.id, index]))
  const pairs: Pair[] = []
  for (const tie of ties) {
    const x = rank.get(tie.a)
    const y = rank.get(tie.b)
    if (x === undefined || y === undefined) continue
    const a = people[Math.min(x, y)]
    const b = people[Math.max(x, y)]
    if (a === undefined || b === undefined) continue
    pairs.push({ key: pairKey(tie.a, tie.b), a, b, kind: tie.kind })
  }
  const order = { apart: 0, together: 1 } as const
  return pairs.sort(
    (x, y) =>
      order[x.kind] - order[y.kind] ||
      (rank.get(x.a.player.id) ?? 0) - (rank.get(y.a.player.id) ?? 0) ||
      (rank.get(x.b.player.id) ?? 0) - (rank.get(y.b.player.id) ?? 0),
  )
}

/** `together` and `apart` count ties; `unset` counts people with no tie at all. */
export type Tallies = {
  together: number
  apart: number
  unset: number
  withTie: ReadonlySet<PlayerId>
  byLevel: { together: ReadonlySet<PlayerId>; apart: ReadonlySet<PlayerId> }
}

export function talliesOf(pairs: readonly Pair[], people: readonly Person[]): Tallies {
  const withTie = new Set<PlayerId>()
  const together = new Set<PlayerId>()
  const apart = new Set<PlayerId>()
  const ties: Record<Tie['kind'], number> = { together: 0, apart: 0 }
  for (const pair of pairs) {
    const level = pair.kind === 'together' ? together : apart
    for (const id of [pair.a.player.id, pair.b.player.id]) {
      withTie.add(id)
      level.add(id)
    }
    ties[pair.kind] += 1
  }
  return {
    together: ties.together,
    apart: ties.apart,
    unset: people.filter((person) => !withTie.has(person.player.id)).length,
    withTie,
    byLevel: { together, apart },
  }
}

export function inLevel(level: Level | undefined, id: PlayerId, tallies: Tallies): boolean {
  if (level === undefined) return true
  if (level === 'sem') return !tallies.withTie.has(id)
  return (level === 'juntos' ? tallies.byLevel.together : tallies.byLevel.apart).has(id)
}

export function pairInLevel(level: Level | undefined, kind: Tie['kind']): boolean {
  if (level === undefined) return true
  if (level === 'sem') return false
  return (level === 'juntos') === (kind === 'together')
}

/**
 * Some word of the search is in their name: on the matrix, "ana bruno" lays
 * out Ana and Bruno against each other.
 */
export function matchesSome(query: string, person: Person): boolean {
  const needles = needlesOf(query)
  return needles.length === 0 || needles.some((needle) => person.search.includes(needle))
}

/** Every word of the search is in one of the people's names. */
export function matches(query: string, ...people: readonly Person[]): boolean {
  const needles = needlesOf(query)
  return needles.every((needle) => people.some((person) => person.search.includes(needle)))
}

/**
 * By the history: who brought or vouched for them, else who they shared a
 * side with most, else who they turned up with most.
 */
export function closestOf(
  bonds: Bonds,
  id: PlayerId,
  people: readonly Person[],
): Person | undefined {
  let best: { person: Person; score: number } | undefined
  for (const other of people) {
    if (other.player.id === id) continue
    const bond = bondOf(bonds, id, other.player.id)
    const score =
      (bond.invited || bond.vouched ? 1_000_000 : 0) +
      bond.teammateMatches * 1000 +
      bond.sessionsTogether
    if (score > 0 && (best === undefined || score > best.score)) best = { person: other, score }
  }
  return best?.person
}
