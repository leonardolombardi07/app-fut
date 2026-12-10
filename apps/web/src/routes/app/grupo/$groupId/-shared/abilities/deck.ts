import {
  Playstyle,
  displayName,
  isCustomPlaystyle,
  isMinorOn,
  type CustomPlaystyle,
  type Instant,
  type Membership,
  type Player,
  type PlayerId,
} from '@repo/domain'

/* Derived from the memberships on every read; nothing about the deck is stored. */

/** What a card shows on its face: one of the catalog, or one the group wrote. */
export type Ability =
  { kind: 'catalog'; playstyle: Playstyle } | { kind: 'custom'; custom: CustomPlaystyle }

/** A card nobody holds is `open`. */
export type Rarity = 'unique' | 'rare' | 'common' | 'open'

export type AbilityCard = {
  /** Stable across reads, and what the device remembers as discovered. */
  key: string
  ability: Ability
  /** Who has it, in name order. Empty for an `open` card. */
  holders: readonly Player[]
  rarity: Rarity
}

export type Deck = {
  /** Every card: held ones first, rarest first, then the catalog's open ones. */
  cards: readonly AbilityCard[]
  /** The cards someone holds: the ones there are to discover. */
  held: readonly AbilityCard[]
  /** Who holds what, for the players with any ability, in name order. */
  byPlayer: readonly { player: Player; cards: readonly AbilityCard[] }[]
}

/**
 * Two players' custom abilities are the same card when the group gave them
 * the same name: their ids only tell one player's apart.
 */
function customKey(custom: CustomPlaystyle): string {
  return `custom:${custom.label.trim().toLocaleLowerCase('pt-BR')}`
}

function rarityOf(holders: number): Rarity {
  if (holders === 0) return 'open'
  if (holders === 1) return 'unique'
  if (holders <= 3) return 'rare'
  return 'common'
}

const rarityRank: Record<Rarity, number> = { unique: 0, rare: 1, common: 2, open: 3 }

function byName(a: Player, b: Player): number {
  return displayName(a).localeCompare(displayName(b), 'pt-BR')
}

export function deckOf(
  memberships: readonly Membership[],
  players: ReadonlyMap<PlayerId, Player>,
  /** Today: who is a minor on it (isMinorOn). */
  at: Instant,
): Deck {
  const found = new Map<string, { ability: Ability; holders: Player[] }>()
  for (const style of Playstyle.options) {
    found.set(style, { ability: { kind: 'catalog', playstyle: style }, holders: [] })
  }
  const ownedBy = new Map<PlayerId, string[]>()
  for (const membership of memberships) {
    const player = players.get(membership.playerId)
    /* A minor is kept off the celebration surfaces: the deck and the game are one. */
    if (player === undefined || isMinorOn(player, at)) continue
    for (const style of membership.playstyles ?? []) {
      const key = isCustomPlaystyle(style) ? customKey(style) : style
      const entry = found.get(key) ?? {
        ability: isCustomPlaystyle(style)
          ? { kind: 'custom', custom: style }
          : { kind: 'catalog', playstyle: style },
        holders: [],
      }
      if (!entry.holders.includes(player)) entry.holders.push(player)
      found.set(key, entry)
      ownedBy.set(player.id, [...(ownedBy.get(player.id) ?? []), key])
    }
  }

  const cards: AbilityCard[] = [...found].map(([key, { ability, holders }]) => ({
    key,
    ability,
    holders: holders.sort(byName),
    rarity: rarityOf(holders.length),
  }))
  cards.sort((a, b) => rarityRank[a.rarity] - rarityRank[b.rarity])
  const byKey = new Map(cards.map((card) => [card.key, card]))

  const byPlayer = [...ownedBy]
    .flatMap(([playerId, keys]) => {
      const player = players.get(playerId)
      return player === undefined
        ? []
        : [{ player, cards: keys.flatMap((key) => byKey.get(key) ?? []) }]
    })
    .sort((a, b) => byName(a.player, b.player))

  return { cards, held: cards.filter((card) => card.rarity !== 'open'), byPlayer }
}

/** Up to `count` cards picked at random, those not yet discovered first. Call it from a press. */
export function drawFrom(
  held: readonly AbilityCard[],
  discovered: ReadonlySet<string>,
  count: number,
): AbilityCard[] {
  const fresh = shuffled(held.filter((card) => !discovered.has(card.key)))
  const seen = shuffled(held.filter((card) => discovered.has(card.key)))
  return [...fresh, ...seen].slice(0, count)
}

export function shuffled<Item>(items: readonly Item[]): Item[] {
  const out = [...items]
  for (let index = out.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    const here = out[index]
    const there = out[other]
    if (here === undefined || there === undefined) continue
    out[index] = there
    out[other] = here
  }
  return out
}
