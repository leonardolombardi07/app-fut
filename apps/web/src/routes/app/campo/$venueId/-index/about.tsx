import { Amenity, Venue, VenueContact } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  Accessibility,
  AtSign,
  Beer,
  CarFront,
  ExternalLink,
  Flame,
  Globe,
  Lightbulb,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Shirt,
  ShowerHead,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { editVenue } from '@/lib/data'
import { Section } from '../../../-shared/screen'
import { instagramUrl, mapsUrl, phoneUrl, whatsappUrl } from '../-shared/links'

/* ------------------------------- Where it is ------------------------------- */

/** Address, the map and who keeps the page. The fields are edited in a sheet, each saved on leaving it. */
export function Where({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const [editing, setEditing] = useState(false)
  return (
    <Card className="flex flex-col gap-3" data-testid="venue-where">
      <div className="flex items-start gap-3">
        <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-text-muted" />
        <div className="min-w-0 flex-1">
          {venue.address === undefined ? null : <p className="font-semibold">{venue.address}</p>}
          <p className="text-text-muted">
            <FormattedMessage
              id="venue.where"
              values={{ neighborhood: venue.neighborhood, city: venue.city }}
            />
          </p>
        </div>
        {editable ? (
          <IconButton
            label={intl.formatMessage({ id: 'venue.details.edit' })}
            data-testid="details-edit"
            className="-mt-2 -mr-2"
            onClick={() => {
              setEditing(true)
            }}
          >
            <Pencil aria-hidden="true" className="size-5" />
          </IconButton>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={mapsUrl(venue)}
          target="_blank"
          rel="noreferrer"
          className={buttonClass({ variant: 'secondary', size: 'sm' })}
          data-testid="venue-maps"
        >
          <FormattedMessage id="venue.maps" />
          <ExternalLink aria-hidden="true" className="size-4" />
        </a>
        {venue.claim.kind === 'claimed' ? (
          <Badge tone="positive">
            <FormattedMessage id="venue.claim.official" />
          </Badge>
        ) : (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="venue.claim.community" />
          </p>
        )}
      </div>
      {editing ? (
        <DetailsSheet
          venue={venue}
          onClose={() => {
            setEditing(false)
          }}
        />
      ) : null}
    </Card>
  )
}

type DetailField = 'name' | 'neighborhood' | 'city' | 'address'

const detailLabel: Record<DetailField, MessageKey> = {
  name: 'venue.field.name',
  neighborhood: 'venue.field.neighborhood',
  city: 'venue.field.city',
  address: 'venue.field.address',
}

const detailSchema = {
  name: Venue.shape.name,
  neighborhood: Venue.shape.neighborhood,
  city: Venue.shape.city,
  address: Venue.shape.address.unwrap(),
} as const

function DetailsSheet({ venue, onClose }: { venue: Venue; onClose: () => void }) {
  const intl = useIntl()
  const fields: readonly DetailField[] = ['name', 'address', 'neighborhood', 'city']
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'venue.details.edit' })}
      description={intl.formatMessage({ id: 'venue.details.hint' })}
    >
      <div className="flex flex-col gap-4">
        {fields.map((field) => {
          const current = venue[field] ?? ''
          return (
            <TextField
              key={`${field}:${current}`}
              label={intl.formatMessage({ id: detailLabel[field] })}
              {...(field === 'address'
                ? { hint: intl.formatMessage({ id: 'venue.field.optional' }) }
                : {})}
              defaultValue={current}
              maxLength={field === 'address' ? 120 : 60}
              data-testid={`venue-${field}`}
              onBlur={(event) => {
                const text = event.target.value.trim()
                if (text === current) return
                if (field === 'address' && text === '') {
                  void editVenue({ venueId: venue.id, address: null })
                  return
                }
                const parsed = detailSchema[field].safeParse(text)
                if (!parsed.success) {
                  event.target.value = current
                  return
                }
                void editVenue({ venueId: venue.id, [field]: parsed.data })
              }}
            />
          )
        })}
      </div>
    </Sheet>
  )
}

/* -------------------------------- Amenities -------------------------------- */

const amenityIcon: Record<Amenity, LucideIcon> = {
  parking: CarFront,
  changingRooms: Shirt,
  showers: ShowerHead,
  lighting: Lightbulb,
  bar: Beer,
  barbecue: Flame,
  accessible: Accessibility,
}

