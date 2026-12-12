import { z } from 'zod'
import {
  championshipOf,
  type ChampionshipView,
  type EventsByMatch,
  type StageState,
} from './championship'
import { isTableStage, type Competition, type Ruling } from './competition'
import { type Match } from './match'
import { GroupId, SeriesId, type CompetitionId, type StageId, type TeamId } from './ids'

/*
 * Divisions and seasons. A series links competitions season after season:
 * each competition knows its season and division (1 is the top), and the
 * series says how many teams go up and down between two divisions. Who goes
 * where is derived from each finished competition's final ranking; the next
 * season is proposed (`nextSeason`), then started by one confirmed command (`startSeason`).
 */

export const Series = z.object({
  id: SeriesId,
  name: z.string().trim().min(2).max(60),
  groupId: GroupId.optional(),
  /** Teams that go up and down between two neighbouring divisions. */
  movement: z.number().int().min(0).max(8),
})
export type Series = z.infer<typeof Series>

/**
 * A finished competition's teams in order. The last stage decides its own
 * teams: a table by its order, a bracket by the round reached. Teams out
 * before it follow, in the order of the stage that let them go. `undefined`
 * while a stage with entrants is unfinished or a table place is still tied.
 */
export function finalRanking(view: ChampionshipView): TeamId[] | undefined {
  const ranked: TeamId[] = []
  for (const state of [...view.stages].reverse()) {
    const order = stageRanking(state)
    if (!order) return undefined
    for (const teamId of order) if (!ranked.includes(teamId)) ranked.push(teamId)
  }
  return ranked
}

function stageRanking(state: StageState): TeamId[] | undefined {
  if (!state.complete || !state.entrants) return state.entrants === undefined ? [] : undefined
  if (isTableStage(state.stage)) {
    /* Withdrawn teams last; across groups, place first, then points and goals. */
    const rows = state.tables.flatMap(({ rows: table }) => table)
    if (rows.some((row) => row.tied)) return undefined
    return [...rows]
      .sort(
        (a, b) =>
          Number(a.withdrawn) - Number(b.withdrawn) ||
          a.rank - b.rank ||
          b.points - a.points ||
          b.goalDifference - a.goalDifference ||
          b.goalsFor - a.goalsFor,
      )
      .map((row) => row.teamId)
  }
  /* A bracket: who lost latest ranks highest; the entrants' order breaks the rest. */
  const ties = [...state.bracket.flat(), ...state.lower.flat(), ...state.grandFinal]
  const out = new Map<TeamId, number>()
  ties.forEach((tie, index) => {
    if (tie.loser) out.set(tie.loser, Math.max(out.get(tie.loser) ?? 0, index + 1))
  })
  const third = state.bracket.at(-1)?.find((tie) => tie.third)
  const entrants = state.entrants
  const champion = ties.length > 0 ? lastWinner(state) : undefined
  return [...entrants].sort((a, b) => {
    if (a === champion) return -1
    if (b === champion) return 1
    if (third?.winner === a && third.loser === b) return -1
    if (third?.winner === b && third.loser === a) return 1
    return (out.get(b) ?? 0) - (out.get(a) ?? 0) || entrants.indexOf(a) - entrants.indexOf(b)
  })
}

function lastWinner(state: StageState): TeamId | undefined {
  switch (state.stage.kind) {
    case 'doubleElimination':
      return state.grandFinal.at(-1)?.winner ?? undefined
    case 'knockout':
      return state.bracket.at(-1)?.find((tie) => !tie.third)?.winner ?? undefined
    case 'league':
    case 'groups':
    case 'swiss':
      return undefined
  }
}

export type SeasonDivision = {
  division: number
  teamIds: TeamId[]
  /** Came up from the division below. */
  promoted: TeamId[]
  /** Came down from the division above. */
  relegated: TeamId[]
  /** The competition of this division in the season that ends. */
  from: CompetitionId
}

/**
 * Each division's teams for the next season: the bottom `movement` of a
 * division go down and the top `movement` of the one below come up. Refused
 * (`undefined`) until every division has finished and its ranking is settled.
 */
