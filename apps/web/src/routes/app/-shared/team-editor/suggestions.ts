import { colourDistance } from '@repo/design-tokens'
import {
  shirtFirst,
  teamPalette,
  type TeamColours,
  bondOf,
  closenessOf,
  positionFit,
  positionsOf,
  squadOf,
  withoutAcquaintance,
  type BoardTeam,
  type Bonds,
  type PlayerId,
  type Position,
  type TeamId,
} from '@repo/domain'
import { spreadOf } from '../team-board/board-state'
import { type Squad } from '../use-squad'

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
      swap: ColourSwap | undefined
    }
  | {
      kind: 'size'
      /** One player apart is a heads-up (an odd count of people); two or more need a look. */
      severity: 'warning' | 'info'
      most: BoardTeam
      least: BoardTeam
      more: number
      fewer: number
    }
  | { kind: 'keeper'; severity: 'info'; teams: readonly BoardTeam[] }
  | { kind: 'unknown'; severity: 'info'; count: number }
  /**
   * People of one team out of their main position: `never` where they do not
   * play at all (a warning), `off` in a position they play but not their main
   * one, or of its line (a heads-up). One line per team and level, so a
   * shuffled board does not drown in them.
   */
  | {
      kind: 'position'
      severity: 'warning' | 'info'
      fit: 'never' | 'off'
      team: BoardTeam
      people: readonly OffPosition[]
    }
  /** In more than one team at once: allowed in a pelada, and worth a look. */
  | {
      kind: 'twice'
      severity: 'warning' | 'info'
      playerId: PlayerId
      teams: readonly BoardTeam[]
    }

/** Someone standing where they do not usually play. */
type OffPosition = {
  playerId: PlayerId
  position: Position
  /** Absent: they named only other positions. */
  main: Position | undefined
}

export type SuggestionGroup = 'balance' | 'affinity' | 'positions' | 'colours' | 'teams'

