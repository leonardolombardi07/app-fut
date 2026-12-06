import {
  abandonmentOf,
  clashesOf,
  isTableStage,
  planOf,
  playedWhileSuspended,
  shortRosters,
  slotsOf,
  type Match,
} from '@repo/domain'
import { type Championship } from '@/lib/competition/use-championship'

/** Something that waits on the organizer, with the games it is about. */
export type Attention =
  | { kind: 'noDate'; games: Match[] }
  | { kind: 'postponed'; games: Match[] }
  | { kind: 'overdue'; games: Match[] }
  | { kind: 'clashes'; games: Match[] }
  | { kind: 'decider'; games: Match[] }
  | { kind: 'tie'; stageName: string }
  | { kind: 'abandoned'; games: Match[] }
  | { kind: 'suspended'; count: number }
  | { kind: 'shortRosters'; count: number }

/**
 * What the championship is waiting for, most urgent first: results that are
 * late, ties nothing breaks, penalties to record, clashes, games without a date.
 */
export function attentionOf(championship: Championship, nowMs: number): Attention[] {
  const { matches, view, competition } = championship
  const open = matches.filter(
    (match) => match.status === 'scheduled' && !championship.played(match),
  )
  const items: Attention[] = []
  const overdue = open.filter(
    (match) =>
      match.scheduledAt !== undefined &&
      Date.parse(match.scheduledAt) + competition.matchMinutes * 60_000 < nowMs,
  )
  if (overdue.length > 0) items.push({ kind: 'overdue', games: overdue })

  const abandoned = matches.filter(
    (match) => abandonmentOf(championship.events.get(match.id) ?? []) === 'pending',
  )
  if (abandoned.length > 0) items.push({ kind: 'abandoned', games: abandoned })
  const suspended = playedWhileSuspended(championship.suspensions, matches, championship.events)
  if (suspended.length > 0) items.push({ kind: 'suspended', count: suspended.length })

  for (const state of view.stages) {
    const waiting = view.stages.some(
      (later) =>
        later.entrants === undefined &&
        later.stage.entries.some(
          (entry) => entry.kind !== 'registered' && entry.stageId === state.stage.id,
        ),
    )
    const tied = state.tables.some(({ rows }) => rows.some((row) => row.tied && !row.withdrawn))
    if (state.complete && tied && (waiting || state === view.stages.at(-1))) {
      items.push({ kind: 'tie', stageName: state.stage.name })
    }
  }

  const ties = view.stages.flatMap((state) =>
    [...state.bracket.flat(), ...state.lower.flat(), ...state.grandFinal].flatMap((tie) => {
      const last = tie.legs.at(-1)
      return tie.aggregate !== undefined && tie.winner === undefined && last ? [last] : []
    }),
  )
  /* A table stage that gives points for a shoot-out waits on every level game's. */
  const shootoutStages = new Set(
    view.stages.flatMap((state) =>
      isTableStage(state.stage) && state.stage.shootout !== undefined ? [state.stage.id] : [],
    ),
  )
  const tableDraws = matches.filter((match) => {
    if (
      match.status !== 'finished' ||
      match.context.kind !== 'competition' ||
      !shootoutStages.has(match.context.stageId)
    ) {
      return false
    }
    const outcome = view.outcomes.get(match.id)
    return (
      outcome !== undefined &&
      outcome !== 'annulled' &&
      outcome.absent === undefined &&
      outcome.home === outcome.away &&
      outcome.shootout === undefined
    )
  })
  const deciders = [...ties, ...tableDraws]
  if (deciders.length > 0) items.push({ kind: 'decider', games: deciders })

  const clashes = clashesOf(slotsOf(matches, competition.matchMinutes), competition)
  const clashing = open.filter((match) => clashes.has(match.id))
  if (clashing.length > 0) items.push({ kind: 'clashes', games: clashing })

  const postponed = open.filter((match) => planOf(match).postponed !== null)
  if (postponed.length > 0) items.push({ kind: 'postponed', games: postponed })
  const noDate = open.filter(
    (match) => match.scheduledAt === undefined && planOf(match).postponed === null,
  )
  if (noDate.length > 0) items.push({ kind: 'noDate', games: noDate })
  const short = shortRosters(competition)
  if (short.length > 0) items.push({ kind: 'shortRosters', count: short.length })
  return items
}
