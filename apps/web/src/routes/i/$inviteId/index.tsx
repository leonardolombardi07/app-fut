import {
  InviteId,
  PlayerId,
  displayName,
  inviteState,
  placeOf,
  type Invite,
  type Session,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { TextField } from '@/components/ui/field'
import { Meter } from '@/components/ui/meter'
import { Switch } from '@/components/ui/switch'
import {
  answerSession,
  claimProfile,
  DataGate,
  joinByInvite,
  useGroup,
  useInvite,
  useNow,
  usePlayers,
  useRoster,
  useSession,
  useSessions,
  useVenues,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { pageHead } from '@/lib/head'

/*
 * The link-in flow: the screen that decides whether players leave the WhatsApp
 * list. One field, one tap, no account. Outsiders see this session only: no
 * profiles, no group history, no ledger.
 */
export const Route = createFileRoute('/i/$inviteId/')({
  ssr: false,
  params: { parse: (raw) => ({ inviteId: InviteId.parse(raw.inviteId) }) },
  head: ({ params }) =>
    pageHead({
      title: 'meta.invite.title',
      description: 'meta.invite.description',
      path: `/i/${params.inviteId}`,
      hidden: true,
    }),
  component: GatedInvite,
})

function GatedInvite() {
  return (
    <DataGate>
      <InviteScreen />
    </DataGate>
  )
}

/** The guest created from this link, remembered by this browser only. */
function useGuestId(inviteId: InviteId) {
  const key = `mock:guest:${inviteId}`
  const [guestId, setGuestId] = useState<PlayerId | undefined>(() => {
    const stored = window.localStorage.getItem(key)
    return stored === null ? undefined : PlayerId.parse(stored)
  })
  function remember(playerId: PlayerId) {
    window.localStorage.setItem(key, playerId)
    setGuestId(playerId)
  }
  return [guestId, remember] as const
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-xl md:justify-center">
      {children}
      <p className="mt-auto pt-6 text-center text-xs text-text-muted">
        <FormattedMessage id="invite.footer" />
      </p>
    </main>
  )
}

/** A dead end for the link: say what happened and what to do next. */
function Closed({ title, description }: { title: string; description?: string }) {
  return (
    <Frame>
      <h1 className="font-display text-5xl leading-none uppercase">{title}</h1>
      {description === undefined ? null : <p className="text-lg text-text-muted">{description}</p>}
    </Frame>
  )
}

function InviteScreen() {
  const intl = useIntl()
  const { inviteId } = Route.useParams()
  const invite = useInvite(inviteId)
  const [guestId] = useGuestId(inviteId)
  const at = useNow()

  if (!invite) {
    return (
      <Closed
        title={intl.formatMessage({ id: 'invite.missing.title' })}
        description={intl.formatMessage({ id: 'invite.missing.description' })}
      />
    )
  }
  const state = inviteState(invite, at)
  /* Someone who already joined through this link keeps access after it closes. */
  if (state !== 'open' && guestId === undefined) {
    return (
      <Closed
        title={intl.formatMessage({ id: `invite.${state}.title` })}
        description={intl.formatMessage({ id: `invite.${state}.description` })}
      />
    )
  }
  return invite.sessionId === undefined ? (
    <GroupInvite invite={invite} />
  ) : (
    <OpenInvite invite={invite} sessionId={invite.sessionId} />
  )
}

/** A standing link to the group: it leads to the group's next session. */
function GroupInvite({ invite }: { invite: Invite }) {
  const intl = useIntl()
  const sessions = useSessions(invite.groupId)
  const at = useNow()
  const next = sessions
    .filter((session) => session.status === 'scheduled' && session.startsAt > at)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]
  if (!next) {
    return (
      <Closed
        title={intl.formatMessage({ id: 'invite.noSession.title' })}
        description={intl.formatMessage({ id: 'invite.noSession.description' })}
      />
    )
  }
  return <OpenInvite invite={invite} sessionId={next.id} />
}

