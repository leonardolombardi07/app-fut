import { displayName, type PlayerId, type Session } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { coreSubject, daySubject, useContacts, usePlayers } from '@/lib/data'
import { Section } from '../../../../-shared/screen'
import { ContactLinks } from '../../../../-shared/hiring/contact-links'
import {
  OfferFacts,
  OrganizerContact,
  useHiringRecord,
  type HiringRecord,
} from '../../../../-shared/hiring/offer-facts'
import { MyApplication, OfferAnswer } from '../../../../-shared/hiring/offer-answer'
import { type KeeperCall } from '../../-shared/use-keeper-calls'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../-shared/player-peek'

/** For whoever may not manage the offer: the keeper sees their answer, the group who is booked. */
export function KeeperView({
  session,
  calls,
  viewerId,
}: {
  session: Session
  calls: readonly KeeperCall[]
  viewerId: PlayerId
}) {
  const record = useHiringRecord(session.id, calls)
  return (
    <KeeperJob
      calls={calls}
      viewerId={viewerId}
      playersPerTeam={session.playersPerTeam}
      record={record}
      booked={<Booked session={session} calls={calls} />}
    />
  )
}

/**
 * The same blocks in the same order for a member and for a keeper hired from
 * outside the group, who reads the pelada by query (`callSessions`): only
 * what is said about who is booked differs.
 */
export function KeeperJob({
  calls,
  viewerId,
  playersPerTeam,
  record,
  booked,
}: {
  calls: readonly KeeperCall[]
  viewerId: PlayerId
  playersPerTeam: number
  record: HiringRecord
  booked: ReactNode
}) {
  const intl = useIntl()
  const mine = calls.flatMap((call) => {
    const application = call.applications.find((row) => row.playerId === viewerId)
    return application === undefined ? [] : [{ call, application }]
  })

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-10">
      <div className="flex min-w-0 flex-col gap-4">
        {mine.map(({ call, application }) => (
          <Card key={call.id} className="flex flex-col gap-4">
            <OfferFacts call={call} playersPerTeam={playersPerTeam} record={record} />
            {application.status === 'invited' ? (
              <OfferAnswer call={call} invited />
            ) : (
              <MyApplication call={call} application={application} />
            )}
            {application.status === 'accepted' ? <OrganizerContact callId={call.id} /> : null}
          </Card>
        ))}
        <Section title={intl.formatMessage({ id: 'hire.booked.title' })}>{booked}</Section>
      </div>
      {mine.length === 0 ? null : (
        <Link
          to="/app/goleiro"
          className={buttonClass({ variant: 'secondary' })}
          data-testid="keeper-agenda-link"
        >
          <FormattedMessage id="hire.page.agenda" />
        </Link>
      )}
    </div>
  )
}

/** Who the group booked, with how each lets this person reach them. */
function Booked({ session, calls }: { session: Session; calls: readonly KeeperCall[] }) {
  const intl = useIntl()
  const players = usePlayers([daySubject(session.id), coreSubject(session.groupId)])
  const booked = calls.flatMap((call) =>
    call.applications.filter((row) => row.status === 'accepted').map((row) => row.playerId),
  )
  const contacts = useContacts(booked)
  if (booked.length === 0)
    return <EmptyState title={intl.formatMessage({ id: 'hire.card.none' })} />
  return (
    <Card className="flex flex-col divide-y divide-border py-1">
      {booked.map((id) => {
        const player = players.get(id)
        if (!player) return null
        return (
          <div key={id} className="flex flex-col gap-2 py-3">
            <div className="flex items-center gap-3">
              <PlayerAvatar player={player} />
              <PlayerLink
                playerId={player.id}
                className="block min-w-0 flex-1 truncate font-semibold underline-offset-4 hover:underline"
              >
                {displayName(player)}
              </PlayerLink>
            </div>
            <ContactLinks links={contacts.get(id) ?? []} />
          </div>
        )
      })}
    </Card>
  )
}
