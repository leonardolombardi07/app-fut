import { SessionId, displayName, type Attributes, type GroupId, type PlayerId } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import {
  coreSubject,
  daySubject,
  useAttendances,
  useMemberships,
  usePlayers,
  type GroupForm,
} from '@/lib/data'
import { shownScore } from '../skill/score-chip'
import { type Contender } from './comparison'

/** Someone who can be compared, and whether they play the session it was opened from. */
export type Candidate = Contender & { here: boolean }

const unrated: Attributes = {}
/** Finds nothing, for when it was not opened from a session. */
const noSession = SessionId.parse('none')

/** The group's members, and whoever plays the given session as its guest, by name. */
export function useContenders(
  groupId: GroupId,
  insights: Pick<GroupForm, 'ratings' | 'records'>,
  sessionId?: SessionId,
): ReadonlyMap<PlayerId, Candidate> {
  const intl = useIntl()
  const players = usePlayers([
    coreSubject(groupId),
    ...(sessionId === undefined ? [] : [daySubject(sessionId)]),
  ])
  const memberships = useMemberships(groupId)
  const attendances = useAttendances(sessionId ?? noSession)

  return useMemo(() => {
    const members = new Map(memberships.map((row) => [row.playerId, row]))
    const here = new Set(
      attendances.filter((row) => row.answer === 'in').map((row) => row.playerId),
    )
    const all = new Map<PlayerId, Candidate>()
    for (const id of new Set([...here, ...members.keys()])) {
      const player = players.get(id)
      if (!player) continue
      const membership = members.get(id)
      all.set(id, {
        player,
        name: displayName(player),
        score: shownScore(insights.ratings.get(id)),
        attributes: membership?.attributes ?? unrated,
        record: insights.records.get(id),
        membership,
        here: here.has(id),
      })
    }
    return new Map([...all].sort(([, x], [, y]) => x.name.localeCompare(y.name, intl.locale)))
  }, [memberships, attendances, players, insights, intl])
}
