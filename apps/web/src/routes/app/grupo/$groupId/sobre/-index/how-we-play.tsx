import {
  centavos,
  courtPlayedOn,
  parseCentavos,
  rotationRulesOf,
  shortNameOf,
  type Centavos,
  type Court,
  type Group,
  type Venue,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { TextField } from '@/components/ui/field'
import { setGroupFees, setGroupRotation, useMemberships, useVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { courtFacts } from '../../../../-shared/places/court-facts'
import { RotationRulesFields } from '../../../../-shared/rotation-rules-fields'
import { Section } from '../../../../-shared/screen'
import { type Can } from '../../../../-shared/group-tabs'

type Fee = 'monthlyFee' | 'dropInFee'

const feeLabel = {
  monthlyFee: 'settings.fees.monthly',
  dropInFee: 'settings.fees.dropIn',
} as const satisfies Record<Fee, MessageKey>

/**
 * How the group plays and what it costs. Read as facts by everyone; an
 * organizer changes each fact in place, live, gated by its own permission.
 *
 * The format and the team size are not the group's: they are read from the
 * courts of its usual days and changed on the venue's page, by whoever may
 * edit the venue.
 */
export function HowWePlay({ group, can }: { group: Group; can: Can }) {
  const intl = useIntl()
  const format = useFormat()
  const venues = useVenues()
  const memberships = useMemberships(group.id)
  const regulars = memberships.filter((membership) => membership.role !== 'guest').length
  const defaults = can('session.manage')
  const fees = can('ledger.edit')
  const rotation = rotationRulesOf(undefined, group)
  const courts = usualCourts(group, venues)

  return (
    <>
      <Section
        title={intl.formatMessage({ id: 'group.overview.how' })}
        help={intl.formatMessage({ id: 'group.overview.courts.help' })}
      >
        {courts.length === 0 ? (
          <Card data-testid="overview-how">
            <p className="text-sm text-text-muted">
              <FormattedMessage id="group.overview.courts.none" />
            </p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="overview-how">
            {courts.map(({ venue, court }) => (
              <li key={court.id}>
                {/* The whole card opens the venue's courts, where these are set. */}
                <Link
                  to="/app/campo/$venueId/campos"
                  params={{ venueId: venue.id }}
                  data-testid="overview-court"
                  className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface p-4 hover:bg-surface-muted"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{courtFacts(intl, court).join(dot)}</p>
                    <p className="truncate text-sm text-text-muted">
                      {court.name}
                      {dot}
                      {venue.name}
                    </p>
                  </div>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={intl.formatMessage({ id: 'group.overview.fees' })}>
        <Card className="flex flex-col gap-3" data-testid="overview-fees">
          {fees ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FeeField group={group} fee="monthlyFee" />
              <FeeField group={group} fee="dropInFee" />
            </div>
          ) : (
            <>
              <p className="flex justify-between gap-3">
                <FormattedMessage id="settings.fees.monthly" />
                <span className="font-semibold tabular-nums">{format.money(group.monthlyFee)}</span>
              </p>
              <p className="flex justify-between gap-3">
                <FormattedMessage id="settings.fees.dropIn" />
                <span className="font-semibold tabular-nums">{format.money(group.dropInFee)}</span>
              </p>
            </>
          )}
        </Card>
      </Section>

      {/* How the next match is prepared: every pelada follows it until it sets rules of its own. */}
      <Section
        title={intl.formatMessage({ id: 'rotation.title' })}
        help={intl.formatMessage({ id: 'rotation.about.text' })}
      >
        <Card data-testid="overview-rotation">
          {/* All five rules for everyone; only who manages peladas changes them. */}
          <RotationRulesFields
            testId="group-rotation"
            value={rotation}
            disabled={!defaults}
            onChange={(next) => {
              void setGroupRotation({ groupId: group.id, rotation: next })
            }}
          />
        </Card>
      </Section>

      <Section title={intl.formatMessage({ id: 'group.overview.about' })}>
        <Card className="flex flex-col gap-2" data-testid="overview-about">
          {/* What the group is called where its name does not fit; set with its look, in the settings. */}
          <p className="flex justify-between gap-3">
            <FormattedMessage id="settings.identity.shortName" />
            <span className="truncate font-semibold">{shortNameOf(group)}</span>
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
    </>
  )
}

/** The courts of the group's usual days, the main day's first, each once. */
function usualCourts(
  group: Pick<Group, 'slots'>,
  venues: readonly Venue[],
): { venue: Venue; court: Court }[] {
  const seen = new Set<Court['id']>()
  return group.slots.flatMap((slot) => {
    const venue = venues.find((row) => row.id === slot.venueId)
    const court = courtPlayedOn([slot], venues)
    if (venue === undefined || court === undefined || seen.has(court.id)) return []
    seen.add(court.id)
    return [{ venue, court }]
  })
}

/** One price, typed in reais and saved on leaving the field, like the group's name. */
function FeeField({ group, fee }: { group: Group; fee: Fee }) {
  const intl = useIntl()
  const format = useFormat()
  const current = group[fee]
  const shown = format.money(current)

  function save(value: Centavos): void {
    void setGroupFees(
      fee === 'monthlyFee'
        ? { groupId: group.id, monthlyFee: value }
        : { groupId: group.id, dropInFee: value },
    )
  }

  return (
    <TextField
      /* A change from elsewhere shows at once. */
      key={current}
      label={intl.formatMessage({ id: feeLabel[fee] })}
      help={intl.formatMessage({ id: 'group.overview.fees.hint' })}
      inputMode="decimal"
      defaultValue={shown}
      data-testid={`group-${fee}`}
      onBlur={(event) => {
        const typed = event.target.value
        /* Emptied: free. */
        const value = typed.trim() === '' ? centavos(0) : parseCentavos(typed)
        if (value === undefined || value < 0) {
          event.target.value = shown
          return
        }
        if (value !== current) save(value)
        else event.target.value = shown
      }}
    />
  )
}
