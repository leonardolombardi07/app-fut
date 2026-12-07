import { type PlayerId } from './ids'
import { squadOf, type Lineup } from './lineup'
import { type Match, type MatchReinforcements, type Side } from './match'
import { maxReinforcements, type TeamSheet } from './session'

/*
 * A reforco is someone lending a hand to a team that is not theirs
 * (architecture.md section 18, "Reforcos"). It is a mark on a side or a team,
 * never a team of its own:
 * - for a whole pelada day or championship, on the team (`TeamSheet.reinforcements`,
 *   written by `changeTeams` or `changeCompetitionTeams`), copied into every match it plays;
 * - for one match, on that match: a championship game ahead keeps it in its plan
 *   (`MatchReinforcements`), and a match with sides through `correctLineups`.
 * Who played is still read from the match alone (`sideStart`, `participantsOf`).
 */

type Marked = Pick<TeamSheet, 'lineup' | 'reinforcements'>

/** Who of a side or team is a reforco: marked, and still in its lineup. */
export function reinforcementsOf(sheet: Marked): PlayerId[] {
  if (sheet.reinforcements === undefined) return []
  const squad = new Set(squadOf(sheet.lineup))
  return sheet.reinforcements.filter((id) => squad.has(id))
}

export function isReinforcement(sheet: Marked, playerId: PlayerId): boolean {
  return reinforcementsOf(sheet).includes(playerId)
}

/** Whether one more reforco fits: a side carries a few, never a team of them. */
export function mayAddReinforcement(sheet: Marked): boolean {
  return reinforcementsOf(sheet).length < maxReinforcements
}

/**
 * A lineup with someone added: in the first empty place (a team short of
 * players is why a reforco is asked for), else on the bench.
 */
function joined(lineup: Lineup, playerId: PlayerId): Lineup {
  if (squadOf(lineup).includes(playerId)) return lineup
  const empty = lineup.slots.indexOf(null)
  if (empty < 0) return { ...lineup, bench: [...lineup.bench, playerId] }
  const slots = [...lineup.slots]
  slots[empty] = playerId
  return { ...lineup, slots }
}

/** A lineup without someone: their place is left empty, as it was before they came. */
function left(lineup: Lineup, playerId: PlayerId): Lineup {
  return {
    ...lineup,
    slots: lineup.slots.map((id) => (id === playerId ? null : id)),
    bench: lineup.bench.filter((id) => id !== playerId),
  }
}

/** A side or team with someone added as a reforco: in its lineup and marked. */
export function withReinforcement<Sheet extends Marked>(sheet: Sheet, playerId: PlayerId): Sheet {
  const marked = reinforcementsOf(sheet)
  return {
    ...sheet,
    lineup: joined(sheet.lineup, playerId),
    reinforcements: marked.includes(playerId) ? marked : [...marked, playerId],
  }
}

/** A side or team without one of its reforcos: they leave its lineup and the mark goes. */
export function withoutReinforcement<Sheet extends Marked>(
  sheet: Sheet,
  playerId: PlayerId,
): Sheet {
  const marked = reinforcementsOf(sheet).filter((id) => id !== playerId)
  const next: Sheet = { ...sheet, lineup: left(sheet.lineup, playerId) }
  if (marked.length > 0) next.reinforcements = marked
  else delete next.reinforcements
  return next
}

/** The reforcos asked for one side of a championship game ahead. */
export function askedReinforcements(match: Match, side: Side): readonly PlayerId[] {
  return match.context.kind === 'competition' ? (match.context.reinforcements?.[side] ?? []) : []
}

/** No reforco asked for either side. */
export const noReinforcements: MatchReinforcements = { home: [], away: [] }

/**
 * A championship team as a game will start it: its roster, with the reforcos
 * asked for this game alone added and marked. What the game copies at
 * kick-off, and what its page shows until then.
 */
export function sideAtKickOff(team: TeamSheet, asked: readonly PlayerId[]): TeamSheet {
  return asked.reduce<TeamSheet>(
    (sheet, playerId) => (mayAddReinforcement(sheet) ? withReinforcement(sheet, playerId) : sheet),
    team,
  )
}
