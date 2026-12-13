import { shownAsSent, type Person, type Player } from '@repo/domain'
import { inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { useSubjectRows } from './subjects/rows'

/*
 * A Player as every screen shows it (`shownAsSent`, person-player.md section
 * 2.4): a linked Player wears its Person's names and face, and the group's
 * own values over the Person's how-they-play (what the group calls them, the
 * positions the balancer reads). A subject carries Players as stored and
 * their People beside them (a group's core names its members' People), so
 * the shown value is made here, where both are held: a renamed Person reaches
 * every Player of theirs as the Person's own row moves. Commands read the
 * rows as stored, never this.
 */

const noPeople: Person[] = []

/** These Players as shown, in the same order; a Person not held leaves its Player as stored. */
export function useShown(players: readonly Player[]): Player[] {
  const people = useSubjectRows('people')
  const ids = useMemo(
    () => [
      ...new Set(
        players.flatMap((player) => (player.personId === undefined ? [] : [player.personId])),
      ),
    ],
    [players],
  )
  const found = useLiveQuery((q) =>
    people === undefined || ids.length === 0
      ? undefined
      : q.from({ row: people }).where(({ row }) => inArray(row.id, ids)),
  ).data
  return useMemo(() => {
    const byId = new Map((found ?? noPeople).map((person) => [person.id, person]))
    return players.map((player) =>
      player.personId === undefined ? player : shownAsSent(player, byId.get(player.personId)),
    )
  }, [players, found])
}