export function nextSeason(
  series: Series,
  season: readonly { competition: Competition; view: ChampionshipView }[],
): SeasonDivision[] | undefined {
  const divisions = [...season].sort(
    (a, b) => (a.competition.series?.division ?? 0) - (b.competition.series?.division ?? 0),
  )
  const rankings = divisions.map(({ view, competition }) =>
    competition.status === 'finished' ? finalRanking(view) : undefined,
  )
  if (rankings.some((ranking) => ranking === undefined)) return undefined
  const lists = rankings.map((ranking) => ranking ?? [])
  return divisions.map(({ competition }, index) => {
    const own = lists[index] ?? []
    const above = lists[index - 1]
    const below = lists[index + 1]
    const move = series.movement
    const down = below ? own.slice(Math.max(0, own.length - move)) : []
    const up = above ? own.slice(0, Math.min(move, own.length)) : []
    const promoted = below ? below.slice(0, Math.min(move, below.length)) : []
    const relegated = above ? above.slice(Math.max(0, above.length - move)) : []
    const staying = own.filter((teamId) => !down.includes(teamId) && !up.includes(teamId))
    return {
      division: competition.series?.division ?? index + 1,
      teamIds: [...relegated, ...staying, ...promoted],
      promoted,
      relegated,
      from: competition.id,
    }
  })
}

/**
 * Where the places of a table lead: a later stage that takes them, the
 * places that go up or down a division, or a place that may go through
 * depending on the other groups (`bestOf`).
 */
export type Zone = {
  from: number
  to: number
  tone: 'first' | 'second' | 'down'
} & (
  | { kind: 'stage'; stageId: StageId }
  | { kind: 'bestOf'; stageId: StageId }
  | { kind: 'promotion' }
  | { kind: 'relegation' }
)

export function zonesOf(
  competition: Competition,
  stageId: StageId,
  series?: { movement: number; divisions: number; teams: number },
): Zone[] {
  const zones: Zone[] = []
  for (const stage of competition.stages) {
    for (const entry of stage.entries) {
      if (entry.kind === 'registered' || entry.stageId !== stageId) continue
      const tone = zones.length === 0 ? 'first' : 'second'
      switch (entry.kind) {
        case 'table':
          zones.push({ kind: 'stage', stageId: stage.id, from: entry.from, to: entry.to, tone })
          break
        case 'groupPlaces':
          zones.push({
            kind: 'stage',
            stageId: stage.id,
            from: Math.min(...entry.places),
            to: Math.max(...entry.places),
            tone,
          })
          break
        case 'bestOfPlace':
          zones.push({
            kind: 'bestOf',
            stageId: stage.id,
            from: entry.place,
            to: entry.place,
            tone: 'second',
          })
          break
        case 'winners':
          break
      }
    }
  }
  /* A division's places count only where its final table decides them. */
  const last = competition.stages.at(-1)
  const place = competition.series
  if (series && place && last?.id === stageId && series.movement > 0) {
    if (place.division > 1) {
      zones.push({ kind: 'promotion', from: 1, to: series.movement, tone: 'first' })
    }
    if (place.division < series.divisions) {
      zones.push({
        kind: 'relegation',
        from: series.teams - series.movement + 1,
        to: series.teams,
        tone: 'down',
      })
    }
  }
  return zones
}

/** One season of a league: each division's championship and where it stands. */
export type LeagueSeason = {
  season: number
  /** Top division first. */
  divisions: { competition: Competition; view: ChampionshipView }[]
}

/**
 * A league's seasons, newest first, each division's championship with its
 * view (`championshipOf`): what the league's page and `seriesTable` read.
 */
export function leagueSeasons(
  seriesId: SeriesId,
  competitions: readonly Competition[],
  matches: readonly Match[],
  events: EventsByMatch,
  rulings: readonly Ruling[],
): LeagueSeason[] {
  const seasons = new Map<number, LeagueSeason['divisions']>()
  for (const competition of competitions) {
    if (competition.series?.seriesId !== seriesId) continue
    const season = competition.series.season
    const view = championshipOf(competition, matches, events, rulings)
    seasons.set(season, [...(seasons.get(season) ?? []), { competition, view }])
  }
  return [...seasons]
    .map(([season, divisions]) => ({
      season,
      divisions: divisions.sort(
        (a, b) =>
          (a.competition.series?.division ?? 0) - (b.competition.series?.division ?? 0) ||
          (a.competition.id < b.competition.id ? -1 : a.competition.id > b.competition.id ? 1 : 0),
      ),
    }))
    .sort((a, b) => b.season - a.season)
}
