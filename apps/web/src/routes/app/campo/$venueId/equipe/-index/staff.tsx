import { StaffRole, VenueStaff, type StaffId, type Venue } from '@repo/domain'
import { MessageCircle, Phone, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Tooltip } from '@/components/ui/tooltip'
import { newStaffId, removeVenueStaff, setVenueStaff } from '@/lib/data'
import { Section } from '../../../../-shared/screen'
import { phoneUrl, whatsappUrl } from '../../-shared/links'
import { Pencil } from 'lucide-react'

type Editing = { kind: 'closed' } | { kind: 'new' } | { kind: 'staff'; id: StaffId }

/**
 * Who works at the venue and how to reach them: who to call about a booking,
 * the lawn, a referee. A list the venue keeps, not accounts.
 */
export function Staff({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  const open =
    editing.kind === 'staff' ? venue.staff.find((row) => row.id === editing.id) : undefined

  return (
    <Section
      title={intl.formatMessage({ id: 'venue.staff' })}
      action={
        editable ? (
          <Button
            variant="ghost"
            size="sm"
            data-testid="staff-add"
            onClick={() => {
              setEditing({ kind: 'new' })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="venue.staff.add" />
          </Button>
        ) : null
      }
    >
      {venue.staff.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="venue.staff.empty" />
        </p>
      ) : (
        <ul
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3"
          data-testid="venue-staff"
        >
          {venue.staff.map((person) => {
            const call = intl.formatMessage({ id: 'venue.staff.call' }, { name: person.name })
            const chat = intl.formatMessage({ id: 'venue.staff.whatsapp' }, { name: person.name })
            return (
              <li key={person.id} className="min-w-0">
                <Card className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{person.name}</p>
                    <p className="truncate text-sm text-text-muted">
                      <FormattedMessage id={`venue.staff.role.${person.role}`} />
                    </p>
                  </div>
                  {person.phone === undefined ? null : (
                    <>
                      {person.whatsapp === true ? (
                        <Tooltip label={chat}>
                          <a
                            href={whatsappUrl(person.phone)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={chat}
                            className={buttonClass({ variant: 'ghost', size: 'sm' })}
                          >
                            <MessageCircle aria-hidden="true" className="size-5" />
                          </a>
                        </Tooltip>
                      ) : null}
                      <Tooltip label={call}>
                        <a
                          href={phoneUrl(person.phone)}
                          aria-label={call}
                          className={buttonClass({ variant: 'ghost', size: 'sm' })}
                        >
                          <Phone aria-hidden="true" className="size-5" />
                        </a>
                      </Tooltip>
                    </>
                  )}
                  {editable ? (
                    <IconButton
                      label={intl.formatMessage({ id: 'venue.staff.edit' }, { name: person.name })}
                      data-testid="staff-edit"
                      onClick={() => {
                        setEditing({ kind: 'staff', id: person.id })
                      }}
                    >
                      <Pencil aria-hidden="true" className="size-5" />
                    </IconButton>
                  ) : null}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      {editing.kind === 'closed' || (editing.kind === 'staff' && open === undefined) ? null : (
        <StaffSheet
          key={open?.id ?? 'new'}
          venue={venue}
          person={open}
          onClose={() => {
            setEditing({ kind: 'closed' })
          }}
        />
      )}
    </Section>
  )
}

type Draft = { name: string; role: StaffRole; phone: string; whatsapp: boolean }

/** Someone's name, role and phone, sent together: a phone half typed reaches nobody. */
function StaffSheet({
  venue,
  person,
  onClose,
}: {
  venue: Venue
  person: VenueStaff | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const [sending, setSending] = useState(false)
  const [tried, setTried] = useState(false)
  const [draft, setDraft] = useState<Draft>({
    name: person?.name ?? '',
    role: person?.role ?? 'reception',
    phone: person?.phone ?? '',
    whatsapp: person?.whatsapp ?? false,
  })
  const phone = draft.phone.replace(/\D/g, '')
  const parsed = VenueStaff.safeParse({
    id: person?.id ?? newStaffId(),
    name: draft.name,
    role: draft.role,
    ...(phone === '' ? {} : { phone, whatsapp: draft.whatsapp }),
  })
  const issues = parsed.success ? [] : parsed.error.issues.map((issue) => issue.path[0])

  function finish(command: Promise<boolean>): void {
    setSending(true)
    void command.then((applied) => {
      setSending(false)
      if (applied) onClose()
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: person ? 'venue.staff.edit.title' : 'venue.staff.add' })}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {person ? (
            <Button
              type="button"
              variant="danger"
              disabled={sending}
              data-testid="staff-remove"
              onClick={() => {
                finish(removeVenueStaff({ venueId: venue.id, staffId: person.id }))
              }}
            >
              <FormattedMessage id="venue.staff.remove" />
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" form={formId} disabled={sending} data-testid="staff-submit">
            <FormattedMessage id={person ? 'venue.rate.save' : 'venue.court.addSubmit'} />
          </Button>
        </div>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setTried(true)
          if (!parsed.success) return
          finish(setVenueStaff({ venueId: venue.id, staff: parsed.data }))
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'venue.court.name' })}
          required
          value={draft.name}
          maxLength={60}
          data-testid="staff-name"
          onChange={(event) => {
            setDraft({ ...draft, name: event.target.value })
          }}
          {...(tried && issues.includes('name')
            ? { error: intl.formatMessage({ id: 'venue.new.required' }) }
            : {})}
        />
        <Combobox<StaffRole>
          label={intl.formatMessage({ id: 'venue.staff.role' })}
          required
          value={draft.role}
          options={StaffRole.options.map((role) => ({
            value: role,
            label: intl.formatMessage({ id: `venue.staff.role.${role}` }),
          }))}
          onValueChange={(role) => {
            setDraft({ ...draft, role })
          }}
        />
        <TextField
          label={intl.formatMessage({ id: 'venue.contact.field.phone' })}
          hint={intl.formatMessage({ id: 'venue.contact.field.phone.hint' })}
          type="tel"
          inputMode="tel"
          value={draft.phone}
          data-testid="staff-phone"
          onChange={(event) => {
            setDraft({ ...draft, phone: event.target.value })
          }}
          {...(tried && issues.includes('phone')
            ? { error: intl.formatMessage({ id: 'venue.staff.phone.error' }) }
            : {})}
        />
        <Switch
          label={intl.formatMessage({ id: 'venue.contact.field.whatsapp' })}
          checked={draft.whatsapp}
          disabled={phone === ''}
          onCheckedChange={(whatsapp) => {
            setDraft({ ...draft, whatsapp })
          }}
        />
      </form>
    </Sheet>
  )
}
