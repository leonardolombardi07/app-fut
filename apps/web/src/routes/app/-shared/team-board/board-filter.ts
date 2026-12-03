import { Line, lineOf, type PlayerId, type TeamId } from '@repo/domain'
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

function bandOf(person: SquadPlayer): ScoreBand {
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
    if (lineSet.size > 0 && !lineSet.has(lineOf(person.position))) return false
    if (scoreSet.size > 0 && !scoreSet.has(bandOf(person))) return false
    return true
  }
}
