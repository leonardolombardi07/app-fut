import { z } from 'zod'
import { PlayerId, SessionId, TeamId } from './ids'
import { Lineup, squadOf } from './lineup'
import { EntersRule, LeavesRule } from './rotation-rules'
import { TeamSheet } from './session'

/*
 * The next match of a session, as far as someone said anything about it
 * (architecture.md section 18, "The next match is a plan"). With nothing said
 * the next match is the proposal, and nothing is stored: a suggestion is not
 * data. What is stored is a set of overrides, resolved against the facts when
 * the whistle blows (`resolveNext`), because before it nobody knows who lost.
 * It lives one match: the server deletes it when a match of the session starts.
 */

/** How this match changes, as the chips name them: a `RotationRule`, or a remix for one match. */
export const NextRule = z.enum(['winnerStays', 'bothOut', 'rematch', 'remix'])
export type NextRule = z.infer<typeof NextRule>

/** Someone named for a side beyond its own team. */
export const NextPick = z.object({ teamId: TeamId, playerId: PlayerId })
export type NextPick = z.infer<typeof NextPick>

/**
 * How one team stands in the next match, set by hand in "Posicoes": its
 * formation, who holds which place and who waits on its bench. Only where
 * people stand: who plays is still the rules' and the other fields' to say,
 * so a move never turns the match "by hand" (owner, 2026-12-11).
 */
export const NextLineup = z.object({ teamId: TeamId, lineup: Lineup })
export type NextLineup = z.infer<typeof NextLineup>

/** What the organizer said about the next match. Every field is an override of the proposal. */
export const NextMatchPlan = z.object({
  sessionId: SessionId,
  /** Absent: the day's rule (`rotationRulesOf`). */
  rule: NextRule.optional(),
  /** After a draw, or against the rule: the team that stays. */
  stays: TeamId.optional(),
  /** The teams coming in, in order. Absent: longest rested first. */
  entering: z.array(TeamId).max(2).optional(),
  /**
   * The id a team made of the people with no team takes, when one was asked
   * to come in: it is not on the board yet, so `entering` alone could not
   * tell it from a team that was deleted.
   */
  outside: TeamId.optional(),
  /** People named for a side beyond its own team, and people kept out of this match. */
  picks: z.array(NextPick).max(22).optional(),
  out: z.array(PlayerId).max(40).optional(),
  /**
   * How many times "sortear de novo" was tapped: it varies the coin that
   * draws lots at a criterion's cut (who leaves and who enters), the same on
   * every device.
   */
  draw: z.number().int().min(0).max(99).optional(),
  /** This match's criterion for who gives a place. Absent: the day's (`RotationRules.leaves`). */
  leaves: LeavesRule.optional(),
  /** This match's criterion for who takes a place. Absent: the day's (`RotationRules.enters`). */
  enters: EntersRule.optional(),
  /**
   * How many of the people outside the criterion brings in. Absent: as many
   * as fit. Read tolerantly: a count above what fits is what fits. Someone
   * named by hand (`picks`) is never counted.
   */
  count: z.number().int().min(0).max(22).optional(),
  /** Where people stand on a team that plays, laid over whatever the rules pick (`standingAs`). */
  lineups: z.array(NextLineup).max(2).optional(),
  /** Both sides spelled out by hand ("Escolher times" then edited): wins over everything above. */
  sides: z.object({ home: TeamSheet, away: TeamSheet, keepAsTeams: z.boolean() }).optional(),
})
export type NextMatchPlan = z.infer<typeof NextMatchPlan>

/** A plan that says nothing: stored as no plan at all. */
export function isEmptyNextPlan(plan: NextMatchPlan): boolean {
  return (
    plan.rule === undefined &&
    plan.stays === undefined &&
    plan.sides === undefined &&
    plan.outside === undefined &&
    plan.leaves === undefined &&
    plan.enters === undefined &&
    plan.count === undefined &&
    (plan.draw ?? 0) === 0 &&
    (plan.entering?.length ?? 0) === 0 &&
    (plan.picks?.length ?? 0) === 0 &&
    (plan.out?.length ?? 0) === 0 &&
    (plan.lineups?.length ?? 0) === 0
  )
}

/**
 * A lineup the rules made, standing as someone placed that team: whoever of
 * the placed people still plays keeps their place, formation and spots; a
 * newcomer takes the place the rules gave them where it is free, else the
 * first free one, else the bench. Read tolerantly: a placing for another
 * team size, or with none of its people left, is not read.
 */
