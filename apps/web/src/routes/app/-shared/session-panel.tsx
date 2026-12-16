import {
  evaluateEntry,
  fillOf,
  placeOf,
  ruleForStanding,
  type Group,
  type LeafRule,
  type PlayerId,
  type Roster,
  type Session,
  type Venue,
} from '@repo/domain'
import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Meter } from '@/components/ui/meter'
import { answerSession, prototypeEnabled, useStanding, useTrustProfile } from '@/lib/data'
import { useFormat, type Format } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { identityShown } from '@/lib/unfinished'
import { shownPolicy } from './shown-policy'

export function sessionWhen(intl: IntlShape, format: Format, session: Pick<Session, 'startsAt'>) {
  return intl.formatMessage(
    { id: 'session.when' },
    { day: format.day(session.startsAt), time: format.time(session.startsAt) },
  )
}

export function SessionSummary({
  session,
  roster,
  venue,
}: {
  session: Session
  roster: Roster
  venue: Venue | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const fill = fillOf(roster)
  return (
    <div className="flex flex-col gap-3">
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
          {session.durationMinutes === undefined ? null : (
            <>
              {dot}
              {format.duration(session.durationMinutes)}
            </>
          )}
          {venue === undefined ? null : (
            <>
              {dot}
              <Link
                to="/app/local/$venueId"
                params={{ venueId: venue.id }}
                data-testid="venue-link"
                className="underline underline-offset-4"
              >
                <FormattedMessage
                  id="session.venue"
                  values={{ venue: venue.name, neighborhood: venue.neighborhood }}
                />
              </Link>
            </>
          )}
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
          value={fill.taken}
          max={session.capacity}
          valueText={
            fill.booked > 0
              ? intl.formatMessage(
                  { id: 'session.progress.booked' },
                  { confirmed: fill.taken, capacity: session.capacity, booked: fill.booked },
                )
              : intl.formatMessage(
                  { id: 'session.progress' },
                  { confirmed: fill.taken, capacity: session.capacity },
                )
          }
        />
      )}
      {roster.waitlist.length === 0 ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage
            id="session.waitlist.count"
            values={{ count: roster.waitlist.length }}
          />
        </p>
      )}
    </div>
  )
}

function ruleLabel(intl: IntlShape, format: Format, rule: LeafRule): string {
  switch (rule.kind) {
    case 'open':
      return intl.formatMessage({ id: 'session.blocked.open' })
    case 'signal':
      /*
       * Where sign-in is real, the phone signal is an account. Where identity
       * verification is hidden, a rule that still asks for it is no step to take.
       */
      return intl.formatMessage({
        id:
          rule.signal === 'phone' && !prototypeEnabled
            ? 'session.blocked.signal.account'
            : rule.signal === 'identity' && !identityShown
              ? 'session.blocked.signal.identity.hidden'
              : `session.blocked.signal.${rule.signal}`,
      })
    case 'minGames':
      return intl.formatMessage({ id: 'session.blocked.minGames' }, { games: rule.games })
    case 'minReliability':
      return intl.formatMessage(
        { id: 'session.blocked.minReliability' },
        { percent: format.percent(rule.percent) },
      )
    case 'noDebt':
      return intl.formatMessage({ id: 'session.blocked.noDebt' })
  }
}

