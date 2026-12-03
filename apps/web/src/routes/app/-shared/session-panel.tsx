import {
  evaluateEntry,
  placeOf,
  ruleForStanding,
  type Group,
  type LeafRule,
  type PlayerId,
  type Roster,
  type Session,
  type Venue,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Meter } from '@/components/ui/meter'
import {
  answerSession,
  usePlayer,
  useStanding,
  useTrustProfile,
  type GroupInsights,
} from '@/lib/data'
import { useFormat, type Format } from '@/lib/format'
import { dot } from '@/lib/punctuation'

/** Weekday, date and time of a session, in one line. */
export function sessionWhen(intl: IntlShape, format: Format, session: Pick<Session, 'startsAt'>) {
  return intl.formatMessage(
    { id: 'session.when' },
    { day: format.day(session.startsAt), time: format.time(session.startsAt) },
  )
}

/** When, where and how full a session is. */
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
          {venue === undefined ? null : (
            <>
              {dot}
              <Link
                to="/app/campo/$venueId"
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
          value={roster.confirmed.length}
          max={session.capacity}
          valueText={intl.formatMessage(
            { id: 'session.progress' },
            { confirmed: roster.confirmed.length, capacity: session.capacity },
          )}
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

export function ruleLabel(intl: IntlShape, format: Format, rule: LeafRule): string {
  switch (rule.kind) {
    case 'open':
      return intl.formatMessage({ id: 'session.blocked.open' })
    case 'signal':
      return intl.formatMessage({ id: `session.blocked.signal.${rule.signal}` })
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

/**
 * The viewer's own answer for a session: where they stand and the one or two
 * things they can do about it. Changing an answer is itself the undo.
 */
export function AnswerPanel({
  session,
  group,
  roster,
  viewerId,
  insights,
}: {
  session: Session
  group: Group
  roster: Roster
  viewerId: PlayerId
  /** The group's insights, computed once by the screen. */
  insights: GroupInsights
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = usePlayer(viewerId)
  const profile = useTrustProfile(group.id, viewer, insights)
  const { standing } = useStanding(group.id, viewerId)
  const place = placeOf(roster, viewerId)

  if (session.status !== 'scheduled') {
    return (
      <Badge tone={session.status === 'live' ? 'positive' : 'neutral'}>
        <FormattedMessage id={`session.status.${session.status}`} />
      </Badge>
    )
  }

  function answer(value: 'in' | 'out') {
    void answerSession({ sessionId: session.id, playerId: viewerId, answer: value })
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
        <Button
          variant="secondary"
          size="sm"
          data-testid="answer-out"
          onClick={() => {
            answer('out')
          }}
        >
          <FormattedMessage id="session.answer.change.out" />
        </Button>
      </div>
    )
  }

  /*
   * Trust rules bind guests and outsiders; members answer only to the debt
   * rule; admins are never gated (they can always override their own policy).
   */
  const decision =
    profile === undefined
      ? ({ allowed: true } as const)
      : evaluateEntry(ruleForStanding(group.entryPolicy, standing), profile)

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

  const full = session.capacity !== undefined && roster.confirmed.length >= session.capacity
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button
          fullWidth
          data-testid="answer-in"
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
