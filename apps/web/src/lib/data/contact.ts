import { type ContactLink, type PlayerId } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'
import { useViewer } from './viewer'

/** The most ids one `contacts` question takes (the contract's limit). */
const perQuestion = 100

/**
 * How the viewer may reach these players, and themselves: answered by the
 * API (`contacts`), which applies the contact rule over every group's rows,
 * since the device holds neither other groups' members nor the bookings
 * that open a contact (architecture.md section 10, "Contact"). Someone who
 * shows the viewer nothing is absent. Waits for its answers.
 */
export function useContacts(playerIds: readonly PlayerId[]): ReadonlyMap<PlayerId, ContactLink[]> {
  const viewerId = useViewer().playerId
  const inputs = useMemo(() => {
    const ids = [...new Set([viewerId, ...playerIds])].sort()
    const asked: { playerIds: PlayerId[] }[] = []
    for (let at = 0; at < ids.length; at += perQuestion) {
      asked.push({ playerIds: ids.slice(at, at + perQuestion) })
    }
    return asked
  }, [viewerId, playerIds])
  const answers = useNamedQueries('contactsOnPage', inputs)
  return useMemo(
    () =>
      new Map(
        answers.flatMap((answer) =>
          answer.contacts.map((row): [PlayerId, ContactLink[]] => [row.playerId, row.links]),
        ),
      ),
    [answers],
  )
}