/** Changing an answer is the way back. */
export function AnswerPanel({
  session,
  group,
  roster,
  viewerId,
}: {
  session: Session
  group: Group
  roster: Roster
  viewerId: PlayerId
}) {
  const intl = useIntl()
  const format = useFormat()
  const profile = useTrustProfile(group.id, viewerId)
  const { standing } = useStanding(group.id, viewerId)
  const place = placeOf(roster, viewerId)
  const navigate = useNavigate()
  /* A place booked through a call: the group counts on it, so giving it up asks first (C30.16). */
  const booked = roster.confirmed.some(
    (attendance) => attendance.playerId === viewerId && attendance.booked !== undefined,
  )
  const [confirming, setConfirming] = useState(false)
  /* An answer the entry policy weighs is confirmed first, so it shows only once stored; until then the tapped button says it is on its way. Any other shows at the tap. A failure is reported by the command. */
  const [sending, setSending] = useState<'in' | 'out' | null>(null)

  if (session.status !== 'scheduled') {
    return (
      <Badge tone={session.status === 'live' ? 'positive' : 'neutral'}>
        <FormattedMessage id={`session.status.${session.status}`} />
      </Badge>
    )
  }

  function answer(value: 'in' | 'out') {
    setSending(value)
    void answerSession({ sessionId: session.id, playerId: viewerId, answer: value }).then(
      (answered) => {
        setSending(null)
        setConfirming(false)
        /* A visitor who gave the place up no longer sees the day: their bookings are on Você. */
        if (answered && booked && standing === 'outsider') void navigate({ to: '/app/voce' })
      },
    )
  }

  if (place.status === 'confirmed' || place.status === 'waitlisted') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge tone={place.status === 'confirmed' ? 'positive' : 'warning'}>
          {place.status === 'confirmed' ? (
            <FormattedMessage id="session.status.confirmed" />
          ) : (
            <FormattedMessage
              id="session.status.waitlisted"
              values={{ position: place.position }}
            />
          )}
        </Badge>
        {booked && !confirming ? (
          <Button
            variant="secondary"
            size="sm"
            data-testid="answer-out"
            onClick={() => {
              setConfirming(true)
            }}
          >
            <FormattedMessage id="hire.mine.cancel" />
          </Button>
        ) : booked ? null : (
          <Button
            variant="secondary"
            size="sm"
            data-testid="answer-out"
            pending={sending === 'out'}
            onClick={() => {
              answer('out')
            }}
          >
            <FormattedMessage id="session.answer.change.out" />
          </Button>
        )}
        {confirming ? (
          <div
            className="flex w-full flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center"
            data-testid="answer-out-booked"
          >
            <p className="flex-1 text-sm">
              <FormattedMessage id="hire.mine.cancelSure" />
            </p>
            <div className="flex gap-2">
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
                pending={sending === 'out'}
                data-testid="answer-out-confirm"
                onClick={() => {
                  answer('out')
                }}
              >
                <FormattedMessage id="hire.mine.cancel" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  const decision =
    profile === undefined
      ? ({ allowed: true } as const)
      : evaluateEntry(ruleForStanding(shownPolicy(group.entryPolicy), standing), profile)

  if (!decision.allowed) {
    return (
      <div
        className="rounded-xl border border-border bg-surface-muted p-3"
        data-testid="answer-blocked"
      >
        <p className="font-semibold">
          <FormattedMessage id="session.blocked.title" />
        </p>
        <ul className="mt-1 list-inside list-disc text-sm">
          {decision.unmet.map((rule) => (
            <li key={JSON.stringify(rule)}>{ruleLabel(intl, format, rule)}</li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-text-muted">
          <FormattedMessage id="session.blocked.override" />
        </p>
      </div>
    )
  }

  const full = session.capacity !== undefined && fillOf(roster).taken >= session.capacity
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button
          fullWidth
          data-testid="answer-in"
          pending={sending === 'in'}
          disabled={sending === 'out'}
          onClick={() => {
            answer('in')
          }}
        >
          {place.status === 'out' ? (
            <FormattedMessage id="session.answer.change.in" />
          ) : full ? (
            <FormattedMessage id="session.answer.full" />
          ) : (
            <FormattedMessage id="session.answer.in" />
          )}
        </Button>
        {place.status === 'out' ? null : (
          <Button
            variant="secondary"
            fullWidth
            data-testid="answer-out"
            pending={sending === 'out'}
            disabled={sending === 'in'}
            onClick={() => {
              answer('out')
            }}
          >
            <FormattedMessage id="session.answer.out" />
          </Button>
        )}
      </div>
      <p className="text-sm text-text-muted">
        {place.status === 'out' ? (
          <FormattedMessage id="session.status.out" />
        ) : full ? (
          <FormattedMessage id="session.answer.fullHint" />
        ) : (
          <FormattedMessage id="session.status.unanswered" />
        )}
      </p>
    </div>
  )
}
