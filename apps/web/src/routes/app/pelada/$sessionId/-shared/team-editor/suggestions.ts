import { colourDistance, kitColour } from '@repo/design-tokens'
import {
  Kit,
  bondOf,
  closenessOf,
  squadOf,
  withoutAcquaintance,
  type BoardTeam,
  type Bonds,
  type PlayerId,
} from '@repo/domain'
import { spreadOf } from '../../../../-shared/team-board/board-state'
import { type Squad } from '../../../../-shared/use-squad'

/*
 * What could be better about the teams, worst first. Pure and derived on
 * every render from the teams as they are, so it follows each change live.
 */

export type Severity = 'danger' | 'warning' | 'info' | 'ok'

export type Suggestion =
  | { kind: 'balance'; severity: Severity; spread: number }
  | { kind: 'apart'; severity: 'danger'; team: BoardTeam; a: PlayerId; b: PlayerId }
  | { kind: 'alone'; severity: 'warning'; team: BoardTeam; ids: readonly PlayerId[] }
  | {
      kind: 'friends'
      severity: 'info'
      pairs: readonly (readonly [PlayerId, PlayerId])[]
    }
  | {
      kind: 'colours'
      severity: 'warning' | 'info'
      a: BoardTeam
      b: BoardTeam
      /** A free bib that stands apart from every team, for `b`. */
      swap: Kit | undefined
    }
  | { kind: 'size'; severity: 'warning'; most: BoardTeam; least: BoardTeam }
  | { kind: 'keeper'; severity: 'info'; teams: readonly BoardTeam[] }
  | { kind: 'unknown'; severity: 'info'; count: number }

export type SuggestionGroup = 'balance' | 'affinity' | 'colours' | 'teams'

export const groupOf: Record<Suggestion['kind'], SuggestionGroup> = {
  balance: 'balance',
  apart: 'affinity',
  alone: 'affinity',
  friends: 'affinity',
  colours: 'colours',
  size: 'teams',
  keeper: 'teams',
  unknown: 'teams',
}

const rank: Record<Severity, number> = { danger: 0, warning: 1, info: 2, ok: 3 }

/** Points of average between the strongest and the weakest team. */
function balanceSeverity(spread: number): Severity {
  if (spread <= 1.5) return 'ok'
  if (spread <= 3.5) return 'warning'
  return 'danger'
}

/**
 * Under this, two shirts are hard to tell apart across a pitch; under the
 * second, they are close enough to say so. Calibrated on the bibs: blue and
 * purple are 24 apart, orange and red 34, everything else over 45.
 */
const clash = 25
const similar = 40

/** The colour a team is seen in: its own primary, else its bib's. */
export function primaryOf(team: Pick<BoardTeam, 'kit' | 'colours'>): string {
  return team.colours?.[0] ?? kitColour(team.kit)
}

function bestFreeKit(teams: readonly BoardTeam[], except: BoardTeam): Kit | undefined {
  const others = teams.filter((team) => team.id !== except.id).map(primaryOf)
  let best: { kit: Kit; distance: number } | undefined
  for (const kit of Kit.options) {
    if (teams.some((team) => team.kit === kit && team.id !== except.id)) continue
    if (kit === except.kit) continue
    const distance = Math.min(...others.map((colour) => colourDistance(colour, kitColour(kit))))
    if (distance >= similar && (best === undefined || distance > best.distance)) {
      best = { kit, distance }
    }
  }
  return best?.kit
}

export function suggestionsFor(input: {
  /** In board order. */
  teams: readonly BoardTeam[]
  squad: Squad
  bonds: Bonds
  /** Ties and who knows whom are for organizers only. */
  ties: boolean
}): Suggestion[] {
  const { teams, squad, bonds } = input
  const list: Suggestion[] = []
  const playing = teams.filter((team) => squadOf(team.lineup).length > 0)

  const spread = spreadOf(teams, squad)
  if (spread !== null) list.push({ kind: 'balance', severity: balanceSeverity(spread), spread })

  if (input.ties) {
    for (const team of playing) {
      const members = squadOf(team.lineup)
      members.forEach((a, index) => {
        for (const b of members.slice(index + 1)) {
          if (bondOf(bonds, a, b).tie === 'apart') {
            list.push({ kind: 'apart', severity: 'danger', team, a, b })
          }
        }
      })
      const alone = withoutAcquaintance(bonds, members)
      if (alone.length > 0) list.push({ kind: 'alone', severity: 'warning', team, ids: alone })
    }
    /* Close friends on different sides: worth knowing, not a fault. */
    const teamOf = new Map<PlayerId, BoardTeam>()
    for (const team of playing) for (const id of squadOf(team.lineup)) teamOf.set(id, team)
    const ids = [...teamOf.keys()]
    const pairs: [PlayerId, PlayerId][] = []
    ids.forEach((a, index) => {
      for (const b of ids.slice(index + 1)) {
        if (teamOf.get(a) === teamOf.get(b)) continue
        const bond = bondOf(bonds, a, b)
        if (bond.tie !== 'apart' && closenessOf(bond) >= 0.5) pairs.push([a, b])
      }
    })
    if (pairs.length > 0) list.push({ kind: 'friends', severity: 'info', pairs })
  }

  teams.forEach((a, index) => {
    for (const b of teams.slice(index + 1)) {
      const distance = colourDistance(primaryOf(a), primaryOf(b))
      if (distance < similar) {
        list.push({
          kind: 'colours',
          severity: distance < clash ? 'warning' : 'info',
          a,
          b,
          swap: bestFreeKit(teams, b),
        })
      }
    }
  })

  if (playing.length > 1) {
    const bySize = [...playing].sort((x, y) => squadOf(y.lineup).length - squadOf(x.lineup).length)
    const most = bySize[0]
    const least = bySize.at(-1)
    if (most && least && squadOf(most.lineup).length - squadOf(least.lineup).length >= 2) {
      list.push({ kind: 'size', severity: 'warning', most, least })
    }
  }
  const keeperless = playing.filter(
    (team) => !squadOf(team.lineup).some((id) => squad.byId.get(id)?.position === 'goalkeeper'),
  )
  if (keeperless.length > 0) list.push({ kind: 'keeper', severity: 'info', teams: keeperless })
  const unknown = playing
    .flatMap((team) => squadOf(team.lineup))
    .filter((id) => (squad.byId.get(id)?.score ?? null) === null).length
  if (unknown > 0) list.push({ kind: 'unknown', severity: 'info', count: unknown })

  return list.sort((x, y) => rank[x.severity] - rank[y.severity])
}

/** Worth a look: what the button counts. */
export function needsLook(suggestion: Suggestion): boolean {
  return suggestion.severity === 'danger' || suggestion.severity === 'warning'
}