export const groupOf: Record<Suggestion['kind'], SuggestionGroup> = {
  balance: 'balance',
  apart: 'affinity',
  alone: 'affinity',
  friends: 'affinity',
  colours: 'colours',
  size: 'teams',
  keeper: 'teams',
  unknown: 'teams',
  position: 'positions',
  twice: 'teams',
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
 * second, they are close enough to say so. Calibrated on the palette.
 */
const clash = 25
const similar = 40

/** For the team listed second. */
type ColourSwap =
  | { kind: 'shirt'; colours: TeamColours; index: number }
  | { kind: 'palette'; entry: (typeof teamPalette)[number] }

/** Absent: no colours of its own. */
function primaryOf(team: Pick<BoardTeam, 'colours'>): string | undefined {
  return team.colours?.[0]
}

function bestFreeColour(
  teams: readonly BoardTeam[],
  except: BoardTeam,
): (typeof teamPalette)[number] | undefined {
  const others = teams.flatMap((team) => {
    const primary = team.id === except.id ? undefined : primaryOf(team)
    return primary === undefined ? [] : [primary]
  })
  let best: { entry: (typeof teamPalette)[number]; distance: number } | undefined
  for (const entry of teamPalette) {
    if (entry.colour === primaryOf(except)) continue
    const distance = Math.min(...others.map((colour) => colourDistance(colour, entry.colour)))
    if (distance >= similar && (best === undefined || distance > best.distance)) {
      best = { entry, distance }
    }
  }
  return best?.entry
}

/** `b`'s own alternative that stands apart from `a`, else the palette colour that stands apart most. */
function swapFor(teams: readonly BoardTeam[], a: BoardTeam, b: BoardTeam): ColourSwap | undefined {
  const theirs = primaryOf(a)
  const own = b.colours
  if (own !== undefined && theirs !== undefined) {
    const index = own.findIndex((colour, at) => at > 0 && colourDistance(colour, theirs) >= similar)
    if (index > 0) return { kind: 'shirt', colours: shirtFirst(own, index), index }
  }
  const entry = bestFreeColour(teams, b)
  return entry === undefined ? undefined : { kind: 'palette', entry }
}

export function suggestionsFor(input: {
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
      const [first, second] = [primaryOf(a), primaryOf(b)]
      if (first === undefined || second === undefined) continue
      const distance = colourDistance(first, second)
      if (distance < similar) {
        list.push({
          kind: 'colours',
          severity: distance < clash ? 'warning' : 'info',
          a,
          b,
          swap: swapFor(teams, a, b),
        })
      }
    }
  })

  if (playing.length > 1) {
    const bySize = [...playing].sort((x, y) => squadOf(y.lineup).length - squadOf(x.lineup).length)
    const most = bySize[0]
    const least = bySize.at(-1)
    if (most && least) {
      const more = squadOf(most.lineup).length
      const fewer = squadOf(least.lineup).length
      if (more > fewer) {
        const severity = more - fewer >= 2 ? 'warning' : 'info'
        list.push({ kind: 'size', severity, most, least, more, fewer })
      }
    }
  }
  const keeperless = playing.filter(
    (team) =>
      squad.goalKept !== true &&
      !squadOf(team.lineup).some((id) => squad.byId.get(id)?.position === 'goalkeeper'),
  )
  if (keeperless.length > 0) list.push({ kind: 'keeper', severity: 'info', teams: keeperless })

  for (const team of playing) {
    const never: OffPosition[] = []
    const off: OffPosition[] = []
    const positions = positionsOf(team.lineup)
    /* The bench stands nowhere yet: only the places on the pitch are judged. */
    team.lineup.slots.forEach((playerId, index) => {
      const person = playerId === null ? undefined : squad.byId.get(playerId)
      const position = positions[index]
      if (!person || position === undefined) return
      const fit = positionFit(person.player, position)
      if (fit === null || fit === 'main') return
      const entry = { playerId: person.id, position, main: person.position }
      if (fit === 'never') never.push(entry)
      else off.push(entry)
    })
    if (never.length > 0) {
      list.push({ kind: 'position', severity: 'warning', fit: 'never', team, people: never })
    }
    if (off.length > 0) {
      list.push({ kind: 'position', severity: 'info', fit: 'off', team, people: off })
    }
  }

  const teamsOfPlayer = new Map<PlayerId, BoardTeam[]>()
  for (const team of teams) {
    for (const id of squadOf(team.lineup)) {
      teamsOfPlayer.set(id, [...(teamsOfPlayer.get(id) ?? []), team])
    }
  }
  for (const [playerId, joined] of teamsOfPlayer) {
    if (joined.length < 2) continue
    /* The goalkeeper both teams share is the usual case: a heads-up, not a fault. */
    const keeper = joined.every((team) => team.lineup.slots[0] === playerId)
    list.push({ kind: 'twice', severity: keeper ? 'info' : 'warning', playerId, teams: joined })
  }

  const unknown = playing
    .flatMap((team) => squadOf(team.lineup))
    .filter((id) => (squad.byId.get(id)?.score ?? null) === null).length
  if (unknown > 0) list.push({ kind: 'unknown', severity: 'info', count: unknown })

  return list.sort((x, y) => rank[x.severity] - rank[y.severity])
}

/** What the button counts. */
export function needsLook(suggestion: Suggestion): boolean {
  return suggestion.severity === 'danger' || suggestion.severity === 'warning'
}

/** The teams a suggestion is about; none when it is about the whole board. */
function teamsOf(suggestion: Suggestion): readonly TeamId[] {
  switch (suggestion.kind) {
    case 'apart':
    case 'alone':
    case 'position':
      return [suggestion.team.id]
    case 'twice':
      return suggestion.teams.map((team) => team.id)
    case 'colours':
      return [suggestion.a.id, suggestion.b.id]
    case 'size':
      return [suggestion.most.id, suggestion.least.id]
    case 'keeper':
      return suggestion.teams.map((team) => team.id)
    case 'balance':
    case 'friends':
    case 'unknown':
      return []
  }
}

/** Each team's own suggestions, in the list's order: what its column's bulb opens. */
export function suggestionsByTeam(list: readonly Suggestion[]): ReadonlyMap<TeamId, Suggestion[]> {
  const byTeam = new Map<TeamId, Suggestion[]>()
  for (const suggestion of list) {
    if (suggestion.severity === 'ok') continue
    for (const teamId of teamsOf(suggestion)) {
      byTeam.set(teamId, [...(byTeam.get(teamId) ?? []), suggestion])
    }
  }
  return byTeam
}
