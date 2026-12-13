import {
  agreedPrice,
  displayName,
  type GroupId,
  type OpenCall,
  type SessionId,
  type OpenCallId,
  type PlayerId,
} from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import {
  coreSubject,
  useCallSessions,
  useContacts,
  useKeeperJob,
  useMemberships,
  usePlayers,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { ContactLinks } from './contact-links'

type SessionCall = Extract<OpenCall, { kind: 'session' }>

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

/** The group's record on the app: peladas it finished, and the people it hired for them. */
export type HiringRecord = { groupDays: number; groupHired: number }

const noRecord: HiringRecord = { groupDays: 0, groupHired: 0 }

/**
 * The group's record as its calls carry it (`callSessions`), the same answer
 * an outsider deciding reads. Without a call there is no offer to show it on.
 */
export function useHiringRecord(sessionId: SessionId, calls: readonly SessionCall[]): HiringRecord {
  const served = useCallSessions(calls).get(sessionId)
  return useMemo(
    () =>
      served === undefined
        ? noRecord
        : { groupDays: served.groupDays, groupHired: served.groupHired },
    [served],
  )
}

/** Never who plays, their ratings or the group's money. */
export function OfferFacts({
  call,
  playersPerTeam,
  record,
}: {
  call: SessionCall
  playersPerTeam: number
  record: HiringRecord
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <dl data-testid="offer-facts">
      <Fact label={intl.formatMessage({ id: 'hire.facts.pays' })}>
        {call.pays === undefined ? (
          <FormattedMessage id="hire.price.free" />
        ) : (
          format.money(call.pays)
        )}
      </Fact>
      <Fact label={intl.formatMessage({ id: 'hire.facts.format' })}>
        <FormattedMessage id="hub.size" values={{ size: playersPerTeam }} />
      </Fact>
      <Fact label={intl.formatMessage({ id: 'hire.facts.groupDays' })}>{record.groupDays}</Fact>
      <Fact label={intl.formatMessage({ id: 'hire.facts.groupHired' })}>{record.groupHired}</Fact>
    </dl>
  )
}

/** How a booked player reaches who runs the group, as far as each organizer shares it. */
/**
 * Who runs the day, for someone hired through a pelada's call: every organizer
 * by name, with what their own contact settings show this person (`keeperJob`).
 */
export function OrganizerContact({ callId }: { callId: OpenCallId }) {
  const job = useKeeperJob(callId)
  const organizers = job.state === 'booked' ? job.organizers : []
  return (
    <section className="flex flex-col gap-2" data-testid="organizer-contact">
      <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="hire.organizer.title" />
      </h3>
      {organizers.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="hire.organizer.none" />
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {organizers.map(({ name, contact }, index) => (
            /* Names alone, no ids: two organizers may share a name, so the place is in the key. */
            <li key={`${String(index)}:${name}`} className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{name}</span>
              {contact.length === 0 ? (
                <span className="text-sm text-text-muted">
                  <FormattedMessage id="hire.organizer.noContact" />
                </span>
              ) : (
                <ContactLinks links={contact} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** A championship team's organizers, from the lists: what a member of its group reads. */
export function TeamOrganizerContact({ groupId }: { groupId: GroupId }) {
  const memberships = useMemberships(groupId)
  const players = usePlayers([coreSubject(groupId)])
  const admins = useMemo(
    () => memberships.filter((row) => row.role === 'admin').map((row) => row.playerId),
    [memberships],
  )
  const contacts = useContacts(admins)
  const reachable = admins.flatMap((id: PlayerId) => {
    const player = players.get(id)
    const links = contacts.get(id) ?? []
    return player === undefined || links.length === 0 ? [] : [{ player, links }]
  })
  return (
    <section className="flex flex-col gap-2" data-testid="organizer-contact">
      <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="hire.organizer.title" />
      </h3>
      {reachable.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="hire.organizer.none" />
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {reachable.map(({ player, links }) => (
            <li key={player.id} className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{displayName(player)}</span>
              <ContactLinks links={links} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function PriceLine({ call, playerId }: { call: SessionCall; playerId: PlayerId }) {
  const format = useFormat()
  const application = call.applications.find((row) => row.playerId === playerId)
  if (application === undefined) return null
  const price = agreedPrice(call, application)
  if (price === undefined) return <FormattedMessage id="hire.price.free" />
  return (
    <FormattedMessage
      id={application.asks === undefined ? 'hire.price.offer' : 'hire.price.asks'}
      values={{ price: format.money(price) }}
    />
  )
}
