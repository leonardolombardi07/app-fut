import {
  agreedPrice,
  calendarDay,
  displayName,
  parseCentavos,
  spotsLeft,
  type Centavos,
  type EntryRule,
  PlayerId,
  type Session,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { Suspense, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { TextArea, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import {
  closeCall,
  openCall,
  recordKeeperPayment,
  useContacts,
  useDayLedger,
  useNetworkCards,
  useNow,
  useFreePlayers,
  useFreePlayersById,
  usePlayersIn,
  useStanding,
  prototypeEnabled,
  useViewer,
  withdrawApplication,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { identityShown } from '@/lib/unfinished'
import { Section } from '../../../../-shared/screen'
import { InviteButton } from '../../../../-shared/hiring/applicant-actions'
import {
  CandidateTable,
  faceOfFree,
  PostWhen,
  type Candidate,
} from '../../../../-shared/hiring/candidate-table'
import { ContactLinks } from '../../../../-shared/hiring/contact-links'
import { PriceLine } from '../../../../-shared/hiring/offer-facts'
import { type KeeperCall } from '../../-shared/use-keeper-calls'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../-shared/player-peek'

/*
 * Who may ask for a spot. The same choices, words and gates as Descobrir's
 * sheet (`open-call-sheet.tsx`): change both together.
 */

/** From lightest to strictest. */
const callPolicies = {
  open: { kind: 'open' },
  phone: { kind: 'signal', signal: 'phone' },
  reliable: {
    kind: 'all',
    rules: [
      { kind: 'signal', signal: 'phone' },
      { kind: 'minReliability', percent: 85 },
    ],
  },
  identity: { kind: 'signal', signal: 'identity' },
} as const satisfies Record<string, EntryRule>
type CallPolicyKey = keyof typeof callPolicies

/** Identity is offered only where the area is shown: nobody can be verified elsewhere. */
const callPolicyKeys: readonly CallPolicyKey[] = identityShown
  ? ['open', 'phone', 'reliable', 'identity']
  : ['open', 'phone', 'reliable']

/** Where sign-in is real, the phone signal is an account. */
const callPolicyLabel: Record<CallPolicyKey, MessageKey> = {
  open: 'discover.open.policy.open',
  phone: prototypeEnabled ? 'discover.open.policy.phone' : 'discover.open.policy.account',
  reliable: prototypeEnabled
    ? 'discover.open.policy.reliable'
    : 'discover.open.policy.reliable.account',
  identity: 'discover.open.policy.identity',
}

/**
 * Whether a stored rule asks for identity that nothing else can stand in for,
 * where verification is hidden. The same answer as `asksHiddenIdentity` in
 * `-shared/shown-policy.ts`, kept here so this screen preloads no new chunk.
 */
function asksHiddenIdentity(rule: EntryRule): boolean {
  if (identityShown) return false
  switch (rule.kind) {
    case 'signal':
      return rule.signal === 'identity'
    case 'all':
      return rule.rules.some(asksHiddenIdentity)
    case 'any': {
      const rest = rule.rules.filter(
        (inner) => !(inner.kind === 'signal' && inner.signal === 'identity'),
      )
      return rest.length === 0 || rest.some(asksHiddenIdentity)
    }
    case 'open':
    case 'minGames':
    case 'minReliability':
    case 'noDebt':
      return false
  }
}

export function Hiring({ session, calls }: { session: Session; calls: readonly KeeperCall[] }) {
  const intl = useIntl()
  const live = calls.filter((call) => call.status !== 'closed')
  const at = useNow()
  const ahead = session.status === 'scheduled' && session.startsAt > at
  const [current] = live

  /* A closed offer may still hold a booked keeper: they stay on the page with pay and cancel. */
  if (current === undefined) {
    return (
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4">
          <Booked session={session} calls={calls} />
          {ahead ? (
            <OpenOffer session={session} />
          ) : (
            <EmptyState title={intl.formatMessage({ id: 'hire.page.past' })} />
          )}
        </div>
        {ahead ? <FreeKeepers session={session} call={undefined} /> : null}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3 xl:gap-10">
      <div className="flex min-w-0 flex-col gap-4">
        {live.map((call) => (
          <OfferSummary key={call.id} call={call} />
        ))}
        <Booked session={session} calls={calls} />
        {ahead ? <FreeKeepers session={session} call={current} /> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4 xl:col-span-2">
        {live.map((call) => (
          <Candidates key={call.id} call={call} />
        ))}
      </div>
    </div>
  )
}

function OpenOffer({ session }: { session: Session }) {
  const intl = useIntl()
  const format = useFormat()
  const [price, setPrice] = useState('50')
  const [spots, setSpots] = useState(1)
  const [policy, setPolicy] = useState<CallPolicyKey>('phone')
  const [note, setNote] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [pending, setPending] = useState(false)
  const pays = price.trim() === '' ? 0 : parseCentavos(price)

  return (
    <Section
      title={intl.formatMessage({ id: 'hire.open.title' })}
      help={intl.formatMessage({ id: 'hire.open.hint' })}
    >
      <Card>
        <form
          className="flex flex-col gap-5"
          data-testid="keeper-offer-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (pays === undefined || pays < 0) {
              setInvalid(true)
              return
            }
            setInvalid(false)
            const trimmed = note.trim()
            setPending(true)
            void openCall({
              kind: 'session',
              groupId: session.groupId,
              sessionId: session.id,
              role: 'goalkeeper',
              spots,
              policy: callPolicies[policy],
              ...(pays > 0 ? { pays } : {}),
              ...(trimmed === '' ? {} : { note: trimmed }),
            }).finally(() => {
              setPending(false)
            })
          }}
        >
          <TextField
            label={intl.formatMessage({ id: 'hire.open.price' })}
            {...(pays !== undefined && pays > 0
              ? {
                  help: intl.formatMessage(
                    { id: 'hire.open.priceHint' },
                    { price: format.money(pays) },
                  ),
                }
              : { hint: intl.formatMessage({ id: 'hire.open.priceNone' }) })}
            inputMode="decimal"
            value={price}
            data-testid="keeper-offer-price"
            {...(invalid ? { error: intl.formatMessage({ id: 'hire.answer.priceInvalid' }) } : {})}
            onChange={(event) => {
              setPrice(event.target.value)
            }}
          />
          <Stepper
            label={intl.formatMessage({ id: 'hire.open.spots' })}
            required
            decreaseLabel={intl.formatMessage({ id: 'discover.open.spots.less' })}
            increaseLabel={intl.formatMessage({ id: 'discover.open.spots.more' })}
            value={spots}
            onValueChange={setSpots}
            min={1}
            max={4}
            testId="keeper-offer-spots"
          />
          <Segmented
            label={intl.formatMessage({ id: 'discover.open.policy' })}
            showLabel
            required
            help={intl.formatMessage({ id: 'discover.open.policy.hint' })}
            value={policy}
            onValueChange={setPolicy}
            options={callPolicyKeys.map((key) => ({
              value: key,
              label: intl.formatMessage({ id: callPolicyLabel[key] }),
            }))}
          />
          <TextArea
            label={intl.formatMessage({ id: 'discover.open.note' })}
            help={intl.formatMessage({ id: 'hire.open.noteHint' })}
            value={note}
            maxLength={280}
            onChange={(event) => {
              setNote(event.target.value)
            }}
          />
          <Button type="submit" pending={pending} data-testid="keeper-offer-submit">
            <FormattedMessage id="hire.open.submit" />
          </Button>
        </form>
      </Card>
    </Section>
  )
}

function OfferSummary({ call }: { call: KeeperCall }) {
  const format = useFormat()
  const [pending, setPending] = useState(false)
  const waiting = call.applications.filter((row) => row.status === 'pending').length
  return (
    <Card className="flex flex-col gap-3" data-testid={`keeper-offer-${call.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="hire.offer.kicker" />
          </p>
          <p className="text-2xl font-semibold">
            {call.pays === undefined ? (
              <FormattedMessage id="hire.price.free" />
            ) : (
              format.money(call.pays)
            )}
          </p>
        </div>
        <Badge tone={call.status === 'open' ? 'positive' : 'neutral'}>
          <FormattedMessage id={`discover.status.${call.status}`} />
        </Badge>
      </div>
      <p className="text-sm">
        <FormattedMessage
          id="discover.manage.summary"
          values={{ waiting, left: spotsLeft(call) }}
        />
      </p>
      {call.note === undefined ? null : (
        <blockquote className="border-l-2 border-border pl-3 text-sm">{call.note}</blockquote>
      )}
      {/* Opened asking for identity before it was hidden: nobody can ask, and closing it is the way out. */}
      {call.status === 'open' && asksHiddenIdentity(call.policy) ? (
        <p
          className="text-sm text-text-muted"
          data-testid={`keeper-offer-identity-hidden-${call.id}`}
        >
          <FormattedMessage id="discover.rule.identity.hidden.organizer" />
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link
          to="/app/descobrir"
          search={{ aba: 'reforcos', ver: call.id }}
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <FormattedMessage id="hire.offer.network" />
        </Link>
        {call.status === 'open' ? (
          <Button
            variant="secondary"
            size="sm"
            pending={pending}
            data-testid={`close-${call.id}`}
            onClick={() => {
              setPending(true)
              void closeCall({ callId: call.id }).finally(() => {
                setPending(false)
              })
            }}
          >
            <FormattedMessage id="discover.manage.close" />
          </Button>
        ) : null}
      </div>
    </Card>
  )
}

/**
 * The goalkeepers booked for the day, with pay and cancel. Waits for the
 * day's money under its own boundary: until it is read, no pay button shows,
 * so nobody is offered a payment the caixa already holds.
 */
function Booked(props: { session: Session; calls: readonly KeeperCall[] }) {
  return (
    <Suspense fallback={null}>
      <BookedKeepers {...props} />
    </Suspense>
  )
}

function BookedKeepers({ session, calls }: { session: Session; calls: readonly KeeperCall[] }) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const { can } = useStanding(session.groupId, viewer.playerId)
  const ledger = useDayLedger(session.groupId, session.id, viewer.playerId)
  const booked = calls.flatMap((call) =>
    call.applications
      .filter((row) => row.status === 'accepted')
      .map((row) => ({ call, application: row })),
  )
  const players = usePlayersIn(booked.map(({ application }) => application.playerId))
  const contacts = useContacts(booked.map(({ application }) => application.playerId))
  /* What the caixa already holds for goalkeepers on this day, so nobody records it twice. */
  const recorded = useMemo(() => {
    const replaced = new Set(
      ledger.flatMap((entry) =>
        entry.kind === 'expense' && entry.replacesId ? [entry.replacesId] : [],
      ),
    )
    const reversed = new Set(
      ledger.flatMap((entry) => (entry.kind === 'reversal' ? [entry.reversesId] : [])),
    )
    return ledger.reduce(
      (sum, entry) =>
        entry.kind === 'expense' &&
        entry.category === 'goalkeeper' &&
        entry.sessionId === session.id &&
        !replaced.has(entry.id) &&
        !reversed.has(entry.id)
          ? sum + entry.amount
          : sum,
      0,
    )
  }, [ledger, session.id])

  /* Booked keepers the caixa already covers, in order: a reload never offers to pay twice. */
  const paid = new Set<string>()
  let left = recorded
  for (const { call, application } of booked) {
    const price = agreedPrice(call, application) ?? 0
    if (price > 0 && price <= left) {
      paid.add(`${call.id}:${application.playerId}`)
      left -= price
    }
  }

  if (booked.length === 0) return null
  return (
    <Section title={intl.formatMessage({ id: 'hire.booked.title' })}>
      <Card className="flex flex-col divide-y divide-border py-1">
        {booked.map(({ call, application }) => {
          const player = players.get(application.playerId)
          if (!player) return null
          const price = agreedPrice(call, application)
          return (
            <div key={`${call.id}:${player.id}`} className="flex flex-col gap-3 py-3">
              <div className="flex items-center gap-3">
                <PlayerAvatar player={player} />
                <div className="min-w-0 flex-1">
                  <PlayerLink
                    playerId={player.id}
                    className="block truncate font-semibold underline-offset-4 hover:underline"
                  >
                    {displayName(player)}
                  </PlayerLink>
                  <p className="text-sm text-text-muted">
                    <PriceLine call={call} playerId={player.id} />
                  </p>
                </div>
              </div>
              <ContactLinks links={contacts.get(player.id) ?? []} />
              <div className="flex flex-wrap gap-2">
                {paid.has(`${call.id}:${player.id}`) ? (
                  <p role="status" className="self-center text-sm font-semibold">
                    <FormattedMessage id="hire.pay.done" />
                  </p>
                ) : can('ledger.edit') && price !== undefined ? (
                  <PayButton session={session} price={price} name={displayName(player)} />
                ) : null}
                {session.status === 'scheduled' ? (
                  <CancelBooking callId={call.id} playerId={player.id} />
                ) : null}
              </div>
            </div>
          )
        })}
      </Card>
      {recorded > 0 ? (
        <p className="text-sm text-text-muted" data-testid="keeper-recorded">
          <FormattedMessage id="hire.pay.recorded" values={{ amount: format.money(recorded) }} />
        </p>
      ) : null}
    </Section>
  )
}

/** Money is confirmed first: one tap records the pot's payment, and the caixa reverses mistakes. */
function PayButton({ session, price, name }: { session: Session; price: Centavos; name: string }) {
  const intl = useIntl()
  const format = useFormat()
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle')
  const timeZone = intl.timeZone ?? 'America/Sao_Paulo'
  if (state === 'done') {
    return (
      <p role="status" className="self-center text-sm font-semibold">
        <FormattedMessage id="hire.pay.done" />
      </p>
    )
  }
  return (
    <Button
      size="sm"
      pending={state === 'pending'}
      data-testid="keeper-pay"
      onClick={() => {
        setState('pending')
        void recordKeeperPayment({
          session,
          amount: price,
          title: intl.formatMessage({ id: 'hire.pay.title' }, { name }),
          date: calendarDay(Date.parse(session.startsAt), timeZone),
        }).then((done) => {
          setState(done ? 'done' : 'idle')
        })
      }}
    >
      <FormattedMessage id="hire.pay.record" values={{ price: format.money(price) }} />
    </Button>
  )
}

function CancelBooking({ callId, playerId }: { callId: string; playerId: PlayerId }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  if (!confirming) {
    return (
      <Button
        variant="ghost"
        size="sm"
        data-testid={`cancel-booking-${playerId}`}
        onClick={() => {
          setConfirming(true)
        }}
      >
        <FormattedMessage id="hire.booked.cancel" />
      </Button>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm">
        <FormattedMessage id="hire.booked.cancelSure" />
      </span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setConfirming(false)
        }}
      >
        <FormattedMessage id="hire.mine.keep" />
      </Button>
      <Button
        variant="danger"
        size="sm"
        pending={pending}
        data-testid={`cancel-booking-confirm-${playerId}`}
        onClick={() => {
          setPending(true)
          void withdrawApplication({ callId, playerId }).finally(() => {
            setPending(false)
            setConfirming(false)
          })
        }}
      >
        <FormattedMessage id="hire.booked.cancel" />
      </Button>
    </div>
  )
}

function Candidates({ call }: { call: KeeperCall }) {
  const intl = useIntl()
  const waiting = useMemo(
    () => call.applications.filter((row) => row.status === 'pending' || row.status === 'invited'),
    [call.applications],
  )
  const ids = useMemo(() => waiting.map((row) => row.playerId), [waiting])
  const players = usePlayersIn(ids)
  /* Each one's open post, if they posted that they are free: asked by id, never the whole list. */
  const posts = useFreePlayersById(ids)
  const cards = useNetworkCards(ids)
  const people: Candidate[] = ids.flatMap((id) => {
    const player = players.get(id)
    const card = cards.get(id)
    if (!player || !card) return []
    const post = posts.find((row) => PlayerId.parse(row.post.personId) === id)?.post
    return [{ player, card, post }]
  })
  const title = intl.formatMessage({ id: 'hire.candidates.call' })

  return (
    <Section title={intl.formatMessage({ id: 'hire.candidates.title' }, { count: people.length })}>
      {people.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'hire.candidates.empty' })}
          description={intl.formatMessage({ id: 'hire.candidates.emptyHint' })}
        />
      ) : (
        <Card className="overflow-hidden">
          <CandidateTable
            people={people}
            calls={[{ call, title }]}
            caption={intl.formatMessage({ id: 'hire.candidates.caption' })}
          />
        </Card>
      )}
    </Section>
  )
}

/** The most one page of `freePlayers` holds (the queries' own limit). */
const freePageLimit = 100

/** How many free goalkeepers the page suggests; the rest are in Descobrir. */
const freeShown = 8

/** Only people who posted that they are free can be asked. Shows nothing until they are read. */
function FreeKeepers(props: { session: Session; call: KeeperCall | undefined }) {
  return (
    <Suspense fallback={null}>
      <FreeKeeperList {...props} />
    </Suspense>
  )
}

function FreeKeeperList({ session, call }: { session: Session; call: KeeperCall | undefined }) {
  const intl = useIntl()
  const asked = useMemo(
    () => new Set<PlayerId>(call?.applications.map((row) => row.playerId) ?? []),
    [call],
  )
  /*
   * Goalkeepers outside the group, newest first, as the server sends them; the
   * ones already asked are dropped here, so the page asks for as many more.
   */
  const { pages } = useFreePlayers({
    role: 'goalkeeper',
    outside: session.groupId,
    limit: Math.min(freePageLimit, freeShown + asked.size),
  })
  const free = useMemo(
    () =>
      (pages[0]?.posts ?? [])
        .filter((row) => !asked.has(PlayerId.parse(row.post.personId)))
        .slice(0, freeShown)
        .map((row) => ({ post: row.post, player: faceOfFree(row) })),
    [pages, asked],
  )

  if (free.length === 0) return null
  return (
    <Section title={intl.formatMessage({ id: 'hire.free.title' })}>
      <Card className="flex flex-col divide-y divide-border py-1">
        {free.map(({ post, player }) => {
          return (
            <div key={post.id} className="flex flex-wrap items-center gap-3 py-3">
              <PlayerAvatar player={player} />
              <div className="min-w-0 flex-1">
                <PlayerLink
                  playerId={player.id}
                  className="block truncate font-semibold underline-offset-4 hover:underline"
                >
                  {displayName(player)}
                </PlayerLink>
                <p className="text-sm text-text-muted">
                  <PostWhen post={post} />
                </p>
              </div>
              {call === undefined ? (
                <Link
                  to="/app/descobrir"
                  search={{ aba: 'reforcos', jogador: [player.id] }}
                  className={buttonClass({ variant: 'ghost', size: 'sm' })}
                >
                  <FormattedMessage id="hire.free.see" />
                </Link>
              ) : (
                <InviteButton
                  call={call}
                  playerId={player.id}
                  label={intl.formatMessage({ id: 'hire.candidates.call' })}
                />
              )}
            </div>
          )
        })}
      </Card>
      {call === undefined ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="hire.free.openFirst" />
        </p>
      ) : null}
    </Section>
  )
}
