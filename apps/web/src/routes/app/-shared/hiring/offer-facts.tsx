import {
  agreedPrice,
  displayName,
  type GroupId,
  type OpenCall,
  type PlayerId,
  type Session,
} from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useAllSessions, useContacts, useMemberships, useOpenCalls, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { ContactLinks } from './contact-links'

type SessionCall = Extract<OpenCall, { kind: 'session' }>

/** A fact and its value, in a two-column list. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

/**
 * What a goalkeeper weighs before saying yes: the pay, the team size, and the
 * group's record as the network may know it (days played, keepers hired
 * before). Never who plays, their ratings or the group's money.
 */
export function OfferFacts({ call, session }: { call: SessionCall; session: Session }) {
  const intl = useIntl()
  const format = useFormat()
  const sessions = useAllSessions()
  const calls = useOpenCalls()
  const record = useMemo(() => {
    const finished = new Set(
      sessions
        .filter((row) => row.groupId === call.groupId && row.status === 'finished')
        .map((row) => row.id),
    )
    const hired = calls.reduce(
      (sum, row) =>
        row.kind === 'session' && row.groupId === call.groupId && finished.has(row.sessionId)
          ? sum + row.applications.filter((application) => application.status === 'accepted').length
          : sum,
      0,
    )
    return { days: finished.size, hired }
  }, [sessions, calls, call.groupId])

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
        <FormattedMessage id="hub.size" values={{ size: session.playersPerTeam }} />
      </Fact>
      <Fact label={intl.formatMessage({ id: 'hire.facts.groupDays' })}>{record.days}</Fact>
      <Fact label={intl.formatMessage({ id: 'hire.facts.groupHired' })}>{record.hired}</Fact>
    </dl>
  )
}

/** How a booked player reaches who runs the group, as far as each organizer shares it. */
export function OrganizerContact({ groupId }: { groupId: GroupId }) {
  const memberships = useMemberships(groupId)
  const players = usePlayers()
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

/** What the call pays this person, as a line: the offer, or their own price. */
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