export function standingAs(lineup: Lineup, placed: Lineup): Lineup {
  if (placed.slots.length !== lineup.slots.length) return lineup
  const present = new Set(squadOf(lineup))
  const slots = placed.slots.map((id) => (id !== null && present.has(id) ? id : null))
  const bench = placed.bench.filter((id) => present.has(id))
  const kept = new Set([...slots.filter((id) => id !== null), ...bench])
  if (kept.size === 0) return lineup
  const waiting: PlayerId[] = []
  lineup.slots.forEach((id, index) => {
    if (id === null || kept.has(id)) return
    if (slots[index] === null) slots[index] = id
    else waiting.push(id)
  })
  for (const id of [...waiting, ...lineup.bench.filter((other) => !kept.has(other))]) {
    const free = slots.indexOf(null)
    if (free === -1) bench.push(id)
    else slots[free] = id
  }
  return {
    formation: [...placed.formation],
    slots,
    bench,
    ...(placed.spots === undefined ? {} : { spots: placed.spots }),
  }
}

/** A team's sheet as the plan placed its people, when it did. */
export function placedBy<Sheet extends { id: TeamId; lineup: Lineup }>(
  plan: Pick<NextMatchPlan, 'lineups'> | null | undefined,
  sheet: Sheet,
): Sheet {
  const placed = plan?.lineups?.find((entry) => entry.teamId === sheet.id)
  return placed ? { ...sheet, lineup: standingAs(sheet.lineup, placed.lineup) } : sheet
}

/** A value written the same way whatever order its keys were set in. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, inner]) => inner !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, inner]) => [key, canonical(inner)]),
  )
}

/** Whether two plans say the same, for compare-and-set. No plan and an empty one are the same. */
export function sameNextPlan(a: NextMatchPlan | null, b: NextMatchPlan | null): boolean {
  const first = a === null || isEmptyNextPlan(a) ? null : a
  const second = b === null || isEmptyNextPlan(b) ? null : b
  if (first === null || second === null) return first === second
  return JSON.stringify(canonical(first)) === JSON.stringify(canonical(second))
}

/** A plan's overrides, without the session it is of. */
export type NextOverridesPlan = Omit<NextMatchPlan, 'sessionId'>

type ArrangedSide = { id: TeamId; lineup: Lineup }

/**
 * An edit of both sides of the next match (a drag in Posicoes) read as the
 * plan's own words, so the rules keep choosing around it: a move between
 * places is where people stand (`lineups`); someone on the other side or in
 * from outside is a pick; someone taken off is a rest. `undefined` when only
 * both sides by hand can say it: other teams, or picks and rests that the
 * chosen way of making the match does not read (`readsPicks`).
 */
export function arrangedPlan(
  plan: NextOverridesPlan,
  before: { home: ArrangedSide; away: ArrangedSide },
  after: { home: ArrangedSide; away: ArrangedSide },
  readsPicks: boolean,
): NextOverridesPlan | undefined {
  if (plan.sides) return undefined
  if (after.home.id !== before.home.id || after.away.id !== before.away.id) return undefined
  const sides = ['home', 'away'] as const
  const was = { home: squadOf(before.home.lineup), away: squadOf(before.away.lineup) }
  const now = { home: squadOf(after.home.lineup), away: squadOf(after.away.lineup) }
  const joined = sides.flatMap((side) =>
    now[side]
      .filter((id) => !was[side].includes(id))
      .map((playerId) => ({ teamId: after[side].id, playerId })),
  )
  const playing = new Set([...now.home, ...now.away])
  const left = [...was.home, ...was.away].filter((id) => !playing.has(id))
  if (!readsPicks && joined.length + left.length > 0) return undefined
  const lineups = sides.flatMap((side) => {
    const sheet = after[side]
    if (JSON.stringify(sheet.lineup) !== JSON.stringify(before[side].lineup)) {
      return [{ teamId: sheet.id, lineup: sheet.lineup }]
    }
    const earlier = plan.lineups?.find((entry) => entry.teamId === sheet.id)
    return earlier ? [earlier] : []
  })
  const moved = new Set([...joined.map((pick) => pick.playerId), ...left])
  const picks = [...(plan.picks ?? []).filter((pick) => !moved.has(pick.playerId)), ...joined]
  const out = [...(plan.out ?? []).filter((id) => !moved.has(id)), ...left]
  /* What the edit restates is written afresh; the rest of the plan stands. */
  const rest: NextOverridesPlan = { ...plan }
  delete rest.picks
  delete rest.out
  delete rest.lineups
  return {
    ...rest,
    ...(picks.length === 0 ? {} : { picks }),
    ...(out.length === 0 ? {} : { out }),
    ...(lineups.length === 0 ? {} : { lineups }),
  }
}
