import {
  insertCard,
  movePlayer,
  sharePlayer,
  type BoardPick,
  type BoardTarget,
  type BoardTeam,
  type Kit,
  type Lineup,
  type TeamId,
  sameColours,
  type TeamColours,
  type TeamSheet,
} from '@repo/domain'
import { type IntlShape } from 'react-intl'
import { type ChangeLabel } from '@/lib/data'
import { nameOf, type Squad } from '../use-squad'

/*
 * Every edit of teams as the next teams and what to call it in the history.
 * The board, its menus and the team page all come through here.
 */

export type Edit<Team extends TeamSheet = BoardTeam> = { teams: Team[]; label: ChangeLabel }

function isKeeper(squad: Squad, pick: BoardPick): boolean {
  return squad.byId.get(pick.playerId)?.position === 'goalkeeper'
}

function teamName(teams: readonly TeamSheet[], teamId: TeamId): string {
  return teams.find((team) => team.id === teamId)?.name ?? ''
}

function moveLabel(
  teams: readonly TeamSheet[],
  squad: Squad,
  pick: BoardPick,
  target: BoardTarget,
): ChangeLabel {
  const name = nameOf(squad, pick.playerId)
  if (target.kind === 'waiting') return { id: 'change.team.waiting', values: { name } }
  if (target.kind === 'player') {
    return {
      id: 'change.team.trade',
      values: { a: name, b: nameOf(squad, target.pick.playerId) },
    }
  }
  return target.teamId === pick.teamId
    ? { id: 'change.team.position', values: { name } }
    : { id: 'change.team.move', values: { name, team: teamName(teams, target.teamId) } }
}

/** A player moved to a target. `undefined` when that changes nothing. */
export function moved<Team extends TeamSheet>(
  teams: Team[],
  squad: Squad,
  pick: BoardPick,
  target: BoardTarget,
): Edit<Team> | undefined {
  const next = movePlayer(teams, pick, target, { keeper: isKeeper(squad, pick) })
  return next === teams ? undefined : { teams: next, label: moveLabel(teams, squad, pick, target) }
}

/** A card dropped among a team's cards. */
export function inserted(
  teams: BoardTeam[],
  squad: Squad,
  pick: BoardPick,
  teamId: TeamId,
  index: number,
): Edit | undefined {
  const next = insertCard(teams, pick, teamId, index, { keeper: isKeeper(squad, pick) })
  if (next === teams) return undefined
  const label: ChangeLabel =
    pick.teamId === teamId
      ? { id: 'change.team.reorder' }
      : moveLabel(teams, squad, pick, { kind: 'team', teamId })
  return { teams: next, label }
}

/** Also in another team, staying in their own: the floating goalkeeper. */
export function shared(
  teams: BoardTeam[],
  squad: Squad,
  pick: BoardPick,
  teamId: TeamId,
): Edit | undefined {
  const next = sharePlayer(teams, pick.playerId, teamId, { keeper: isKeeper(squad, pick) })
  if (next === teams) return undefined
  const values = { name: nameOf(squad, pick.playerId), team: teamName(teams, teamId) }
  return { teams: next, label: { id: 'change.team.share', values } }
}

export function renamed(teams: BoardTeam[], team: BoardTeam, text: string): Edit | undefined {
  const name = text.trim()
  if (name === '' || name === team.name) return undefined
  return {
    teams: teams.map((row) => (row.id === team.id ? { ...row, name } : row)),
    label: { id: 'change.team.edit', values: { team: name } },
  }
}

/**
 * Two teams never share a bib: the other takes the one just freed. A team
 * named after its bib follows it.
 */
export function recoloured(
  intl: IntlShape,
  teams: BoardTeam[],
  team: BoardTeam,
  kit: Kit,
): Edit | undefined {
  if (kit === team.kit) return undefined
  /* A bib is a colour: putting one on takes off colours picked by hand. */
  function dressed(row: BoardTeam, next: Kit): BoardTeam {
    const follows = row.name === intl.formatMessage({ id: `kit.${row.kit}` })
    const dressedRow: BoardTeam = {
      ...row,
      kit: next,
      name: follows ? intl.formatMessage({ id: `kit.${next}` }) : row.name,
    }
    delete dressedRow.colours
    return dressedRow
  }
  return {
    teams: teams.map((row) =>
      row.id === team.id ? dressed(row, kit) : row.kit === kit ? dressed(row, team.kit) : row,
    ),
    label: { id: 'change.team.edit', values: { team: team.name } },
  }
}

/** Colours picked for a team, primary first, or `undefined` for its bib's own. */
export function painted<Team extends TeamSheet>(
  teams: Team[],
  team: Team,
  colours: TeamColours | undefined,
): Edit<Team> | undefined {
  if (sameColours(colours, team.colours)) return undefined
  function paint(row: Team): Team {
    const next: Team = { ...row }
    if (colours === undefined) delete next.colours
    else next.colours = colours
    return next
  }
  return {
    teams: teams.map((row) => (row.id === team.id ? paint(row) : row)),
    label: { id: 'change.team.colour', values: { team: team.name } },
  }
}

/** A team's size or formation. */
export function reshaped<Team extends TeamSheet>(
  teams: Team[],
  team: Team,
  lineup: Lineup,
): Edit<Team> {
  return {
    teams: teams.map((row) => (row.id === team.id ? { ...row, lineup } : row)),
    label: { id: 'change.team.formation', values: { team: team.name } },
  }
}
