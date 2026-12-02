import {
  agreedPrice,
  displayName,
  fitsRole,
  isPlayerCall,
  type NetworkCard,
  type PlayerAvailability,
  type PlayerId,
} from '@repo/domain'
import { Check, Minus, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useContacts } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { ApplicantActions, InviteButton } from '../../-shared/hiring/applicant-actions'
import {
  CandidateTable,
  Positions,
  PostWhen,
  type Candidate,
  type ManagedCall,
} from '../../-shared/hiring/candidate-table'
import { ContactLinks } from '../../-shared/hiring/contact-links'
import { ago } from './words'
import { PlayerAvatar } from '../../-shared/player-avatar'

export { PostWhen, type ManagedCall }

export type Person = Candidate & { post: PlayerAvailability | undefined }

/*
 * Someone who asked to play, or said they are free, as the network sees them:
 * how they play and the facts a policy reads. Never another group's
 * attributes, ratings, ties or money. Several are compared side by side.
 */
export function PlayerDetails({
  people,
  calls,
  now,
  onRemove,
}: {
  people: readonly Person[]
  calls: readonly ManagedCall[]
  now: string
  onRemove: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  const [only] = people
  if (only !== undefined && people.length === 1) {
    return <OnePlayer person={only} calls={calls} now={now} />
  }
  return (
    <CandidateTable
      people={people}
      calls={calls}
      onRemove={onRemove}
      caption={intl.formatMessage({ id: 'discover.compare.caption' })}
    />
  )
}

function OnePlayer({
  person,
  calls,
  now,
}: {
  person: Person
  calls: readonly ManagedCall[]
  now: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const { player, card, post } = person
  const ids = useMemo(() => [player.id], [player.id])
  const contact = useContacts(ids).get(player.id) ?? []
  const theirs = calls.filter(({ call }) =>
    call.applications.some((row) => row.playerId === player.id),
  )
  /* Calls they could be asked to: open, for players, in a role they play, not yet asked. */
  const invitable =
    post === undefined
      ? []
      : calls.filter(
          ({ call }) =>
            isPlayerCall(call) &&
            call.status === 'open' &&
            fitsRole(post.role, call.role) &&
            !call.applications.some((row) => row.playerId === player.id),
        )

  return (
    <div className="flex flex-col gap-5" data-testid={`player-details-${player.id}`}>
      <div className="flex items-center gap-4">
        <PlayerAvatar player={player} size="lg" testId="player-photo" />
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold">{displayName(player)}</p>
          <p className="text-sm text-text-muted">
            <Positions card={card} />
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 @md:grid-cols-4">
        <Tile label={intl.formatMessage({ id: 'discover.card.days' })} value={String(card.days)} />
        <Tile
          label={intl.formatMessage({ id: 'discover.card.reliability' })}
          value={<Reliability card={card} />}
        />
        <Tile
          label={intl.formatMessage({ id: 'discover.card.groups' })}
          value={String(card.groups)}
        />
        <Tile label={intl.formatMessage({ id: 'hire.card.hired' })} value={String(card.booked)} />
      </dl>

      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="discover.card.trust" />
        </h3>
        <ul className="flex flex-col gap-1.5 text-sm">
          <Signal ok={card.phone} id="discover.card.phone" />
          <Signal ok={card.identity} id="discover.card.identity" />
          <li className="flex items-center gap-2">
            {card.vouches > 0 ? (
              <Check aria-hidden="true" className="size-4 text-positive" />
            ) : (
              <Minus aria-hidden="true" className="size-4 text-text-muted" />
            )}
            <FormattedMessage id="discover.card.vouches" values={{ count: card.vouches }} />
          </li>
        </ul>
      </section>

      {contact.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="contact.title" />
          </h3>
          <ContactLinks links={contact} />
        </section>
      )}

      {post === undefined ? null : <Post post={post} now={now} />}

      {theirs.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="discover.card.yourCalls" />
          </h3>
          <ul className="divide-y divide-border">
            {theirs.map(({ call, title }) => {
              const application =
                call.kind === 'session'
                  ? call.applications.find((row) => row.playerId === player.id)
                  : undefined
              const price =
                call.kind === 'session' && application !== undefined
                  ? agreedPrice(call, application)
                  : undefined
              return (
                <li key={call.id} className="flex min-h-14 flex-wrap items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    {title}
                    {price === undefined ? null : (
                      <span className="block font-normal text-text-muted">
                        <FormattedMessage
                          id={
                            application?.asks === undefined ? 'hire.price.offer' : 'hire.price.asks'
                          }
                          values={{ price: format.money(price) }}
                        />
                      </span>
                    )}
                  </span>
                  <ApplicantActions call={call} playerId={player.id} />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {invitable.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="discover.invite.title" />
          </h3>
          <div className="flex flex-wrap gap-2">
            {invitable.map(({ call, title }) => (
              <InviteButton key={call.id} call={call} playerId={player.id} label={title} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-border p-3">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
    </div>
  )
}

function Signal({ ok, id }: { ok: boolean; id: 'discover.card.phone' | 'discover.card.identity' }) {
  return (
    <li className="flex items-center gap-2">
      {ok ? (
        <Check aria-hidden="true" className="size-4 text-positive" />
      ) : (
        <X aria-hidden="true" className="size-4 text-text-muted" />
      )}
      <FormattedMessage id={id} />
      <span className="sr-only">
        <FormattedMessage id={ok ? 'discover.card.yes' : 'discover.card.no'} />
      </span>
    </li>
  )
}

function Reliability({ card }: { card: NetworkCard }) {
  const format = useFormat()
  return <>{card.reliability === null ? unknownValue : format.percent(card.reliability)}</>
}

/** What they posted: when and where they can play. */
export function Post({ post, now }: { post: PlayerAvailability; now: string }) {
  const intl = useIntl()
  return (
    <section className="flex flex-col gap-1 rounded-xl border border-border p-3">
      <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="discover.post.kicker" />
        {dot}
        {ago(intl, post.postedAt, now)}
      </p>
      <p className="font-semibold">
        <FormattedMessage id={`discover.post.role.${post.role}`} />
      </p>
      <p className="text-sm">
        <PostWhen post={post} />
      </p>
      {post.note === undefined ? null : <p className="text-sm text-text-muted">{post.note}</p>}
    </section>
  )
}
