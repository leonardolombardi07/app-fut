import {
  championshipOf,
  reconcile,
  uncountedGames,
  type Competition,
  type Stage,
  type TeamId,
} from '@repo/domain'
import { type Championship } from '@/lib/competition/use-championship'

/** What a change of format would do, worked out with the same projections the server runs. */
export type Impact = {
  /** Played games that would stop counting: the change cannot be made. */
  blocked: number
  /** Unplayed games set aside, so they can come back. */
  shelved: number
  /** Games the new format creates now. */
  created: number
  /** Games set aside earlier that come back. */
  restored: number
  /** Each team's place in the first table before and after, where it moves. */
  moves: { teamId: TeamId; before: number; after: number }[]
}

export function impactOf(championship: Championship, stages: readonly Stage[]): Impact {
  const { competition, matches, events, rulings, view } = championship
  const next: Competition = { ...competition, stages: [...stages] }
  const kept = new Set(stages.map((stage) => stage.id))
  const gone = matches.filter(
    (match) =>
      match.context.kind === 'competition' &&
      !kept.has(match.context.stageId) &&
      match.status !== 'discarded',
  )
  const after = championshipOf(next, matches, events, rulings)
  /* Played games that would count nowhere: a stage gone, or a knockout game outside every tie. */
  const counted = new Set(uncountedGames(competition, matches, events, view))
  const blocked = uncountedGames(next, matches, events, after).filter(
    (id) => !counted.has(id),
  ).length
  const plan = reconcile(next, matches, events, after)

  function firstTable(state: typeof view.stages) {
    return state.find((row) => row.tables.length === 1)?.tables[0]?.rows ?? []
  }
  const before = firstTable(view.stages)
  const nextRows = firstTable(after.stages)
  const moves = before.flatMap((row, index) => {
    const to = nextRows.findIndex((candidate) => candidate.teamId === row.teamId)
    return to >= 0 && to !== index ? [{ teamId: row.teamId, before: index + 1, after: to + 1 }] : []
  })
  return {
    blocked,
    shelved: plan.shelve.length + gone.filter((match) => !championship.played(match)).length,
    created: plan.create.length,
    restored: plan.unshelve.length,
    moves,
  }
}
