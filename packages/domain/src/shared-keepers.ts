import { type MatchId, type PlayerId, type TeamId } from './ids'
import { promoteBench, squadOf, type Lineup } from './lineup'
import { sideStart, type Match, type MatchEvent, type Side } from './match'
import { type TeamSheet } from './session'

/*
 * Goalkeepers shared by every team of a day or a championship
 * (architecture.md 18, "Shared goalkeepers"). They belong to no team: each
 * match puts one in each goal, and the match's sides remember who it was, so
 * games, wins and goals conceded follow the side they kept goal for.
 */

/** The matches already played or being played, oldest first, with their logs. */
export type KeeperHistory = readonly { match: Match; events: readonly MatchEvent[] }[]

/**
 * The games of a championship that started before `except`, oldest first,
 * with their logs: where its shared goalkeepers kept goal so far.
 */
export function keeperHistoryOf(
  matches: readonly Match[],
  eventsOf: (matchId: MatchId) => readonly MatchEvent[],
  except: MatchId,
): KeeperHistory {
  return matches
    .filter((match) => match.id !== except && match.context.kind === 'competition')
    .filter((match) => match.context.kind === 'competition' && match.context.sides !== undefined)
    .filter((match) => match.status === 'live' || match.status === 'finished')
    .sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''))
    .map((match) => ({ match, events: eventsOf(match.id) }))
}

/** A shared goalkeeper for each goal of one match; a goal may have none. */
export type KeeperPick = { home?: PlayerId | undefined; away?: PlayerId | undefined }

/** Whoever started in goal for a side of a match. */
function inGoal(match: Match, events: readonly MatchEvent[], side: Side): PlayerId | null {
  return sideStart(match, events, side)?.lineup.slots[0] ?? null
}

/**
 * Which shared goalkeeper keeps each goal of a match. Whoever is named keeps
 * it (a name that is not a shared goalkeeper, or named for both goals, is
 * not read). Then, with `staysWithTeam` (a pelada), a team that played the
 * last match keeps whoever kept its goal. Then whoever has waited longest,
 * with fewer games, then the list's order; the home goal first. A goal its
 * team's own goalkeeper keeps (`covered`) gets one only when named or kept.
 */
export function keepersFor(input: {
  keepers: readonly PlayerId[]
  teams: { home: TeamId; away: TeamId }
  played: KeeperHistory
  named?: KeeperPick | undefined
  staysWithTeam?: boolean
  covered?: { home: boolean; away: boolean } | undefined
}): KeeperPick {
  const { keepers, teams, played, named } = input
  const listed = new Set(keepers)
  const pick: KeeperPick = {}
  const taken = new Set<PlayerId>()
  function give(side: Side, id: PlayerId | null | undefined): void {
    if (id === null || id === undefined || pick[side] !== undefined) return
    if (!listed.has(id) || taken.has(id)) return
    pick[side] = id
    taken.add(id)
  }
  if (named?.home !== named?.away) {
    give('home', named?.home)
    give('away', named?.away)
  }
  const last = played.at(-1)
  if (input.staysWithTeam && last) {
    for (const side of ['home', 'away'] as const) {
      const teamId = teams[side]
      if (last.match.homeTeamId === teamId) give(side, inGoal(last.match, last.events, 'home'))
      if (last.match.awayTeamId === teamId) give(side, inGoal(last.match, last.events, 'away'))
    }
  }
  const lastPlayed = new Map<PlayerId, number>()
  const games = new Map<PlayerId, number>()
  played.forEach(({ match, events }, index) => {
    for (const side of ['home', 'away'] as const) {
      const sheet = sideStart(match, events, side)
      for (const id of sheet ? squadOf(sheet.lineup) : []) {
        if (!listed.has(id)) continue
        lastPlayed.set(id, index)
        games.set(id, (games.get(id) ?? 0) + 1)
      }
    }
  })
  const waiting = keepers
    .map((id, order) => ({ id, order }))
    .filter(({ id }) => !taken.has(id))
    .sort(
      (a, b) =>
        (lastPlayed.get(a.id) ?? -1) - (lastPlayed.get(b.id) ?? -1) ||
        (games.get(a.id) ?? 0) - (games.get(b.id) ?? 0) ||
        a.order - b.order,
    )
  for (const side of ['home', 'away'] as const) {
    if (input.covered?.[side] === true) continue
    give(side, waiting.find(({ id }) => !taken.has(id))?.id)
  }
  return pick
}

