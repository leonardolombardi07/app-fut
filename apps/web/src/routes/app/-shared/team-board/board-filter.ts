import { Line, Position, lineOf, type PlayerId, type TeamId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { type Squad, type SquadPlayer } from '../use-squad'

/*
 * What the board shows, as Trello filters a board: one person's view, never
 * saved and never part of an edit. Edits always carry every team and every
 * card, so a hidden one cannot be lost.
 */

/** Score ranges. An unknown score is a range of its own, never a low one. */
export const scoreBands = ['top', 'high', 'mid', 'low', 'unknown'] as const
export type ScoreBand = (typeof scoreBands)[number]

export const scoreBandLabels: Record<ScoreBand, MessageKey> = {
  top: 'board.filter.score.top',
  high: 'board.filter.score.high',
  mid: 'board.filter.score.mid',
  low: 'board.filter.score.low',
  unknown: 'board.filter.score.unknown',
}

export const lines = Line.options
export const positions = Position.options

export type BoardFilter = {
  /** Part of a name, any case and accents. */
  query: string
  /** Empty is every line. */
  lines: readonly Line[]
  /** Empty is every score. */
  scores: readonly ScoreBand[]
  /** Columns out of sight. */
  hiddenTeams: readonly TeamId[]
}

export const noFilter: BoardFilter = { query: '', lines: [], scores: [], hiddenTeams: [] }

export function bandOf(person: SquadPlayer): ScoreBand {
  const { score } = person
  if (score === null) return 'unknown'
  if (score >= 90) return 'top'
  if (score >= 80) return 'high'
  if (score >= 70) return 'mid'
  return 'low'
}

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/** How many choices narrow the board, for the badge on its button. */
export function activeCount(filter: BoardFilter): number {
  return (
    Number(filter.query.trim() !== '') +
    filter.lines.length +
    filter.scores.length +
    filter.hiddenTeams.length
  )
}

/** Whether someone shows. `undefined` when nobody is filtered out, so nothing is dimmed. */
export function playerMatcher(
  filter: BoardFilter,
  squad: Squad,
): ((playerId: PlayerId) => boolean) | undefined {
  const query = plain(filter.query)
  if (query === '' && filter.lines.length === 0 && filter.scores.length === 0) return undefined
  const lineSet = new Set(filter.lines)
  const scoreSet = new Set(filter.scores)
  return function matches(playerId) {
    const person = squad.byId.get(playerId)
    if (!person) return false
    if (query !== '' && !plain(person.name).includes(query)) return false
    if (lineSet.size > 0 && !inLines(lineSet, person.position)) return false
    if (scoreSet.size > 0 && !scoreSet.has(bandOf(person))) return false
    return true
  }
}

/** Someone with no position is in no line: a line filter leaves them out. */
function inLines(lines: ReadonlySet<Line>, position: Position | undefined): boolean {
  const line = lineOf(position)
  return line !== undefined && lines.has(line)
}

/**
 * One column's own filter, on top of the board's: by line, position and
 * score. Also one person's view, never saved; empty lists keep everyone.
 */
export type ColumnFilter = {
  lines: readonly Line[]
  positions: readonly Position[]
  scores: readonly ScoreBand[]
}

export const noColumnFilter: ColumnFilter = { lines: [], positions: [], scores: [] }

/** How many choices narrow a column. */
export function columnCount(filter: ColumnFilter): number {
  return filter.lines.length + filter.positions.length + filter.scores.length
}

/** Whether someone shows in a column. `undefined` when the column keeps everyone. */
export function columnMatcher(
  filter: ColumnFilter,
  squad: Squad,
): ((playerId: PlayerId) => boolean) | undefined {
  if (columnCount(filter) === 0) return undefined
  const lineSet = new Set(filter.lines)
  const positionSet = new Set(filter.positions)
  const scoreSet = new Set(filter.scores)
  return function matches(playerId) {
    const person = squad.byId.get(playerId)
    if (!person) return false
    if (lineSet.size > 0 && !inLines(lineSet, person.position)) return false
    if (
      positionSet.size > 0 &&
      (person.position === undefined || !positionSet.has(person.position))
    )
      return false
    if (scoreSet.size > 0 && !scoreSet.has(bandOf(person))) return false
    return true
  }
}

/** Adds a choice to a list, or takes it out. */
export function toggled<Value>(list: readonly Value[], value: Value): Value[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}
