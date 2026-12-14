import { courtPlayedOn, slotMinutes, type Group, type UsualSlot, type Venue } from '@repo/domain'
import { MoreVertical, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { removeGroupSlot, setMainSlot, useGroupVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { CourtSummary } from '../../../../-shared/places/court-format'
import { Section } from '../../../../-shared/screen'
import { GroupDefaultMark } from '../../../-shared/group-default-mark'
import { SlotSheet } from './slot-sheet'

type Editing = { kind: 'closed' } | { kind: 'new' } | { kind: 'slot'; slot: UsualSlot }

/**
 * The group's "Dias de pelada": its usual days, each with its venue, court,
 * length and team size. The first is the main one, which new peladas start
 * from. Mounted as is by the group's about screen; its props stay stable.
 */
export function UsualDays({
  group,
  editable,
  title,
  help,
  footer,
}: {
  group: Group
  /** `group.edit`: adds, edits, removes and picks the main day. */
  editable: boolean
  /** Default: "Dias de pelada". */
  title?: string
  /** Default: these are the usual days, and each pelada may differ. */
  help?: string
  footer?: ReactNode
}) {
  const intl = useIntl()
  const venues = useGroupVenues(group.id)
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  const byId = new Map(venues.map((venue) => [venue.id, venue]))
  /* A face has none: the usual days are the group's (the owner, 2026-12-11). */
  const slots = group.slots ?? []
  /* A day being edited is read from the group, so a change from elsewhere shows at once. */
  const open =
    editing.kind === 'slot' ? slots.find((slot) => slot.id === editing.slot.id) : undefined

  return (
    <Section
      title={title ?? intl.formatMessage({ id: 'group.slots.title' })}
      help={help ?? intl.formatMessage({ id: 'group.slots.hint' })}
      mark={<GroupDefaultMark />}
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
      {group.slots === undefined ? (
        <p className="text-sm text-text-muted" data-testid="group-slots-members">
          <FormattedMessage id="about.days.members" />
        </p>
      ) : null}
      <ul className="flex flex-col gap-2" data-testid="group-slots">
        {slots.map((slot, index) => (
          <li key={slot.id}>
            <SlotCard
              slot={slot}
              venue={byId.get(slot.venueId)}
              main={index === 0 && slots.length > 1}
              first={index === 0}
              editable={editable}
              lonely={slots.length === 1}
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
      {footer}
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
    </Section>
  )
}

function SlotCard({
  slot,
  venue,
  main,
  first,
  editable,
  lonely,
  onEdit,
  onMain,
  onRemove,
}: {
  slot: UsualSlot
  venue: Venue | undefined
  /** Badged as the main day: only worth saying when there are several. */
  main: boolean
  /** Already the main day. */
  first: boolean
  editable: boolean
  /** The only day: it cannot be removed. */
  lonely: boolean
  onEdit: () => void
  onMain: () => void
  onRemove: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const court = venue?.courts.find((row) => row.id === slot.courtId)
  /* What is played that day: the court named, else the venue's first. */
  const played = venue === undefined ? undefined : courtPlayedOn([slot], [venue])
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
              id="group.slot.whenFor"
              values={{
                weekday: intl.formatMessage({ id: `weekday.${asWeekday(slot.weekday)}` }),
                time: slot.startTime,
                length: format.duration(slotMinutes(slot)),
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
        {played === undefined ? null : (
          <div
            className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm text-text-muted"
            data-testid="slot-court-facts"
          >
            {/* A day that names no court is read from the venue's first: say which. */}
            {court === undefined ? (
              <span>
                {played.name}
                {dot}
              </span>
            ) : null}
            <CourtSummary court={played} size={slot.playersPerTeam} />
            {/* The day's own number, not the court's: said so beside it. */}
            {slot.playersPerTeam === undefined ? null : (
              <Badge tone="neutral">
                <FormattedMessage id="group.slot.size.badge" />
              </Badge>
            )}
          </div>
        )}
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
        <MenuItem onSelect={onMain} disabled={first}>
          <FormattedMessage id="group.slot.makeMain" />
        </MenuItem>
        <MenuItem onSelect={onRemove} disabled={lonely} tone="danger">
          <FormattedMessage id="group.slot.remove" />
        </MenuItem>
      </Menu>
    </Card>
  )
}
