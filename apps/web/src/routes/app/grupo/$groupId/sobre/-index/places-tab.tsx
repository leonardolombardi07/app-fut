import { usualVenueIds, type Group, type UsualSlot, type Venue } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight, MapPin, MoreVertical, Plus } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { removeGroupSlot, setMainSlot, useVenues } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { Section } from '../../../../-shared/screen'
import { SlotSheet } from './slot-sheet'

/** Which sheet is open: a new day, or one of the group's. */
type Editing = { kind: 'closed' } | { kind: 'new' } | { kind: 'slot'; slot: UsualSlot }

/**
 * Where and when the group plays: its usual days (the first is the main one,
 * which new sessions start from) and the venues they are at. Everyone sees
 * them; organizers change them.
 */
export function PlacesTab({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const venues = useVenues()
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  const byId = new Map(venues.map((venue) => [venue.id, venue]))
  const usual = usualVenueIds(group).flatMap((id) => byId.get(id) ?? [])
  /* A day being edited is read from the group, so a change from elsewhere shows at once. */
  const open =
    editing.kind === 'slot' ? group.slots.find((slot) => slot.id === editing.slot.id) : undefined

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-x-10">
      <Section
        title={intl.formatMessage({ id: 'group.slots.title' })}
        action={
          editable ? (
            <Button
              variant="ghost"
              size="sm"
              data-testid="slot-add"
              onClick={() => {
                setEditing({ kind: 'new' })
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="group.slot.add" />
            </Button>
          ) : null
        }
      >
        <ul className="flex flex-col gap-2" data-testid="group-slots">
          {group.slots.map((slot, index) => (
            <li key={slot.id}>
              <SlotCard
                slot={slot}
                venue={byId.get(slot.venueId)}
                main={index === 0}
                editable={editable}
                lonely={group.slots.length === 1}
                onEdit={() => {
                  setEditing({ kind: 'slot', slot })
                }}
                onMain={() => {
                  void setMainSlot({ groupId: group.id, slotId: slot.id })
                }}
                onRemove={() => {
                  void removeGroupSlot({ groupId: group.id, slotId: slot.id })
                }}
              />
            </li>
          ))}
        </ul>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="group.slots.hint" />
        </p>
      </Section>

      <Section title={intl.formatMessage({ id: 'group.venues.title' })}>
        <ul className="grid grid-cols-1 gap-2" data-testid="group-venues">
          {usual.map((venue) => (
            <li key={venue.id}>
              <VenueCard venue={venue} />
            </li>
          ))}
        </ul>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="group.venues.hint" />
        </p>
      </Section>

      {editing.kind === 'closed' || (editing.kind === 'slot' && open === undefined) ? null : (
        <SlotSheet
          key={editing.kind === 'slot' ? editing.slot.id : 'new'}
          group={group}
          slot={open}
          open
          onOpenChange={(next) => {
            if (!next) setEditing({ kind: 'closed' })
          }}
        />
      )}
    </div>
  )
}

function SlotCard({
  slot,
  venue,
  main,
  editable,
  lonely,
  onEdit,
  onMain,
  onRemove,
}: {
  slot: UsualSlot
  venue: Venue | undefined
  main: boolean
  editable: boolean
  /** The only day: it cannot be removed. */
  lonely: boolean
  onEdit: () => void
  onMain: () => void
  onRemove: () => void
}) {
  const intl = useIntl()
  const court = venue?.courts.find((row) => row.id === slot.courtId)
  const body = (
    <>
      <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-surface-muted">
        <span className="text-xs font-semibold text-text-muted uppercase">
          <FormattedMessage id={`weekday.short.${asWeekday(slot.weekday)}`} />
        </span>
        <span className="text-sm font-semibold tabular-nums">{slot.startTime}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
          <span>
            <FormattedMessage
              id="group.slot.when"
              values={{
                weekday: intl.formatMessage({ id: `weekday.${asWeekday(slot.weekday)}` }),
                time: slot.startTime,
              }}
            />
          </span>
          {main ? (
            <Badge tone="positive">
              <FormattedMessage id="group.slot.main" />
            </Badge>
          ) : null}
        </p>
        <p className="truncate text-sm text-text-muted">
          {venue?.name}
          {court ? (
            <>
              {dot}
              {court.name}
            </>
          ) : null}
        </p>
      </div>
    </>
  )

  if (!editable) {
    return <Card className="flex items-center gap-3">{body}</Card>
  }
  return (
    <Card className="flex items-center gap-1 p-0">
      {/* The whole card opens the day; the menu beside it has the rest. */}
      <button
        type="button"
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-2xl p-4 text-left hover:bg-surface-muted"
        data-testid="slot-edit"
        onClick={onEdit}
      >
        {body}
      </button>
      <Menu
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'group.slot.more' })}
            className="mr-2"
            data-testid="slot-menu"
          >
            <MoreVertical aria-hidden="true" />
          </IconButton>
        }
      >
        <MenuItem onSelect={onEdit}>
          <FormattedMessage id="group.slot.edit" />
        </MenuItem>
        <MenuItem onSelect={onMain} disabled={main}>
          <FormattedMessage id="group.slot.makeMain" />
        </MenuItem>
        <MenuItem onSelect={onRemove} disabled={lonely} tone="danger">
          <FormattedMessage id="group.slot.remove" />
        </MenuItem>
      </Menu>
    </Card>
  )
}

/** A venue the group plays at; the whole card opens its page. */
function VenueCard({ venue }: { venue: Venue }) {
  const intl = useIntl()
  const formats = [...new Set(venue.courts.map((court) => court.format))]
  return (
    <Link
      to="/app/campo/$venueId"
      params={{ venueId: venue.id }}
      data-testid="group-venue-card"
      className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface p-4 hover:bg-surface-muted"
    >
      <MapPin aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{venue.name}</p>
        <p className="truncate text-sm text-text-muted">
          {venue.address ?? (
            <FormattedMessage
              id="venue.where"
              values={{ neighborhood: venue.neighborhood, city: venue.city }}
            />
          )}
        </p>
        <p className="truncate text-sm text-text-muted">
          <FormattedMessage id="venue.courts.count" values={{ count: venue.courts.length }} />
          {dot}
          {intl.formatList(formats.map((format) => intl.formatMessage({ id: `format.${format}` })))}
        </p>
      </div>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </Link>
  )
}