function OpenInvite({ invite, sessionId }: { invite: Invite; sessionId: Session['id'] }) {
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(invite.groupId)
  const session = useSession(sessionId)
  const roster = useRoster(sessionId, session?.capacity)
  const players = usePlayers()
  const venues = useVenues()
  const [guestId, rememberGuest] = useGuestId(invite.id)

  const [name, setName] = useState('')
  const [lastName, setLastName] = useState('')
  const [goalkeeper, setGoalkeeper] = useState(false)
  const [showError, setShowError] = useState(false)
  /* Phone step, only for invites that ask for it. Any 4 digits pass in the mock. */
  const [phoneStep, setPhoneStep] = useState<'idle' | 'code' | 'verified'>('idle')
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  /* A Brazilian mobile with its area code, however it is punctuated. */
  const validPhone = phone.replace(/\D/g, '').length >= 10

  if (!group || !session) return null
  const venue = venues.find((row) => row.id === session.venueId)
  const guest = guestId === undefined ? undefined : players.get(guestId)
  const place = guestId === undefined ? undefined : placeOf(roster, guestId)
  const needsPhone = invite.requires !== 'nothing' && phoneStep !== 'verified'
  const validName = name.trim().length >= 1

  function join(answer: 'in' | 'out') {
    if (!validName) {
      setShowError(true)
      return
    }
    void joinByInvite({
      inviteId: invite.id,
      firstName: name.trim(),
      ...(lastName.trim() === '' ? {} : { lastName: lastName.trim() }),
      goalkeeper,
      answer,
      sessionId,
      phoneConfirmed: invite.requires !== 'nothing',
    }).then((playerId) => {
      if (playerId !== undefined) rememberGuest(playerId)
    })
  }

  return (
    <Frame>
      <header>
        <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="invite.kicker" />
          {dot}
          <FormattedMessage id="invite.from" values={{ group: group.name }} />
        </p>
        <h1 className="mt-2 font-display text-6xl leading-none uppercase">
          <FormattedMessage id="invite.title" />
        </h1>
      </header>

      <Card className="flex flex-col gap-3">
        <div>
          <p className="font-display text-5xl leading-none uppercase">
            <FormattedMessage
              id="session.headline"
              values={{
                weekday: format.weekday(session.startsAt),
                time: format.time(session.startsAt),
              }}
            />
          </p>
          <p className="mt-1 text-sm text-text-muted">
            {format.date(session.startsAt)}
            {venue ? (
              <>
                {dot}
                <FormattedMessage
                  id="session.venue"
                  values={{ venue: venue.name, neighborhood: venue.neighborhood }}
                />
              </>
            ) : null}
          </p>
        </div>
        {session.capacity === undefined ? (
          <p className="text-sm font-semibold">
            <FormattedMessage
              id="session.progress.open"
              values={{ confirmed: roster.confirmed.length }}
            />
          </p>
        ) : (
          <Meter
            label={intl.formatMessage({ id: 'session.progress.label' })}
            value={roster.confirmed.length}
            max={session.capacity}
            valueText={intl.formatMessage(
              { id: 'session.progress' },
              { confirmed: roster.confirmed.length, capacity: session.capacity },
            )}
          />
        )}
      </Card>

      {guest && place ? (
        <section className="flex flex-col gap-3" data-testid="invite-done">
          <h2 className="text-2xl font-semibold">
            {place.status === 'confirmed' ? (
              <FormattedMessage id="invite.done.confirmed" values={{ name: displayName(guest) }} />
            ) : place.status === 'waitlisted' ? (
              <FormattedMessage
                id="invite.done.waitlisted"
                values={{ name: displayName(guest), position: place.position }}
              />
            ) : (
              <FormattedMessage id="invite.done.declined" />
            )}
          </h2>
          <p className="text-text-muted">
            {place.status === 'waitlisted' ? (
              <FormattedMessage id="invite.done.waitlistedHint" />
            ) : (
              <FormattedMessage id="invite.done.hint" />
            )}
          </p>
          <Button
            variant="secondary"
            data-testid="invite-change"
            onClick={() => {
              /* The link is this guest's only credential: no account, no actor. */
              void answerSession(
                { sessionId, playerId: guest.id, answer: place.status === 'out' ? 'in' : 'out' },
                { asLinkGuest: true },
              )
            }}
          >
            {place.status === 'out' ? (
              <FormattedMessage id="session.answer.change.in" />
            ) : (
              <FormattedMessage id="session.answer.change.out" />
            )}
          </Button>
          {guest.account.kind === 'guest' ? (
            <Card className="mt-2 flex flex-col gap-2">
              <p className="font-semibold">
                <FormattedMessage id="invite.done.claim" />
              </p>
              <p className="text-sm text-text-muted">
                <FormattedMessage id="invite.done.claimHint" />
              </p>
              <Button
                size="sm"
                data-testid="invite-claim"
                onClick={() => {
                  void claimProfile({ playerId: guest.id }, { asLinkGuest: true })
                }}
              >
                <FormattedMessage id="invite.phone.send" />
              </Button>
            </Card>
          ) : null}
        </section>
      ) : needsPhone ? (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (phoneStep === 'idle') {
              if (!validPhone) {
                setShowError(true)
                return
              }
              setShowError(false)
              setPhoneStep('code')
            } else if (/^\d{4}$/.test(code)) {
              setShowError(false)
              setPhoneStep('verified')
            } else setShowError(true)
          }}
        >
          <div>
            <h2 className="text-xl font-semibold">
              <FormattedMessage id="invite.phone.title" />
            </h2>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="invite.phone.description" />
            </p>
          </div>
          {phoneStep === 'idle' ? (
            <TextField
              label={intl.formatMessage({ id: 'invite.phone.label' })}
              placeholder={intl.formatMessage({ id: 'invite.phone.placeholder' })}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value)
              }}
              {...(showError && !validPhone
                ? { error: intl.formatMessage({ id: 'invite.phone.invalid' }) }
                : {})}
            />
          ) : (
            <TextField
              label={intl.formatMessage({ id: 'invite.phone.code' })}
              required
              hint={intl.formatMessage({ id: 'invite.phone.codeHint' })}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={4}
              value={code}
              onChange={(event) => {
                setCode(event.target.value)
              }}
              {...(showError ? { error: intl.formatMessage({ id: 'invite.phone.error' }) } : {})}
            />
          )}
          <Button type="submit" fullWidth>
            {phoneStep === 'idle' ? (
              <FormattedMessage id="invite.phone.send" />
            ) : (
              <FormattedMessage id="invite.phone.verify" />
            )}
          </Button>
        </form>
      ) : (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            join('in')
          }}
        >
          <TextField
            label={intl.formatMessage({ id: 'invite.name.label' })}
            required
            placeholder={intl.formatMessage({ id: 'invite.name.placeholder' })}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
            }}
            autoComplete="given-name"
            enterKeyHint="done"
            data-testid="invite-name"
            {...(showError && !validName
              ? { error: intl.formatMessage({ id: 'invite.name.error' }) }
              : { hint: intl.formatMessage({ id: 'invite.name.hint' }) })}
          />
          <TextField
            label={intl.formatMessage({ id: 'person.lastName' })}
            value={lastName}
            maxLength={40}
            onChange={(event) => {
              setLastName(event.target.value)
            }}
            autoComplete="family-name"
            enterKeyHint="done"
            data-testid="invite-last-name"
          />
          <Switch
            label={intl.formatMessage({ id: 'invite.goalkeeper' })}
            checked={goalkeeper}
            onCheckedChange={setGoalkeeper}
          />
          <Button type="submit" size="court" fullWidth data-testid="invite-submit">
            {session.capacity !== undefined && roster.confirmed.length >= session.capacity ? (
              <FormattedMessage id="session.answer.full" />
            ) : (
              <FormattedMessage id="invite.submit" />
            )}
          </Button>
          <Button
            variant="ghost"
            data-testid="invite-decline"
            onClick={() => {
              join('out')
            }}
          >
            <FormattedMessage id="invite.decline" />
          </Button>
        </form>
      )}

      <section>
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="invite.who" />
        </h2>
        <ul className="mt-2 flex flex-wrap gap-2">
          {roster.confirmed.map((attendance) => {
            const player = players.get(attendance.playerId)
            return player ? (
              <li
                key={attendance.id}
                className="rounded-full border border-border px-3 py-1 text-sm"
              >
                {displayName(player)}
              </li>
            ) : null
          })}
        </ul>
      </section>
    </Frame>
  )
}