/**
 * A lineup with the shared goalkeepers taken off it and `keeper` in goal.
 * Whoever stood in goal takes the first free place, else the bench; places
 * left free are taken from the bench, as when anyone leaves.
 */
function keptBy(
  lineup: Lineup,
  shared: ReadonlySet<PlayerId>,
  keeper: PlayerId | undefined,
): Lineup {
  const slots = lineup.slots.map((id) => (id !== null && shared.has(id) ? null : id))
  const bench = lineup.bench.filter((id) => !shared.has(id))
  if (keeper !== undefined) {
    const displaced = slots[0] ?? null
    slots[0] = keeper
    if (displaced !== null) {
      const free = slots.indexOf(null)
      if (free === -1) bench.unshift(displaced)
      else slots[free] = displaced
    }
  }
  return promoteBench({ ...lineup, slots, bench })
}

/** A side as it plays with its shared goalkeeper: never marked a reforco, since nobody's team lends them. */
export function withSharedKeeper<Sheet extends TeamSheet>(
  sheet: Sheet,
  keepers: readonly PlayerId[],
  keeper: PlayerId | undefined,
): Sheet {
  if (keepers.length === 0) return sheet
  const shared = new Set(keepers)
  const lineup = keptBy(sheet.lineup, shared, keeper)
  const marks = sheet.reinforcements?.filter((id) => !shared.has(id))
  const next: Sheet = { ...sheet, lineup }
  if (marks === undefined || marks.length === 0) delete next.reinforcements
  else next.reinforcements = marks
  return next
}

/** Both sides of a match with the shared goalkeepers `keepersFor` picks, each in a goal. */
export function seatSharedKeepers<Sheet extends TeamSheet>(input: {
  home: Sheet
  away: Sheet
  keepers: readonly PlayerId[]
  played: KeeperHistory
  named?: KeeperPick | undefined
  staysWithTeam?: boolean
  /** A goalkeeper of the team's own: one in its goal keeps it unless a shared one is named. */
  ownKeeper?: ((id: PlayerId) => boolean) | undefined
}): { home: Sheet; away: Sheet; pick: KeeperPick } {
  const { home, away, keepers, ownKeeper } = input
  if (keepers.length === 0) return { home, away, pick: {} }
  const shared = new Set(keepers)
  function covered(sheet: Sheet): boolean {
    const id = sheet.lineup.slots[0] ?? null
    return id !== null && !shared.has(id) && ownKeeper?.(id) === true
  }
  const pick = keepersFor({
    keepers,
    teams: { home: home.id, away: away.id },
    played: input.played,
    named: input.named,
    covered: { home: covered(home), away: covered(away) },
    ...(input.staysWithTeam === undefined ? {} : { staysWithTeam: input.staysWithTeam }),
  })
  return {
    home: withSharedKeeper(home, keepers, pick.home),
    away: withSharedKeeper(away, keepers, pick.away),
    pick,
  }
}

/** The shared goalkeepers someone also put on a team: refused, since they belong to none. */
export function keepersOnTeams(
  teams: readonly { lineup: Lineup }[],
  keepers: readonly PlayerId[],
): PlayerId[] {
  const onTeams = new Set(teams.flatMap((team) => squadOf(team.lineup)))
  return keepers.filter((id) => onTeams.has(id))
}

const noKeepers: readonly PlayerId[] = []

/** The shared goalkeepers as stored: none is no list at all, always the same empty one. */
export function keepersOf(row: { keepers?: readonly PlayerId[] | undefined }): readonly PlayerId[] {
  return row.keepers ?? noKeepers
}