/** What the venue has. Those who may edit tap the chips; each tap is saved. */
export function Amenities({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const has = new Set(venue.amenities)
  const shown = editable ? Amenity.options : Amenity.options.filter((amenity) => has.has(amenity))

  return (
    <Section title={intl.formatMessage({ id: 'venue.amenities' })}>
      {shown.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="venue.amenities.unknown" />
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2" data-testid="venue-amenities">
          {shown.map((amenity) => {
            const Icon = amenityIcon[amenity]
            const label = <FormattedMessage id={`venue.amenity.${amenity}`} />
            return (
              <li key={amenity}>
                {editable ? (
                  <Chip
                    active={has.has(amenity)}
                    data-testid={`amenity-${amenity}`}
                    onClick={() => {
                      const next = new Set(has)
                      if (next.has(amenity)) next.delete(amenity)
                      else next.add(amenity)
                      void editVenue({
                        venueId: venue.id,
                        amenities: Amenity.options.filter((option) => next.has(option)),
                      })
                    }}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    {label}
                  </Chip>
                ) : (
                  <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-semibold">
                    <Icon aria-hidden="true" className="size-4 text-text-muted" />
                    {label}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

/* --------------------------------- Contact --------------------------------- */

/** How to reach the venue: to book, or to ask before going. */
export function Contact({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const [editing, setEditing] = useState(false)
  const { phone, whatsapp, instagram, website } = venue.contact
  const any = phone !== undefined || instagram !== undefined || website !== undefined
  const link = buttonClass({ variant: 'secondary', size: 'sm' })

  return (
    <Section
      title={intl.formatMessage({ id: 'venue.contact' })}
      action={
        editable ? (
          <IconButton
            label={intl.formatMessage({ id: 'venue.contact.edit' })}
            data-testid="contact-edit"
            onClick={() => {
              setEditing(true)
            }}
          >
            <Pencil aria-hidden="true" className="size-5" />
          </IconButton>
        ) : null
      }
    >
      {any ? (
        <div className="flex flex-wrap gap-2" data-testid="venue-contact">
          {phone === undefined ? null : whatsapp === true ? (
            <a href={whatsappUrl(phone)} target="_blank" rel="noreferrer" className={link}>
              <MessageCircle aria-hidden="true" className="size-4" />
              <FormattedMessage id="venue.contact.whatsapp" />
            </a>
          ) : null}
          {phone === undefined ? null : (
            <a href={phoneUrl(phone)} className={link}>
              <Phone aria-hidden="true" className="size-4" />
              <FormattedMessage id="venue.contact.call" />
            </a>
          )}
          {instagram === undefined ? null : (
            <a href={instagramUrl(instagram)} target="_blank" rel="noreferrer" className={link}>
              <AtSign aria-hidden="true" className="size-4" />
              {instagram}
            </a>
          )}
          {website === undefined ? null : (
            <a href={website} target="_blank" rel="noreferrer" className={link}>
              <Globe aria-hidden="true" className="size-4" />
              <FormattedMessage id="venue.contact.website" />
            </a>
          )}
        </div>
      ) : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="venue.contact.unknown" />
        </p>
      )}
      {editing ? (
        <ContactSheet
          venue={venue}
          onClose={() => {
            setEditing(false)
          }}
        />
      ) : null}
    </Section>
  )
}

type ContactText = 'phone' | 'instagram' | 'website'

const contactSchema = {
  phone: VenueContact.shape.phone.unwrap(),
  instagram: VenueContact.shape.instagram.unwrap(),
  website: VenueContact.shape.website.unwrap(),
} as const

/** Strip what people type around a value: "+55 (21) 9...", "@handle". */
function clean(field: ContactText, text: string): string {
  const trimmed = text.trim()
  if (field === 'phone') return trimmed.replace(/\D/g, '')
  if (field === 'instagram') return trimmed.replace(/^@/, '')
  return trimmed
}

function ContactSheet({ venue, onClose }: { venue: Venue; onClose: () => void }) {
  const intl = useIntl()
  const contact = venue.contact
  const fields: readonly ContactText[] = ['phone', 'instagram', 'website']

  function save(next: VenueContact): void {
    void editVenue({ venueId: venue.id, contact: next })
  }

  /** The contact with one field set, or left out when cleared. */
  function withField(field: ContactText, value: string | undefined): VenueContact {
    const phone = field === 'phone' ? value : contact.phone
    const instagram = field === 'instagram' ? value : contact.instagram
    const website = field === 'website' ? value : contact.website
    const { whatsapp } = contact
    return {
      ...(phone === undefined ? {} : { phone }),
      /* WhatsApp is a fact about the phone: it goes with it. */
      ...(phone === undefined || whatsapp === undefined ? {} : { whatsapp }),
      ...(instagram === undefined ? {} : { instagram }),
      ...(website === undefined ? {} : { website }),
    }
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'venue.contact.edit' })}
    >
      <div className="flex flex-col gap-4">
        {fields.map((field) => {
          const current = contact[field] ?? ''
          return (
            <TextField
              key={`${field}:${current}`}
              label={intl.formatMessage({ id: `venue.contact.field.${field}` })}
              hint={intl.formatMessage({ id: `venue.contact.field.${field}.hint` })}
              defaultValue={current}
              inputMode={field === 'phone' ? 'tel' : field === 'website' ? 'url' : 'text'}
              data-testid={`contact-${field}`}
              onBlur={(event) => {
                const text = clean(field, event.target.value)
                if (text === current) return
                if (text === '') {
                  save(withField(field, undefined))
                  return
                }
                const parsed = contactSchema[field].safeParse(text)
                if (!parsed.success) {
                  event.target.value = current
                  return
                }
                save(withField(field, parsed.data))
              }}
            />
          )
        })}
        {contact.phone === undefined ? null : (
          <Switch
            label={intl.formatMessage({ id: 'venue.contact.field.whatsapp' })}
            checked={contact.whatsapp === true}
            onCheckedChange={(whatsapp) => {
              save({ ...contact, whatsapp })
            }}
          />
        )}
      </div>
    </Sheet>
  )
}
