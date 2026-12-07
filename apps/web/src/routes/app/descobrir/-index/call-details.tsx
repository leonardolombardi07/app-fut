import {
  initials,
  spotsLeft,
  takesPrice,
  teamRoster,
  type Competition,
  type CompetitionId,
  type OpenCall,
  type Session,
  type TeamId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button, buttonClass } from '@/components/ui/button'
import { closeCall, useMatches, useRoster } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot, versus } from '@/lib/punctuation'
import { sessionWhen } from '../../-shared/session-panel'
import { OfferFacts, OrganizerContact } from '../../-shared/hiring/offer-facts'
import { CallAction, Requirements } from './call-parts'
import { Facts } from './post-card'
import { ago, callWhere } from './words'
import { decisionFor, type Subject, type Viewer } from './world'
import { competitionTeamName } from '@/lib/team-label'

/*
 * Everything an outsider may know about a call before saying yes: the
 * session's overview, or what the championship's public page shows. Never the
 * group's roster, money or history.
 */
export function CallDetails({
  call,
  subject,
  viewer,
  now,
  manage,
}: {
  call: OpenCall
  subject: Subject
  viewer: Viewer
  now: string
  /** The viewer answers this call: no ticks, and they can close it. */
  manage: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const decision = decisionFor(call, viewer)
  /* Once booked, the player needs to reach who runs the day. */
  const booked = call.applications.some(
    (row) => row.playerId === viewer.playerId && row.status === 'accepted',
  )

  return (
    <div className="flex flex-col gap-5" data-testid="call-details">
      <div className="flex items-center gap-3">
        <Avatar initials={initials(subject.group.name)} shape="square" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{subject.group.name}</p>
          <p className="truncate text-xs text-text-muted">
            <FormattedMessage id={`discover.kind.${call.kind}`} />
            {dot}
            {ago(intl, call.openedAt, now)}
          </p>
        </div>
      </div>

      <p className="text-sm text-text-muted first-letter:uppercase">
        {callWhere(intl, format, subject)}
      </p>
      {call.note === undefined ? null : (
        <blockquote className="border-l-2 border-border pl-3">{call.note}</blockquote>
      )}
      <Facts call={call} subject={subject} />

      {subject.kind === 'session' ? <SessionFacts session={subject.session} /> : null}
      {call.kind === 'session' && subject.kind === 'session' && takesPrice(call) ? (
        <Block title={intl.formatMessage({ id: 'hire.facts.title' })}>
          <OfferFacts call={call} session={subject.session} />
        </Block>
      ) : null}
      {booked ? <OrganizerContact groupId={call.groupId} /> : null}
      {subject.kind === 'competitionTeam' ? (
        <TeamFacts competition={subject.competition} teamId={subject.team.id} now={now} />
      ) : null}
      {subject.kind === 'competitionEntry' ? (
        <EntryFacts competition={subject.competition} now={now} />
      ) : null}

      {subject.venue === undefined ? null : (
        <Link
          to="/app/campo/$venueId"
          params={{ venueId: subject.venue.id }}
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <FormattedMessage id="discover.details.venue" values={{ venue: subject.venue.name }} />
        </Link>
      )}

      <Block title={intl.formatMessage({ id: 'discover.requires' })}>
        <Requirements call={call} decision={manage ? undefined : decision} />
      </Block>

      {manage ? (
        <ManageCall call={call} />
      ) : (
        <CallAction call={call} viewerId={viewer.playerId} decision={decision} place="panel" />
      )}
    </div>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

/** A fact and its value, in a two-column list. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

function SessionFacts({ session }: { session: Session }) {
  const intl = useIntl()
  const format = useFormat()
  const roster = useRoster(session.id, session.capacity)
  return (
    <Block title={intl.formatMessage({ id: 'discover.details.session' })}>
      <dl>
        <Fact label={intl.formatMessage({ id: 'discover.details.when' })}>
          <span className="first-letter:uppercase">{sessionWhen(intl, format, session)}</span>
        </Fact>
        <Fact label={intl.formatMessage({ id: 'discover.details.confirmed' })}>
          {session.capacity === undefined ? (
            <FormattedMessage
              id="discover.details.confirmedValue.open"
              values={{ count: roster.confirmed.length }}
            />
          ) : (
            <FormattedMessage
              id="discover.details.confirmedValue"
              values={{ count: roster.confirmed.length, capacity: session.capacity }}
            />
          )}
        </Fact>
        <Fact label={intl.formatMessage({ id: 'discover.details.length' })}>
          <FormattedMessage id="hub.minutes" values={{ minutes: session.matchMinutes }} />
        </Fact>
      </dl>
    </Block>
  )
}

/** The games still to come in a championship, soonest first, optionally of one team. */
function useUpcoming(competitionId: CompetitionId, now: string, teamId?: TeamId) {
  const matches = useMatches()
  return useMemo(
    () =>
      matches
        .filter(
          (match) =>
            match.context.kind === 'competition' &&
            match.context.competitionId === competitionId &&
            match.status === 'scheduled' &&
            match.scheduledAt !== undefined &&
            match.scheduledAt > now &&
            (teamId === undefined || match.homeTeamId === teamId || match.awayTeamId === teamId),
        )
        .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '')),
    [matches, competitionId, now, teamId],
  )
}

function TeamFacts({
  competition,
  teamId,
  now,
}: {
  competition: Competition
  teamId: TeamId
  now: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const upcoming = useUpcoming(competition.id, now, teamId).slice(0, 3)
  const team = competition.teams.find((row) => row.id === teamId)
  const names = new Map(
    competition.teams.map((row) => [row.id, competitionTeamName(intl, competition, row)]),
  )
  const max = competition.registration.maxPlayers
  const count = team ? teamRoster(team).length : 0
  return (
    <>
      <Block title={intl.formatMessage({ id: 'discover.details.team' })}>
        <dl>
          <Fact label={intl.formatMessage({ id: 'discover.details.players' })}>
            {max === null ? (
              count
            ) : (
              <FormattedMessage id="discover.details.playersOf" values={{ count, max }} />
            )}
          </Fact>
          <Fact label={intl.formatMessage({ id: 'discover.details.teams' })}>
            {competition.teams.length}
          </Fact>
        </dl>
      </Block>
      <Block title={intl.formatMessage({ id: 'discover.details.next' })}>
        {upcoming.length === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="discover.details.next.none" />
          </p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {upcoming.map((match) => {
              const other = match.homeTeamId === teamId ? match.awayTeamId : match.homeTeamId
              return (
                <li key={match.id} className="flex justify-between gap-3">
                  <span className="first-letter:uppercase">
                    {match.scheduledAt === undefined ? null : format.shortDay(match.scheduledAt)}
                  </span>
                  <span className="truncate font-semibold">
                    {versus} {names.get(other) ?? ''}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Block>
      <PublicPageLink competitionId={competition.id} />
    </>
  )
}

function EntryFacts({ competition, now }: { competition: Competition; now: string }) {
  const intl = useIntl()
  const format = useFormat()
  const first = useUpcoming(competition.id, now)[0]
  return (
    <>
      <Block title={intl.formatMessage({ id: 'discover.details.championship' })}>
        <dl>
          <Fact label={intl.formatMessage({ id: 'discover.details.starts' })}>
            {first?.scheduledAt === undefined ? (
              <FormattedMessage id="discover.details.starts.unknown" />
            ) : (
              <span className="first-letter:uppercase">{format.day(first.scheduledAt)}</span>
            )}
          </Fact>
          <Fact label={intl.formatMessage({ id: 'discover.details.length' })}>
            <FormattedMessage id="hub.minutes" values={{ minutes: competition.matchMinutes }} />
          </Fact>
        </dl>
      </Block>
      <Block
        title={intl.formatMessage(
          { id: 'discover.details.registered' },
          { count: competition.teams.length },
        )}
      >
        <ul className="flex flex-wrap gap-1.5">
          {competition.teams.map((team) => (
            <li key={team.id} className="rounded-full border border-border px-3 py-1 text-sm">
              {competitionTeamName(intl, competition, team)}
            </li>
          ))}
        </ul>
      </Block>
      <PublicPageLink competitionId={competition.id} />
    </>
  )
}

function PublicPageLink({ competitionId }: { competitionId: CompetitionId }) {
  return (
    <Link
      to="/c/$address"
      params={{ address: competitionId }}
      className={buttonClass({ variant: 'secondary', size: 'sm' })}
    >
      <FormattedMessage id="discover.details.public" />
    </Link>
  )
}

/** For the call's organizers: how it stands, and closing it once it is no longer needed. */
function ManageCall({ call }: { call: OpenCall }) {
  const [pending, setPending] = useState(false)
  const waiting = call.applications.filter((row) => row.status === 'pending').length
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <FormattedMessage
          id="discover.manage.summary"
          values={{ waiting, left: spotsLeft(call) }}
        />
      </p>
      {call.kind === 'session' && takesPrice(call) ? (
        <Link
          to="/app/pelada/$sessionId/goleiro"
          params={{ sessionId: call.sessionId }}
          className={buttonClass({ variant: 'secondary' })}
          data-testid={`keeper-page-${call.id}`}
        >
          <FormattedMessage id="hire.manage.compare" />
        </Link>
      ) : null}
      {call.status === 'open' ? (
        <Button
          variant="secondary"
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
      ) : (
        <p className="text-sm font-semibold">
          <FormattedMessage id={`discover.status.${call.status}`} />
        </p>
      )}
    </div>
  )
}
