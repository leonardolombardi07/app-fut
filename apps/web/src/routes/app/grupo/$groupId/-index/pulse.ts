import {
  formLength,
  leaders,
  playerStory,
  recordRate,
  type AssistLink,
  type ComboStats,
  type GroupStats,
  type PlayResult,
  type PlayerId,
  type PlayerStats,
  type RivalryStats,
  type StoryRecord,
} from '@repo/domain'

/*
 * What is happening in the group right now, read from its whole history: the
 * stories people bring up at the bar. Each one has a minimum before it is
 * told (one lucky day is not a story), vanishes when the logging cannot say
 * it (a day kept only as a total has no line-ups, so no duos or rivalries),
 * and names equals together: nobody is picked out of a tie.
 */

/** Wins in a row worth a card. */
const hotRun = 3
/** How close a run must come to the group's record to be called a chase. */
const nearRecord = 2
/** Goals the leader needs, and the most the next one may trail by, for the race to be on. */
const chaseLeast = 5
const chaseGap = 3
/** Games together, or against each other, before a duo or a rivalry counts. */
const pairGames = 5
/** Goals one set up for the other before the connection counts. */
const serviceGoals = 3
/** Wins in the last `formLength` results to be in form, and how many are named. */
const formWins = 4
const formNamed = 4
/** Games with or against someone before it is the viewer's story. */
const storyGames = 3

export type RecordState = 'equal' | 'near' | 'far'

export type Pulse = {
  /** The longest winning run still alive, and where it stands against the group's best ever. */
  run:
    | {
        ids: readonly PlayerId[]
        wins: number
        record: number
        state: RecordState
      }
    | undefined
  /** The top of the scoring, when the next one is close behind (or level). */
  chase:
    { leaders: readonly PlayerStats[]; chaser: PlayerStats | undefined; gap: number } | undefined
  /** Who won most of their last games, best first. */
  form: { rows: readonly { playerId: PlayerId; form: readonly PlayResult[] }[]; more: number }
  /** The pair with the best record on the same side. */
  duo: { pair: ComboStats; tied: number } | undefined
  /** The two who met most often on opposite sides. */
  classic: { rivalry: RivalryStats; tied: number } | undefined
  /** The assist-to-goal connection that happened most. */
  service: { link: AssistLink; tied: number } | undefined
  /** The viewer's own, when they have played enough. */
  mine: {
    partner: StoryRecord | undefined
    victim: StoryRecord | undefined
    nemesis: StoryRecord | undefined
  }
}

function winsIn(form: readonly PlayResult[]): number {
  return form.filter((result) => result === 'won').length
}

function runOf(rows: readonly PlayerStats[]): Pulse['run'] {
  const best = leaders(
    rows.filter((row) => row.currentRun >= hotRun),
    (a, b) => b.currentRun - a.currentRun,
  )
  const first = best[0]
  if (first === undefined) return undefined
  const record = Math.max(...rows.map((row) => row.bestRun))
  const left = record - first.currentRun
  return {
    ids: best.map((row) => row.playerId),
    wins: first.currentRun,
    record,
    state: left === 0 ? 'equal' : left <= nearRecord ? 'near' : 'far',
  }
}

function chaseOf(rows: readonly PlayerStats[]): Pulse['chase'] {
  const top = leaders(
    rows.filter((row) => row.goals > 0),
    (a, b) => b.goals - a.goals,
  )
  const first = top[0]
  if (first === undefined || first.goals < chaseLeast) return undefined
  /* Level at the top is the race itself. */
  if (top.length > 1) return { leaders: top, chaser: undefined, gap: 0 }
  const [chaser] = leaders(
    rows.filter((row) => row.playerId !== first.playerId && row.goals > 0),
    (a, b) => b.goals - a.goals,
  )
  if (chaser === undefined) return undefined
  const gap = first.goals - chaser.goals
  return gap <= chaseGap ? { leaders: top, chaser, gap } : undefined
}

function formOf(rows: readonly PlayerStats[]): Pulse['form'] {
  const inForm = rows
    .filter((row) => row.form.length === formLength && winsIn(row.form) >= formWins)
    .sort(
      (a, b) =>
        winsIn(b.form) - winsIn(a.form) ||
        b.currentRun - a.currentRun ||
        a.playerId.localeCompare(b.playerId),
    )
  return {
    rows: inForm.slice(0, formNamed).map((row) => ({ playerId: row.playerId, form: row.form })),
    more: Math.max(0, inForm.length - formNamed),
  }
}

/** Everything the home tells about the group now, from statistics over its whole history. */
export function pulseOf(stats: GroupStats, viewerId: PlayerId): Pulse {
  const rows = [...stats.players.values()]
  const duos = leaders(
    stats.combos[2].filter((pair) => pair.games >= pairGames && pair.won > 0),
    (a, b) => recordRate(b) - recordRate(a) || b.games - a.games || b.won - a.won,
  )
  const classics = leaders(
    stats.rivalries.filter((rivalry) => rivalry.games >= pairGames),
    (a, b) =>
      b.games - a.games || Math.abs(a.won - a.lost) - Math.abs(b.won - b.lost) || b.drawn - a.drawn,
  )
  const services = leaders(
    stats.assistLinks.filter((link) => link.goals >= serviceGoals),
    (a, b) => b.goals - a.goals,
  )
  const story = playerStory(stats, viewerId, storyGames)
  const [duo] = duos
  const [classic] = classics
  const [service] = services
  return {
    run: runOf(rows),
    chase: chaseOf(rows),
    form: formOf(rows),
    duo: duo === undefined ? undefined : { pair: duo, tied: duos.length - 1 },
    classic: classic === undefined ? undefined : { rivalry: classic, tied: classics.length - 1 },
    service: service === undefined ? undefined : { link: service, tied: services.length - 1 },
    mine: {
      /* One name each: a tie there is told by the statistics' own card. */
      partner: story.bestPartners[0],
      victim: story.victims[0],
      nemesis: story.nemeses[0],
    },
  }
}
