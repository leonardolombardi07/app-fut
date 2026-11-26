import { SessionId, displayName, type Attributes, type GroupId, type PlayerId } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { useAttendances, useMemberships, usePlayers, type GroupInsights } from '@/lib/data'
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
  insights: GroupInsights,
  sessionId?: SessionId,
): ReadonlyMap<PlayerId, Candidate> {
  const intl = useIntl()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const attendances = useAttendances(sessionId ?? noSession)

  return useMemo(() => {
    const attributes = new Map(memberships.map((row) => [row.playerId, row.attributes]))
    const here = new Set(
      attendances.filter((row) => row.answer === 'in').map((row) => row.playerId),
    )
    const all = new Map<PlayerId, Candidate>()
    for (const id of new Set([...here, ...attributes.keys()])) {
      const player = players.get(id)
      if (!player) continue
      all.set(id, {
        player,
        name: displayName(player),
        score: shownScore(insights.ratings.get(id)),
        attributes: attributes.get(id) ?? unrated,
        record: insights.records.get(id),
        here: here.has(id),
      })
    }
    return new Map([...all].sort(([, x], [, y]) => x.name.localeCompare(y.name, intl.locale)))
  }, [memberships, attendances, players, insights, intl.locale])
}
