import type { TeamId } from './ids'

/*
 * A team may have no name (architecture.md section 18, "Team names"). Nothing
 * stores a stand-in such as "Time 2": a screen asks `teamLabel` or `sideLabel`
 * and words the answer at the edge, so the fallback follows the language and
 * a name typed later simply takes its place.
 */

/**
 * What a team is called: the name it was given, or its place among its
 * competition's or session's teams, from 1. `none` is a match side from
 * before places were kept that also has no name: shown as a plain "Time".
 */
export type TeamLabel =
  { kind: 'name'; name: string } | { kind: 'ordinal'; ordinal: number } | { kind: 'none' }

/** A team's place in a list, from 1; a team not in it yet comes after them all. */
function placeIn(teams: readonly { id: TeamId }[], teamId: TeamId): number {
  const index = teams.findIndex((team) => team.id === teamId)
  return (index === -1 ? teams.length : index) + 1
}

/**
 * A championship team's place: its registration order (`Competition.teams`,
 * never re-ordered), so moving columns on the board never renumbers a team.
 */
export function competitionTeamOrdinal(
  competition: { teams: readonly { id: TeamId }[] },
  teamId: TeamId,
): number {
  return placeIn(competition.teams, teamId)
}

/** A session team's place: its column on the board, the order the day shows it in. */
export function sessionTeamOrdinal(
  teams: readonly { id: TeamId; order: number }[],
  teamId: TeamId,
): number {
  return placeIn(
    [...teams].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
    teamId,
  )
}

function labelOf(name: string | undefined, ordinal: () => number): TeamLabel {
  return name === undefined ? { kind: 'ordinal', ordinal: ordinal() } : { kind: 'name', name }
}

/** What a championship team is called now. */
export function competitionTeamLabel(
  competition: { teams: readonly { id: TeamId }[] },
  team: { id: TeamId; name?: string | undefined },
): TeamLabel {
  return labelOf(team.name, () => competitionTeamOrdinal(competition, team.id))
}

/** What a session team is called now, among the session's teams. */
export function sessionTeamLabel(
  teams: readonly { id: TeamId; order: number }[],
  team: { id: TeamId; name?: string | undefined },
): TeamLabel {
  return labelOf(team.name, () => sessionTeamOrdinal(teams, team.id))
}

/** What a match side was called when it played: its name, or the place it had then. */
export function sideLabel(side: {
  name?: string | undefined
  ordinal?: number | undefined
}): TeamLabel {
  if (side.name !== undefined) return { kind: 'name', name: side.name }
  return side.ordinal === undefined ? { kind: 'none' } : { kind: 'ordinal', ordinal: side.ordinal }
}

/** A name typed into a field: blank means none, so the team falls back to its place. */
export function givenName(text: string): string | undefined {
  const name = text.trim()
  return name === '' ? undefined : name
}
