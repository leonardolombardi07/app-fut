import {
  agreedPrice,
  displayName,
  takesPrice,
  type NetworkFacts,
  type OpenCall,
  type Player,
  type PlayerAvailability,
  type PlayerId,
} from '@repo/domain'
import { Check, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { prototypeEnabled, useContacts, type FreePlayer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { identityShown } from '@/lib/unfinished'
import { ApplicantActions } from './applicant-actions'
import { ContactLinks } from './contact-links'
import { PlayerAvatar } from '../player-avatar'

/** What a row and the table show of a person: their names and face, nothing of their groups. */
export type CandidateFace = Pick<
  Player,
  'id' | 'firstName' | 'lastName' | 'nickname' | 'ageBand' | 'adultFrom' | 'photo'
>

/** A free player's face as `freePlayers` sends it: adults only, so no age to check. */
export function faceOfFree({ player }: FreePlayer): CandidateFace {
  return {
    id: player.playerId,
    firstName: player.firstName,
    ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
    ...(player.nickname === undefined ? {} : { nickname: player.nickname }),
    ...(player.photo === undefined ? {} : { photo: player.photo }),
    ageBand: 'adult',
  }
}

export type Candidate = {
  player: CandidateFace
  card: NetworkFacts
  post?: PlayerAvailability | undefined
}

export type ManagedCall = { call: OpenCall; title: string }

/* Never another group's attributes, ratings, ties or money. */
export function CandidateTable({
  people,
  calls,
  onRemove,
  caption,
}: {
  people: readonly Candidate[]
  calls: readonly ManagedCall[]
  /** Absent where the list is fixed. */
  onRemove?: (playerId: PlayerId) => void
  caption: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const ids = useMemo(() => people.map((person) => person.player.id), [people])
  const contacts = useContacts(ids)

  /** `undefined` when everyone has the same: then nobody stands out. */
  function topOf(values: number[]): number | undefined {
    const top = Math.max(...values)
    return values.every((value) => value === top) ? undefined : top
  }
  const most = {
    days: topOf(people.map((person) => person.card.days)),
    booked: topOf(people.map((person) => person.card.booked)),
    reliability: topOf(people.map((person) => person.card.reliability ?? -1)),
    groups: topOf(people.map((person) => person.card.groups)),
  }
  const priced = calls.filter(({ call }) => takesPrice(call))

  const rows: { id: string; label: string; cell: (person: Candidate) => ReactNode }[] = [
    {
      id: 'position',
      label: intl.formatMessage({ id: 'discover.compare.position' }),
      cell: (person) => <Positions card={person.card} />,
    },
    {
      id: 'days',
      label: intl.formatMessage({ id: 'discover.card.days' }),
      cell: (person) => <Best on={person.card.days === most.days}>{person.card.days}</Best>,
    },
    {
      id: 'booked',
      label: intl.formatMessage({ id: 'hire.card.hired' }),
      cell: (person) => <Best on={person.card.booked === most.booked}>{person.card.booked}</Best>,
    },
    {
      id: 'reliability',
      label: intl.formatMessage({ id: 'discover.card.reliability' }),
      cell: (person) => (
        <Best on={(person.card.reliability ?? -1) === most.reliability}>
          {person.card.reliability === null
            ? unknownValue
            : format.percent(person.card.reliability)}
        </Best>
      ),
    },
    {
      id: 'groups',
      label: intl.formatMessage({ id: 'discover.card.groups' }),
      cell: (person) => <Best on={person.card.groups === most.groups}>{person.card.groups}</Best>,
    },
    {
      id: 'phone',
      label: intl.formatMessage({
        /* Where sign-in is real, what was confirmed is the account, not a phone. */
        id: prototypeEnabled ? 'discover.card.phone' : 'discover.card.account',
      }),
      cell: (person) => <YesNo ok={person.card.phone} />,
    },
    ...(identityShown
      ? [
          {
            id: 'identity',
            label: intl.formatMessage({ id: 'discover.card.identity' }),
            cell: (person: Candidate) => <YesNo ok={person.card.identity} />,
          },
        ]
      : []),
    {
      id: 'vouches',
      label: intl.formatMessage({ id: 'discover.compare.vouches' }),
      cell: (person) => person.card.vouches,
    },
    ...priced.map(({ call, title }) => ({
      id: `price-${call.id}`,
      label:
        priced.length === 1
          ? intl.formatMessage({ id: 'hire.compare.price' })
          : intl.formatMessage({ id: 'hire.compare.priceFor' }, { call: title }),
      cell: (person: Candidate) => <Price call={call} playerId={person.player.id} />,
    })),
    {
      id: 'contact',
      label: intl.formatMessage({ id: 'contact.title' }),
      cell: (person) => {
        const links = contacts.get(person.player.id) ?? []
        return links.length === 0 ? (
          <span className="font-normal text-text-muted">
            <FormattedMessage id="contact.none" />
          </span>
        ) : (
          <ContactLinks links={links} layout="stack" />
        )
      },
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
    <div className="scroll-thin relative -mx-4 overflow-x-auto px-4" data-testid="player-compare">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <td className="sticky left-0 bg-surface" />
            {people.map((person) => (
              <th key={person.player.id} scope="col" className="min-w-36 px-2 pb-3 align-top">
                <div className="flex flex-col items-center gap-1 text-center">
                  <PlayerAvatar player={person.player} />
                  <span className="font-semibold">{displayName(person.player)}</span>
                  {onRemove === undefined ? null : (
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
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border">
              <th
                scope="row"
                className="sticky left-0 bg-surface py-2 pr-2 text-left font-normal text-text-muted"
              >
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
                <th
                  scope="row"
                  className="sticky left-0 bg-surface py-2 pr-2 text-left font-normal text-text-muted"
                >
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

function Price({ call, playerId }: { call: OpenCall; playerId: PlayerId }) {
  const format = useFormat()
  if (call.kind !== 'session') return <>{unknownValue}</>
  const application = call.applications.find((row) => row.playerId === playerId)
  if (application === undefined) return <>{unknownValue}</>
  const price = agreedPrice(call, application)
  if (price === undefined) return <FormattedMessage id="hire.price.free" />
  return application.asks === undefined ? (
    <>{format.money(price)}</>
  ) : (
    <span className="rounded-md bg-surface-muted px-1.5">
      <FormattedMessage id="hire.price.asks" values={{ price: format.money(price) }} />
    </span>
  )
}

export function Positions({ card }: { card: NetworkFacts }) {
  return (
    <>
      <FormattedMessage id={`position.${card.position ?? 'none'}`} />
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

/* A Sunday at noon UTC: adding days to it names every weekday in the locale's words. */
const aSunday = Date.UTC(2026, 10, 22, 12)
const dayMs = 24 * 60 * 60_000

export function weekdaysText(intl: ReturnType<typeof useIntl>, weekdays: readonly number[]) {
  return intl.formatList(
    weekdays.map((weekday) =>
      intl.formatDate(aSunday + weekday * dayMs, { weekday: 'short', timeZone: 'UTC' }),
    ),
    { type: 'unit', style: 'narrow' },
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
  return (
    <span className="inline-flex justify-center">
      {ok ? (
        <Check aria-hidden="true" className="size-4 text-positive" />
      ) : (
        <X aria-hidden="true" className="size-4 text-text-muted" />
      )}
      <span className="sr-only">
        <FormattedMessage id={ok ? 'discover.card.yes' : 'discover.card.no'} />
      </span>
    </span>
  )
}
