import {
  careerHistory,
  careerOutsideInput,
  groupStats,
  groupTimeZone,
  type Group,
  type GroupId,
  type GroupStats,
  type GroupStatsInput,
  type Instant,
  type PlayerHistoryDay,
  type PlayerId,
  type PlayerStats,
  type QueryInput,
} from '@repo/domain'
import { useMemo } from 'react'
import { useCareerAnswer, useGroups, useMembershipsOf, useNow } from '@/lib/data'
import { type DayClocks } from '../../-shared/stats/day-clocks'
import { type ClosedDays } from '../../-shared/stats/occasion'
import { daysOf, type Period } from '../../-shared/stats/period'

/*
 * A person's career is served (`career`): every group they stand in, those
 * they left and those they played in as a guest, cut by the period and group
 * on the server, each day carrying their own lines only. The device turns
 * those days into rows of their own alone (`careerOutsideInput`) for what is
 * drawn game by game (`history`, the days of the summary); the numbers, and
 * how many games each day had in all, are the answer's.
 */

/** A group of the career: its label, and for one they are not in now, how. */
export type CareerGroup = Pick<Group, 'id' | 'name' | 'icon' | 'colour' | 'avatar' | 'timeZone'> & {
  /** Absent: they are in it. `left` absent: they played there without being in it. */
  outside?: { left?: { joinedAt: Instant | undefined; leftAt: Instant | undefined } }
}

export type Career = {
  /** Their own days in the cut, for the games one by one (`playerHistory`). */
  input: GroupStatsInput
  /** Read the person's own row only. */
  stats: GroupStats
  row: PlayerStats | undefined
  /** Their days in the cut, game by game (`playerHistory`), with each day's count of games in all. */
  history: readonly PlayerHistoryDay[]
  /** The groups they have a day in, whatever the period: most days first. */
  groups: readonly CareerGroup[]
  /** Every group the career names, by id: theirs, and those they are not in now. */
  groupById: ReadonlyMap<GroupId, CareerGroup>
  /** The groups of `groupById` they are not in now: no page of theirs opens. */
  closed: ReadonlySet<GroupId>
  /** The days of the `closed` groups: shown, never linked. */
  closedDays: ClosedDays
  /** Years they played in, newest first: the period chips. */
  years: readonly number[]
  /** In any period or group. */
  everPlayed: boolean
  /** Another cut is being asked; what is drawn is the last one. */
  pending: boolean
  /** Each day on its own group's clock (C25.16). */
  clocks: DayClocks
}

/** The device's own zone: the days of a period are the ones its calendar shows. */
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

export function useCareer(
  playerId: PlayerId,
  period: Period,
  /** One group's days only; without it, everywhere. */
  groupId: GroupId | undefined,
): Career {
  const at = useNow()
  const { from, to } = daysOf(period, new Date(at))
  const asked = useMemo(
    (): QueryInput<'career'> => ({
      ...(groupId === undefined ? {} : { groupId }),
      ...(from === undefined ? {} : { from }),
      ...(to === undefined ? {} : { to }),
      zone,
    }),
    [groupId, from, to],
  )
  const { answer, pending } = useCareerAnswer(asked)
  const memberships = useMembershipsOf(playerId)
  const groups = useGroups()

  const input = useMemo(
    (): GroupStatsInput => ({ ...careerOutsideInput(answer, playerId), detail: 'players' }),
    [answer, playerId],
  )
  const stats = useMemo(() => groupStats(input), [input])

  /* Their groups as the lists have them (with a picture); the others by the label served. */
  const groupById = useMemo(() => {
    const mine = new Set(memberships.map((membership) => membership.groupId))
    const held = new Map(groups.map((group) => [group.id, group]))
    const byId = new Map<GroupId, CareerGroup>()
    for (const label of answer.groups) {
      const own = mine.has(label.groupId) ? held.get(label.groupId) : undefined
      if (own !== undefined) {
        byId.set(own.id, own)
        continue
      }
      const left = label.joinedAt !== undefined || label.leftAt !== undefined
      byId.set(label.groupId, {
        id: label.groupId,
        name: label.name,
        ...(label.icon === undefined ? {} : { icon: label.icon }),
        ...(label.colour === undefined ? {} : { colour: label.colour }),
        ...(label.timeZone === undefined ? {} : { timeZone: label.timeZone }),
        ...(label.outside
          ? { outside: left ? { left: { joinedAt: label.joinedAt, leftAt: label.leftAt } } : {} }
          : {}),
      })
    }
    return byId
  }, [answer, groups, memberships])

  /* Served most days first; a group with none is only named. */
  const played = useMemo(
    () =>
      answer.groups.flatMap((label) => {
        const group = groupById.get(label.groupId)
        return label.days > 0 && group !== undefined ? [group] : []
      }),
    [answer, groupById],
  )
  const closed = useMemo(
    () =>
      new Set<GroupId>(
        [...groupById.values()].flatMap((group) => (group.outside === undefined ? [] : [group.id])),
      ),
    [groupById],
  )
  const closedDays = useMemo(
    (): ClosedDays => ({
      sessions: new Set(
        input.sessions.flatMap((session) => (closed.has(session.groupId) ? [session.id] : [])),
      ),
      competitions: new Set(
        input.competitions.flatMap((competition) =>
          competition.groupId !== undefined && closed.has(competition.groupId)
            ? [competition.id]
            : [],
        ),
      ),
    }),
    [input, closed],
  )

  /* The days and occasions as counted here; every number as served. */
  const row = useMemo((): PlayerStats | undefined => {
    const counted = stats.players.get(playerId)
    if (answer.numbers === undefined || counted === undefined) return undefined
    return { ...counted, ...answer.numbers }
  }, [stats, playerId, answer])

  const history = useMemo(() => careerHistory(answer, input, row), [answer, input, row])

  const clocks = useMemo((): DayClocks => {
    const groupOf = new Map(
      input.competitions.flatMap((competition) =>
        competition.groupId === undefined ? [] : [[competition.id, competition.groupId] as const],
      ),
    )
    return {
      zoneOf: (id) => groupTimeZone(groupById.get(id)),
      groupOfCompetition: (id) => groupOf.get(id),
    }
  }, [input, groupById])

  return {
    input,
    stats,
    row,
    history,
    groups: played,
    groupById,
    closed,
    closedDays,
    years: answer.years,
    everPlayed: answer.everPlayed,
    pending,
    clocks,
  }
}
