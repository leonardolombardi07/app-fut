import { displayName, type Venue, type VenueChangeKind } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import {
  useOwnSubjects,
  useMembershipsOf,
  useNow,
  useLoadedPlayers,
  useVenueChanges,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { GroupMark } from '../../../-shared/group-mark'
import { Section } from '../../../-shared/screen'
import { type Agenda } from '../-shared/use-agenda'

/** Name and days only: a venue page never shows a group's members or money. */
export function WhoPlays({ venue, agenda }: { venue: Venue; agenda: Agenda }) {
  const intl = useIntl()
  /* Groups with usual days here, as the agenda tells them: the viewer's own (all, to managers). */
  const groups = [...agenda.groups.values()].filter((group) => group.slots.length > 0)

  return (
    <Section title={intl.formatMessage({ id: 'venue.groups' })}>
      {groups.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="venue.groups.empty" />
        </p>
      ) : (
        <Card className="py-1">
          <ul className="divide-y divide-border" data-testid="venue-groups">
            {groups.map((group) => (
              <li key={group.id} className="flex min-h-14 items-center gap-3 py-2">
                <GroupMark group={group} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{group.name}</p>
                  <p className="text-sm text-text-muted">
                    {intl.formatList(
                      group.slots
                        .filter((slot) => slot.venueId === venue.id)
                        .map((slot) =>
                          intl.formatMessage(
                            { id: 'venue.groups.when' },
                            {
                              weekday: intl.formatMessage({
                                id: `weekday.${asWeekday(slot.weekday)}`,
                              }),
                              time: slot.startTime,
                            },
                          ),
                        ),
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Section>
  )
}

/** Only the viewer's own groups' sessions, and the championships here, whose pages are public. */
export function ComingUp({ venue, agenda }: { venue: Venue; agenda: Agenda }) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const memberships = useMembershipsOf(viewer.playerId, useOwnSubjects())
  const mine = new Set(memberships.map((membership) => membership.groupId))
  const from = useNow()

  /* The peladas set here, from the agenda: every group's, of which the viewer's own are shown. */
  const upcoming = [...agenda.sessions.values()]
    .filter(
      (session) =>
        session.venueId === venue.id &&
        mine.has(session.groupId) &&
        session.status === 'scheduled' &&
        session.startsAt >= from,
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 5)
  /* The championships here, from every group: their pages are public. */
  const running = [...agenda.competitions.values()].filter(
    (competition) => competition.here && competition.status === 'running',
  )

  if (upcoming.length === 0 && running.length === 0) return null
  const row = 'flex min-h-14 items-center gap-3 rounded-xl py-2 -mx-2 px-2 hover:bg-surface-muted'

  return (
    <Section title={intl.formatMessage({ id: 'venue.upcoming' })}>
      <Card className="py-1">
        <ul className="divide-y divide-border" data-testid="venue-upcoming">
          {upcoming.map((session) => {
            const group = agenda.groups.get(session.groupId)?.name
            return (
              /* The row opens the pelada; its group, named below, is a way of its own. */
              <li key={session.id} className="relative">
                <div className={row}>
                  <div className="min-w-0 flex-1">
                    <Link
                      to="/app/pelada/$sessionId"
                      params={{ sessionId: session.id }}
                      data-testid={`venue-upcoming-${session.id}`}
                      className="block truncate font-semibold outline-none first-letter:uppercase after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-action"
                    >
                      {format.day(session.startsAt)}
                      {dot}
                      {format.time(session.startsAt)}
                    </Link>
                    <p className="truncate text-sm text-text-muted">
                      {group === undefined ? null : (
                        <Link
                          to="/app/grupo/$groupId"
                          params={{ groupId: session.groupId }}
                          data-testid={`venue-upcoming-${session.id}-group`}
                          className="relative z-10 rounded underline decoration-border underline-offset-4 hover:text-text hover:decoration-current focus-visible:outline-2 focus-visible:outline-action"
                        >
                          {group}
                        </Link>
                      )}
                      {group !== undefined && session.name !== undefined ? dot : null}
                      {session.name}
                    </p>
                  </div>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
                </div>
              </li>
            )
          })}
          {running.map((competition) => (
            <li key={competition.id}>
              <Link
                to="/c/$address"
                params={{ address: competition.slug ?? competition.id }}
                className={row}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{competition.name}</p>
                  <p className="truncate text-sm text-text-muted">
                    <FormattedMessage id="venue.upcoming.championship" />
                  </p>
                </div>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  )
}

const changeLabel: Record<VenueChangeKind, MessageKey> = {
  created: 'venue.changes.created',
  details: 'venue.changes.details',
  hours: 'venue.changes.hours',
  amenities: 'venue.changes.amenities',
  contact: 'venue.changes.contact',
  court: 'venue.changes.court',
  courtRemoved: 'venue.changes.courtRemoved',
  location: 'venue.changes.location',
  staff: 'venue.changes.staff',
  pricing: 'venue.changes.pricing',
}

/** The accountability for letting groups edit this shared page. */
export function Changes({ venue }: { venue: Venue }) {
  const intl = useIntl()
  const format = useFormat()
  const changes = useVenueChanges(venue.id).slice(0, 8)
  const players = useLoadedPlayers()
  if (changes.length === 0) return null

  return (
    <Section title={intl.formatMessage({ id: 'venue.changes' })}>
      <ul className="flex flex-col gap-2 text-sm" data-testid="venue-changes">
        {changes.map((change) => {
          const by = players.get(change.by)
          const court = venue.courts.find((row) => row.id === change.courtId)
          return (
            <li key={change.id} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                <FormattedMessage
                  id={changeLabel[change.kind]}
                  values={{
                    who: by ? displayName(by) : intl.formatMessage({ id: 'venue.changes.someone' }),
                    court: court?.name ?? '',
                  }}
                />
              </span>
              <span className="shrink-0 text-text-muted">{format.date(change.at)}</span>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
