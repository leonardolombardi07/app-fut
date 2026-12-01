import { type Group } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useMemberships, usePlayers, useVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'
import { EntryPolicySummary } from './entry-policy'

/**
 * What everyone in the group should know about it: when and where it plays,
 * how, what it costs, who runs it and what it takes to join.
 */
export function OverviewTab({ group }: { group: Group }) {
  const intl = useIntl()
  const format = useFormat()
  const venues = useVenues()
  const memberships = useMemberships(group.id)
  const players = usePlayers()
  const byId = new Map(venues.map((venue) => [venue.id, venue]))
  const admins = memberships.flatMap((membership) =>
    membership.role === 'admin' ? (players.get(membership.playerId) ?? []) : [],
  )
  const regulars = memberships.filter((membership) => membership.role !== 'guest').length

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-x-10 2xl:grid-cols-3">
      <Section
        title={intl.formatMessage({ id: 'group.overview.when' })}
        action={
          <Link
            to="."
            search={{ aba: 'locais' }}
            className="text-sm font-semibold text-action underline-offset-4 hover:underline"
          >
            <FormattedMessage id="group.overview.seePlaces" />
          </Link>
        }
      >
        <Card className="divide-y divide-border py-1" data-testid="overview-slots">
          {group.slots.map((slot, index) => {
            const venue = byId.get(slot.venueId)
            const court = venue?.courts.find((row) => row.id === slot.courtId)
            return (
              <div key={slot.id} className="flex min-h-14 items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold">
                    <FormattedMessage
                      id="group.slot.when"
                      values={{
                        weekday: intl.formatMessage({ id: `weekday.${asWeekday(slot.weekday)}` }),
                        time: slot.startTime,
                      }}
                    />
                    {index === 0 && group.slots.length > 1 ? (
                      <Badge tone="positive">
                        <FormattedMessage id="group.slot.main" />
                      </Badge>
                    ) : null}
                  </p>
                  {venue ? (
                    <p className="truncate text-sm text-text-muted">
                      <Link
                        to="/app/campo/$venueId"
                        params={{ venueId: venue.id }}
                        className="underline-offset-4 hover:underline"
                      >
                        {venue.name}
                      </Link>
                      {court ? (
                        <>
                          {dot}
                          {court.name}
                        </>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              </div>
            )
          })}
        </Card>
      </Section>

      <Section title={intl.formatMessage({ id: 'group.overview.how' })}>
        <Card className="flex flex-col gap-2" data-testid="overview-how">
          <p className="text-sm text-text-muted">
            <FormattedMessage
              id="settings.fees.format"
              values={{
                format: intl.formatMessage({ id: `format.${group.format}` }),
                players: group.playersPerTeam,
              }}
            />
          </p>
          <p className="flex justify-between gap-3">
            <FormattedMessage id="settings.fees.monthly" />
            <span className="font-semibold tabular-nums">{format.money(group.monthlyFee)}</span>
          </p>
          <p className="flex justify-between gap-3">
            <FormattedMessage id="settings.fees.dropIn" />
            <span className="font-semibold tabular-nums">{format.money(group.dropInFee)}</span>
          </p>
          <p className="flex justify-between gap-3">
            <FormattedMessage id="group.overview.members" />
            <span className="font-semibold tabular-nums">{regulars}</span>
          </p>
          <p className="flex justify-between gap-3">
            <FormattedMessage id="group.overview.since" />
            <span className="font-semibold">
              {intl.formatDate(group.createdAt, { month: 'long', year: 'numeric' })}
            </span>
          </p>
        </Card>
      </Section>

      <Section title={intl.formatMessage({ id: 'group.overview.organizers' })}>
        <Card className="py-1">
          <ul className="divide-y divide-border" data-testid="overview-organizers">
            {admins.map((player) => (
              <PlayerRow key={player.id} player={player} />
            ))}
          </ul>
        </Card>
      </Section>

      <Section title={intl.formatMessage({ id: 'settings.entry.title' })}>
        <EntryPolicySummary group={group} />
      </Section>
    </div>
  )
}
