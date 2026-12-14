import {
  displayName,
  groupTimeZone,
  inviteState,
  rotationRulesOf,
  shortNameOf,
  type Group,
  type Standing,
} from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import {
  coreSubject,
  setGroupTimeZone,
  useInvites,
  useMemberships,
  useNow,
  usePlayers,
  useGroupVenues,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { GroupMark } from '../../../../-shared/group-mark'
import { type Can } from '../../../../-shared/group-tabs'
import { Faces } from '../../../../-shared/stats/faces'
import { useZoneName, useZoneOptions } from '../../../../-shared/time-zones'
import { entryRuleCount } from './entry-policy'
import { LedgerFigures } from './ledger-tab'
import { FirstAction, SummaryCard } from './summary-card'

/**
 * Every other tab summed up, in the tabs' order, each card opening its tab. A
 * part with nothing in it says so, and offers its first step to who may take
 * it; it never leaves the grid.
 */
export function OverviewTab({
  group,
  can,
  standing,
}: {
  group: Group
  can: Can
  standing: Standing
}) {
  return (
    <div className="grid grid-cols-1 gap-4 @2xl/screen:grid-cols-2 @6xl/screen:grid-cols-3">
      <Days group={group} editable={can('group.edit')} />
      <Rotation group={group} />
      <Organizers group={group} outside={standing === 'outsider'} />
      <Fees group={group} editable={can('ledger.edit')} />
      <Look group={group} />
      <Access group={group} invites={can('session.manage')} />
      <SummaryCard tab="caixa">
        <LedgerFigures group={group} standing={standing} />
      </SummaryCard>
      <Clock group={group} editable={can('group.edit')} />
    </div>
  )
}

/**
 * The time zone the group's days are kept in. Set here, as it is the group's
 * own and belongs to no other tab; everyone else reads it.
 */
function Clock({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const nameOf = useZoneName()
  const zone = groupTimeZone(group)
  const zoneOptions = useZoneOptions(zone)
  const label = intl.formatMessage({ id: 'about.timeZone' })
  const help = intl.formatMessage({ id: 'about.timeZone.help' })

  return (
    <div
      className="flex h-full flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
      data-testid="about-time-zone"
    >
      {editable ? (
        <Combobox
          label={label}
          help={help}
          value={zone}
          options={zoneOptions}
          data-testid="about-time-zone-field"
          onValueChange={(timeZone) => {
            if (timeZone !== zone) void setGroupTimeZone({ groupId: group.id, timeZone })
          }}
        />
      ) : (
        <>
          <span className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
            <FieldHelp label={label} help={help} />
          </span>
          <span className="text-sm">{nameOf(zone)}</span>
        </>
      )}
    </div>
  )
}

/** A fact and its value on one line. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="flex justify-between gap-3">
      <span className="text-text-muted">{label}</span>
      <span className="min-w-0 truncate text-right font-semibold">{children}</span>
    </span>
  )
}

function Days({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const venues = useGroupVenues(group.id)
  const byId = new Map(venues.map((venue) => [venue.id, venue]))
  /* A face has none: the usual days are the group's (the owner, 2026-12-11). */
  const slots = group.slots ?? []

  return (
    <SummaryCard tab="dias">
      {group.slots === undefined ? (
        <span className="text-text-muted" data-testid="about-days-members">
          <FormattedMessage id="about.days.members" />
        </span>
      ) : slots.length === 0 ? (
        <>
          <span className="text-text-muted">
            <FormattedMessage id="about.days.none" />
          </span>
          {editable ? (
            <FirstAction>
              <FormattedMessage id="about.days.add" />
            </FirstAction>
          ) : null}
        </>
      ) : (
        slots.map((slot) => {
          const venue = byId.get(slot.venueId)
          return (
            <span key={slot.id} className="truncate">
              <span className="font-semibold">
                <FormattedMessage
                  id="group.slot.when"
                  values={{
                    weekday: intl.formatMessage({ id: `weekday.${asWeekday(slot.weekday)}` }),
                    time: slot.startTime,
                  }}
                />
              </span>
              {venue === undefined ? null : (
                <span className="text-text-muted">
                  {dot}
                  {venue.name}
                </span>
              )}
            </span>
          )
        })
      )}
    </SummaryCard>
  )
}

/** The rules as the next match reads them; what only counts under "quem ganha fica" only then. */
function Rotation({ group }: { group: Group }) {
  const intl = useIntl()
  const rules = rotationRulesOf(undefined, group)
  const winnerStays = rules.rule === 'winnerStays'

  return (
    <SummaryCard tab="rodizio">
      <span className="font-semibold">
        <FormattedMessage id={`rotation.rule.${rules.rule}`} />
      </span>
      {winnerStays ? (
        <Row label={intl.formatMessage({ id: 'rotation.draw' })}>
          <FormattedMessage id={`rotation.draw.${rules.draw}`} />
        </Row>
      ) : null}
      {winnerStays && rules.winLimit !== undefined ? (
        <Row label={intl.formatMessage({ id: 'rotation.winLimit.count' })}>{rules.winLimit}</Row>
      ) : null}
      <Row label={intl.formatMessage({ id: 'rotation.leaves' })}>
        <FormattedMessage id={`rotation.leaves.${rules.leaves}`} />
      </Row>
      <Row label={intl.formatMessage({ id: 'rotation.enters' })}>
        <FormattedMessage id={`rotation.enters.${rules.enters}`} />
      </Row>
      {rules.goalLimit === undefined ? null : (
        <Row label={intl.formatMessage({ id: 'rotation.goalLimit' })}>
          <FormattedMessage
            id="rotation.goalLimit.summary"
            values={{ goals: rules.goalLimit.goals, first: rules.goalLimit.first ?? 'same' }}
          />
        </Row>
      )}
    </SummaryCard>
  )
}

/** Someone outside (on the page from a day they were hired for) is sent no members: the card says so. */
function Organizers({ group, outside }: { group: Group; outside: boolean }) {
  if (outside) {
    return (
      <SummaryCard tab="organizadores">
        <span className="text-text-muted" data-testid="about-people-members">
          <FormattedMessage id="about.people.members" />
        </span>
      </SummaryCard>
    )
  }
  return <OrganizersSummary group={group} />
}

function OrganizersSummary({ group }: { group: Group }) {
  const intl = useIntl()
  const memberships = useMemberships(group.id)
  const players = usePlayers([coreSubject(group.id)])
  const admins = memberships.filter((membership) => membership.role === 'admin')
  const members = memberships.filter((membership) => membership.role !== 'guest').length
  const names = admins.flatMap((membership) => {
    const player = players.get(membership.playerId)
    return player === undefined ? [] : [displayName(player)]
  })

  return (
    <SummaryCard tab="organizadores">
      <span className="flex items-center gap-3">
        <Faces ids={admins.map((membership) => membership.playerId)} players={players} />
        <span className="min-w-0 font-semibold">{intl.formatList(names)}</span>
      </span>
      <span className="text-text-muted">
        <FormattedMessage id="nav.card.about.members" values={{ count: members }} />
      </span>
    </SummaryCard>
  )
}

function Fees({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const format = useFormat()
  const free = group.monthlyFee === 0 && group.dropInFee === 0

  return (
    <SummaryCard tab="valores">
      {free ? (
        <>
          <span className="text-text-muted">
            <FormattedMessage id="about.fees.none" />
          </span>
          {editable ? (
            <FirstAction>
              <FormattedMessage id="about.fees.set" />
            </FirstAction>
          ) : null}
        </>
      ) : (
        <>
          <Row label={intl.formatMessage({ id: 'settings.fees.monthly' })}>
            <span className="tabular-nums">{format.money(group.monthlyFee)}</span>
          </Row>
          <Row label={intl.formatMessage({ id: 'settings.fees.dropIn' })}>
            <span className="tabular-nums">{format.money(group.dropInFee)}</span>
          </Row>
        </>
      )}
    </SummaryCard>
  )
}

function Look({ group }: { group: Group }) {
  const intl = useIntl()

  return (
    <SummaryCard tab="visual">
      <span className="flex items-center gap-3">
        <GroupMark group={group} size="sm" zoomable={false} />
        <span className="min-w-0 truncate font-semibold">{group.name}</span>
      </span>
      <Row label={intl.formatMessage({ id: 'settings.identity.shortName' })}>
        {shortNameOf(group)}
      </Row>
      <Row label={intl.formatMessage({ id: 'group.overview.since' })}>
        {intl.formatDate(group.createdAt, { month: 'long', year: 'numeric' })}
      </Row>
    </SummaryCard>
  )
}

function Access({ group, invites }: { group: Group; invites: boolean }) {
  const rules = entryRuleCount(group)

  return (
    <SummaryCard tab="autorizacoes">
      <span className="font-semibold">
        {rules === 0 ? (
          <FormattedMessage id="settings.entry.summary.open" />
        ) : (
          <FormattedMessage id="settings.entry.summary.rules" values={{ count: rules }} />
        )}
      </span>
      {/* The links are the organizers' own: anyone else reads only the rules. */}
      {invites ? <OpenInvites group={group} /> : null}
    </SummaryCard>
  )
}

function OpenInvites({ group }: { group: Group }) {
  const at = useNow()
  const invites = useInvites(group.id)
  const open = invites.filter((invite) => inviteState(invite, at) === 'open').length

  return open === 0 ? (
    <FirstAction>
      <FormattedMessage id="about.access.invites.create" />
    </FirstAction>
  ) : (
    <span className="text-text-muted">
      <FormattedMessage id="about.access.invites.open" values={{ count: open }} />
    </span>
  )
}
