import {
  bondOf,
  closenessOf,
  fieldGroups,
  groupValue,
  knowEachOther,
  neutralScore,
  squadOf,
  type AttributeGroup,
  type Bonds,
  type Lineup,
  type PlayerId,
  type TeamSheet,
} from '@repo/domain'
import { useMemo } from 'react'
import { type Squad } from '../use-squad'

/* What the board and the lineup editor both derive from teams. */

export type TeamLevel = { average: number | null; unknown: number }

/** A team's average. Someone unknown counts as neutral, and is counted as unknown. */
export function levelOf(lineup: Lineup, squad: Squad): TeamLevel {
  return levelOfPeople(squadOf(lineup), squad)
}

/** The same average for some of a team, such as its starters without the bench. */
export function levelOfPeople(ids: readonly PlayerId[], squad: Squad): TeamLevel {
  let total = 0
  let unknown = 0
  for (const id of ids) {
    const person = squad.byId.get(id)
    total += person?.rating ?? neutralScore
    if ((person?.score ?? null) === null) unknown += 1
  }
  return { average: ids.length === 0 ? null : total / ids.length, unknown }
}

export type GroupStrength = { group: AttributeGroup; value: number | null }

/**
 * Strength per group of attributes: the average over the outfield players
 * whose group is known. A goalkeeper's outfield numbers say little of the
 * team, and an unknown group counts nowhere rather than as zero.
 */
export function strengthOf(ids: readonly PlayerId[], squad: Squad): GroupStrength[] {
  return fieldGroups.map((group) => {
    const scores = ids.flatMap((id) => {
      const person = squad.byId.get(id)
      if (!person || person.position === 'goalkeeper') return []
      return groupValue(person.attributes, group) ?? []
    })
    return {
      group,
      value:
        scores.length === 0
          ? null
          : Math.round(scores.reduce<number>((sum, score) => sum + score, 0) / scores.length),
    }
  })
}

/** Strongest minus weakest average, over the teams that have people. */
export function spreadOf(teams: readonly TeamSheet[], squad: Squad): number | null {
  const averages = teams.flatMap((team) => levelOf(team.lineup, squad).average ?? [])
  return averages.length < 2 ? null : Math.max(...averages) - Math.min(...averages)
}

/** Who is in more than one team. */
export function useSharedPlayers(teams: readonly TeamSheet[]): ReadonlySet<PlayerId> {
  return useMemo(() => {
    const seen = new Set<PlayerId>()
    const twice = new Set<PlayerId>()
    for (const team of teams) {
      for (const id of squadOf(team.lineup)) {
        if (seen.has(id)) twice.add(id)
        seen.add(id)
      }
    }
    return twice
  }, [teams])
}

/** How someone relates to the player who is in hand. */
export type Relation = 'apart' | 'friend' | 'known' | 'none'

export function relationOf(bonds: Bonds, a: PlayerId, b: PlayerId): Relation {
  const bond = bondOf(bonds, a, b)
  if (bond.tie === 'apart') return 'apart'
  if (closenessOf(bond) >= 0.5) return 'friend'
  return knowEachOther(bond) ? 'known' : 'none'
}

function unrelated(): Relation {
  return 'none'
}

/**
 * Everyone's relation to whoever is in hand. Regulars all know each other, and
 * a mark on everyone says nothing: who they know is marked only for someone
 * who knows less than half the people.
 */
export function useRelationTo(
  focusId: PlayerId | undefined,
  bonds: Bonds,
  poolIds: readonly PlayerId[],
): (playerId: PlayerId) => Relation {
  return useMemo<(playerId: PlayerId) => Relation>(() => {
    if (focusId === undefined) return unrelated
    const known = poolIds.filter(
      (id) => id !== focusId && relationOf(bonds, focusId, id) !== 'none',
    ).length
    const marksKnown = known < poolIds.length / 2
    return (playerId) => {
      if (playerId === focusId) return 'none'
      const relation = relationOf(bonds, focusId, playerId)
      return relation === 'known' && !marksKnown ? 'none' : relation
    }
  }, [focusId, bonds, poolIds])
}
