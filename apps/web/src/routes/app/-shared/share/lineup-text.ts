import {
  formationText,
  lineOf,
  positionsOf,
  type Line,
  type PlayerId,
  type TeamSheet,
} from '@repo/domain'
import { type IntlShape } from 'react-intl'
import { plain } from './send'

/** A day's, a championship's or a match's side. */
export type SharedTeam = Pick<TeamSheet, 'id' | 'name' | 'colours' | 'lineup'>

/** From the goal out. */
export type LineupLines = { line: Line; players: PlayerId[] }[]

const lineOrder: readonly Line[] = ['goalkeeper', 'defender', 'midfielder', 'forward']

/** Read from where each place stands, so a team placed freely is listed as it plays. */
export function linesOf(team: SharedTeam): LineupLines {
  const positions = positionsOf(team.lineup)
  const byLine = new Map<Line, PlayerId[]>()
  team.lineup.slots.forEach((playerId, slot) => {
    const position = positions[slot]
    if (playerId === null || position === undefined) return
    const line = lineOf(position)
    byLine.set(line, [...(byLine.get(line) ?? []), playerId])
  })
  return lineOrder.flatMap((line) => {
    const players = byLine.get(line)
    return players === undefined ? [] : [{ line, players }]
  })
}

export function lineupText(
  intl: IntlShape,
  team: SharedTeam,
  /** `useTeamName()`. */
  called: string,
  nameOf: (playerId: PlayerId) => string,
): string[] {
  const teamName = plain(called)
  const lines = linesOf(team)
  function names(ids: readonly PlayerId[]): string {
    return intl.formatList(ids.map((id) => plain(nameOf(id))))
  }
  if (lines.length === 0 && team.lineup.bench.length === 0) {
    return [intl.formatMessage({ id: 'share.text.lineup.empty' }, { team: teamName })]
  }
  const text = [
    intl.formatMessage(
      { id: 'share.text.lineup.head' },
      { team: teamName, formation: formationText(team.lineup.formation) },
    ),
  ]
  for (const { line, players } of lines) {
    text.push(intl.formatMessage({ id: `share.text.line.${line}` }, { names: names(players) }))
  }
  if (team.lineup.bench.length > 0) {
    text.push(intl.formatMessage({ id: 'share.text.bench' }, { names: names(team.lineup.bench) }))
  }
  return text
}
