import {
  displayName,
  fitsRole,
  initials,
  isPlayerCall,
  type NetworkCard,
  type OpenCall,
  type Player,
  type PlayerAvailability,
  type PlayerId,
} from '@repo/domain'
import { Check, Minus, X } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { ApplicantActions, InviteButton } from './applicant-actions'
import { ago, weekdaysText } from './words'

/** One of the organizer's calls, with the headline the screen already worded. */
export type ManagedCall = { call: OpenCall; title: string }

export type Person = {
  player: Player
  /** `undefined` for a minor, who is never shown. */
  card: NetworkCard
  post: PlayerAvailability | undefined
}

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
  const [only] = people
  if (only !== undefined && people.length === 1) {
    return <OnePlayer person={only} calls={calls} now={now} />
  }
  return <Comparison people={people} calls={calls} onRemove={onRemove} />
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
  const { player, card, post } = person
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
        <Avatar initials={initials(displayName(player))} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold">{displayName(player)}</p>
          <p className="text-sm text-text-muted">
            <Positions card={card} />
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        <Tile label={intl.formatMessage({ id: 'discover.card.days' })} value={String(card.days)} />
        <Tile
          label={intl.formatMessage({ id: 'discover.card.reliability' })}
          value={<Reliability card={card} />}
        />
        <Tile
          label={intl.formatMessage({ id: 'discover.card.groups' })}
          value={String(card.groups)}
        />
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

      {post === undefined ? null : <Post post={post} now={now} />}

      {theirs.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="discover.card.yourCalls" />
          </h3>
          <ul className="divide-y divide-border">
            {theirs.map(({ call, title }) => (
              <li key={call.id} className="flex min-h-14 flex-wrap items-center gap-2 py-2">
                <span className="min-w-0 flex-1 text-sm font-semibold">{title}</span>
                <ApplicantActions call={call} playerId={player.id} />
              </li>
            ))}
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

function Positions({ card }: { card: NetworkCard }) {
  return (
    <>
      <FormattedMessage id={`position.${card.position}`} />
      {card.otherPositions.map((position) => (
        <span key={position}>
          {dot}
          <FormattedMessage id={`position.${position}`} />
        </span>
      ))}
      {card.foot === undefined ? null : (
        <>
          {dot}
          <FormattedMessage id="discover.card.foot" values={{ foot: card.foot }} />
        </>
      )}
    </>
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

/** "qui., sáb. · noite · Laranjeiras" */
export function PostWhen({ post }: { post: PlayerAvailability }) {
  const intl = useIntl()
  return (
    <>
      <span className="first-letter:uppercase">{weekdaysText(intl, post.weekdays)}</span>
      {dot}
      {intl.formatList(
        post.periods.map((period) => intl.formatMessage({ id: `discover.period.${period}` })),
        { type: 'conjunction' },
      )}
      {dot}
      {post.area}
    </>
  )
}

/** Side by side: one column per person, the same facts on every row. */
function Comparison({
  people,
  calls,
  onRemove,
}: {
  people: readonly Person[]
  calls: readonly ManagedCall[]
  onRemove: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  /** The top of a number, or `undefined` when everyone has the same: then nobody stands out. */
  function topOf(values: number[]): number | undefined {
    const top = Math.max(...values)
    return values.every((value) => value === top) ? undefined : top
  }
  const most = {
    days: topOf(people.map((person) => person.card.days)),
    reliability: topOf(people.map((person) => person.card.reliability ?? -1)),
    groups: topOf(people.map((person) => person.card.groups)),
  }
  function best(value: number, top: number | undefined) {
    return value === top
  }
  const rows: { id: string; label: string; cell: (person: Person) => ReactNode }[] = [
    {
      id: 'position',
      label: intl.formatMessage({ id: 'discover.compare.position' }),
      cell: (person) => <Positions card={person.card} />,
    },
    {
      id: 'days',
      label: intl.formatMessage({ id: 'discover.card.days' }),
      cell: (person) => <Best on={best(person.card.days, most.days)}>{person.card.days}</Best>,
    },
    {
      id: 'reliability',
      label: intl.formatMessage({ id: 'discover.card.reliability' }),
      cell: (person) => (
        <Best on={best(person.card.reliability ?? -1, most.reliability)}>
          <Reliability card={person.card} />
        </Best>
      ),
    },
    {
      id: 'groups',
      label: intl.formatMessage({ id: 'discover.card.groups' }),
      cell: (person) => (
        <Best on={best(person.card.groups, most.groups)}>{person.card.groups}</Best>
      ),
    },
    {
      id: 'phone',
      label: intl.formatMessage({ id: 'discover.card.phone' }),
      cell: (person) => <YesNo ok={person.card.phone} />,
    },
    {
      id: 'identity',
      label: intl.formatMessage({ id: 'discover.card.identity' }),
      cell: (person) => <YesNo ok={person.card.identity} />,
    },
    {
      id: 'vouches',
      label: intl.formatMessage({ id: 'discover.compare.vouches' }),
      cell: (person) => person.card.vouches,
    },
    {
      id: 'free',
      label: intl.formatMessage({ id: 'discover.compare.free' }),
      cell: (person) =>
        person.post === undefined ? (
          unknownValue
        ) : (
          <span className="font-normal">
            <PostWhen post={person.post} />
          </span>
        ),
    },
  ]

  return (
    <div className="scroll-thin -mx-4 overflow-x-auto px-4" data-testid="player-compare">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">
          <FormattedMessage id="discover.compare.caption" />
        </caption>
        <thead>
          <tr>
            <td />
            {people.map((person) => (
              <th key={person.player.id} scope="col" className="min-w-32 px-2 pb-3 align-top">
                <div className="flex flex-col items-center gap-1 text-center">
                  <Avatar initials={initials(displayName(person.player))} />
                  <span className="font-semibold">{displayName(person.player)}</span>
                  <IconButton
                    label={intl.formatMessage(
                      { id: 'discover.compare.remove' },
                      { name: displayName(person.player) },
                    )}
                    className="size-9"
                    onClick={() => {
                      onRemove(person.player.id)
                    }}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </IconButton>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border">
              <th scope="row" className="py-2 pr-2 text-left font-normal text-text-muted">
                {row.label}
              </th>
              {people.map((person) => (
                <td key={person.player.id} className="px-2 py-2 text-center font-semibold">
                  {row.cell(person)}
                </td>
              ))}
            </tr>
          ))}
          {calls.map(({ call, title }) =>
            people.some((person) =>
              call.applications.some((row) => row.playerId === person.player.id),
            ) ? (
              <tr key={call.id} className="border-t border-border">
                <th scope="row" className="py-2 pr-2 text-left font-normal text-text-muted">
                  {title}
                </th>
                {people.map((person) => (
                  <td key={person.player.id} className="px-2 py-2">
                    <div className="flex justify-center">
                      <ApplicantActions call={call} playerId={person.player.id} stacked />
                    </div>
                  </td>
                ))}
              </tr>
            ) : null,
          )}
        </tbody>
      </table>
    </div>
  )
}

function Best({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className={cn(on && 'rounded-md bg-surface-muted px-1.5')}>
      {children}
      {on ? (
        <span className="sr-only">
          <FormattedMessage id="discover.compare.best" />
        </span>
      ) : null}
    </span>
  )
}

function YesNo({ ok }: { ok: boolean }) {
  return ok ? (
    <span className="inline-flex justify-center">
      <Check aria-hidden="true" className="size-4 text-positive" />
      <span className="sr-only">
        <FormattedMessage id="discover.card.yes" />
      </span>
    </span>
  ) : (
    <span className="inline-flex justify-center">
      <X aria-hidden="true" className="size-4 text-text-muted" />
      <span className="sr-only">
        <FormattedMessage id="discover.card.no" />
      </span>
    </span>
  )
}
