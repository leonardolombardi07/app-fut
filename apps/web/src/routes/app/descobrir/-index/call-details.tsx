import {
  defaultTimeZone,
  initials,
  spotsLeft,
  takesPrice,
  type CompetitionId,
  type OpenCall,
  type TeamId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button, buttonClass } from '@/components/ui/button'
import { closeCall, type CallCompetition, type CallSession } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { ClockProvider } from '@/lib/intl'
import { dot, versus } from '@/lib/punctuation'
import { useZoneNote } from '../../-shared/item-clock'
import { sessionWhen } from '../../-shared/session-panel'
import {
  OfferFacts,
  OrganizerContact,
  TeamOrganizerContact,
} from '../../-shared/hiring/offer-facts'
import { CallAction, Requirements } from './call-parts'
import { Facts } from './post-card'
import { CallWhere } from './call-where'
import { ago } from './words'
import { decisionFor, type CallLabels, type Viewer } from './world'
import { competitionTeamName } from '@/lib/team-label'

/* Never the group's roster, money or history. */
export function CallDetails({
  call,
  labels,
  left,
  session,
  competition,
  viewer,
  now,
  manage,
}: {
  call: OpenCall
  labels: CallLabels
  /** Places not yet taken, when the call came without the others' answers. */
  left?: number
  /** From `callSessions`, on a call for a pelada. */
  session: CallSession | undefined
  /** From `callCompetitions`, on a call for a championship. */
  competition: CallCompetition | undefined
  viewer: Viewer
  now: string
  /** The viewer answers this call: no ticks, and they can close it. */
  manage: boolean
}) {
  const intl = useIntl()
  const decision = decisionFor(call, viewer)
  /* Once booked, the player needs to reach who runs the day. */
  const booked = call.applications.some(
    (row) => row.playerId === viewer.playerId && row.status === 'accepted',
  )

  return (
    <div className="flex flex-col gap-5" data-testid="call-details">
      <div className="flex items-center gap-3">
        <Avatar initials={initials(labels.groupName)} shape="square" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{labels.groupName}</p>
          <p className="truncate text-xs text-text-muted">
            <FormattedMessage id={`discover.kind.${call.kind}`} />
            {dot}
            {ago(intl, call.openedAt, now)}
          </p>
        </div>
      </div>

      <p className="text-sm text-text-muted first-letter:uppercase">
        <CallWhere labels={labels} />
      </p>
      {call.note === undefined ? null : (
        <blockquote className="border-l-2 border-border pl-3">{call.note}</blockquote>
      )}
      <Facts call={call} labels={labels} />

      {session === undefined ? null : (
        <ClockProvider timeZone={labels.timeZone ?? defaultTimeZone}>
          <SessionFacts session={session} />
        </ClockProvider>
      )}
      {call.kind === 'session' && session !== undefined && takesPrice(call) ? (
        <Block title={intl.formatMessage({ id: 'hire.facts.title' })}>
          <OfferFacts call={call} playersPerTeam={session.playersPerTeam} record={session} />
        </Block>
      ) : null}
      {booked ? (
        call.kind === 'session' ? (
          <OrganizerContact callId={call.id} />
        ) : (
          <TeamOrganizerContact groupId={call.groupId} />
        )
      ) : null}
      {/* Its games on its group's clock, as the call's own line above (C25.16). */}
      <ClockProvider timeZone={labels.timeZone ?? defaultTimeZone}>
        {call.kind === 'competitionTeam' && competition !== undefined ? (
          <TeamFacts competition={competition} teamId={call.teamId} />
        ) : null}
        {call.kind === 'competitionEntry' && competition !== undefined ? (
          <EntryFacts competition={competition} />
        ) : null}
      </ClockProvider>

      {labels.venue === undefined ? null : (
        <Link
          to="/app/local/$venueId"
          params={{ venueId: labels.venue.id }}
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <FormattedMessage id="discover.details.venue" values={{ venue: labels.venue.name }} />
        </Link>
      )}

      <Block title={intl.formatMessage({ id: 'discover.requires' })}>
        <Requirements call={call} decision={manage ? undefined : decision} />
      </Block>

      {manage ? (
        <ManageCall call={call} />
      ) : (
        <CallAction
          call={call}
          viewerId={viewer.playerId}
          decision={decision}
          {...(left === undefined ? {} : { left })}
          place="panel"
        />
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

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

/** From `callSessions`: the count, never who is confirmed. */
function SessionFacts({ session }: { session: CallSession }) {
  const intl = useIntl()
  const format = useFormat()
  const note = useZoneNote()
  return (
    <Block title={intl.formatMessage({ id: 'discover.details.session' })}>
      <dl>
        <Fact label={intl.formatMessage({ id: 'discover.details.when' })}>
          <span className="first-letter:uppercase">
            {[sessionWhen(intl, format, session), note(session.startsAt)]
              .filter((part) => part !== undefined)
              .join(dot)}
          </span>
        </Fact>
        <Fact label={intl.formatMessage({ id: 'discover.details.confirmed' })}>
          {session.capacity === undefined ? (
            <FormattedMessage
              id="discover.details.confirmedValue.open"
              values={{ count: session.confirmed }}
            />
          ) : (session.booked ?? 0) > 0 ? (
            <FormattedMessage
              id="discover.details.confirmedValue.booked"
              values={{
                count: session.confirmed - (session.booked ?? 0),
                capacity: session.capacity,
                booked: session.booked ?? 0,
              }}
            />
          ) : (
            <FormattedMessage
              id="discover.details.confirmedValue"
              values={{ count: session.confirmed, capacity: session.capacity }}
            />
          )}
        </Fact>
        <Fact label={intl.formatMessage({ id: 'discover.details.length.session' })}>
          <FormattedMessage id="hub.minutes" values={{ minutes: session.matchMinutes }} />
        </Fact>
      </dl>
    </Block>
  )
}

/** From `callCompetitions`: names and counts, never who plays. */
function TeamFacts({ competition, teamId }: { competition: CallCompetition; teamId: TeamId }) {
  const intl = useIntl()
  const format = useFormat()
  const note = useZoneNote()
  /* The call's team's next games, up to three: the answer holds no more. */
  const upcoming = competition.next
  const team = competition.teams.find((row) => row.id === teamId)
  const names = new Map(
    competition.teams.map((row) => [row.id, competitionTeamName(intl, competition, row)]),
  )
  const max = competition.maxPlayers
  const count = team?.players ?? 0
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
                <li key={match.matchId} className="flex justify-between gap-3">
                  <span className="first-letter:uppercase">
                    {[format.shortDay(match.scheduledAt), note(match.scheduledAt)]
                      .filter((part) => part !== undefined)
                      .join(dot)}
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

function EntryFacts({ competition }: { competition: CallCompetition }) {
  const intl = useIntl()
  const format = useFormat()
  const note = useZoneNote()
  const first = competition.next[0]
  return (
    <>
      <Block title={intl.formatMessage({ id: 'discover.details.championship' })}>
        <dl>
          <Fact label={intl.formatMessage({ id: 'discover.details.starts' })}>
            {first === undefined ? (
              <FormattedMessage id="discover.details.starts.unknown" />
            ) : (
              <span className="first-letter:uppercase">
                {[format.day(first.scheduledAt), note(first.scheduledAt)]
                  .filter((part) => part !== undefined)
                  .join(dot)}
              </span>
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
