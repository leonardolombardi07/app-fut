import { type Venue, type VenueId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ExternalLink, Eye } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { useVenue } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { useMayEditVenue } from './court-chips'
import { CourtsEditor } from './courts-editor'
import { PlaceMap } from './place-map'

/*
 * A venue looked at from inside a form that picks it: its facts, its courts
 * and its map in a sheet over the form, which stays as it was underneath. The
 * whole page opens in another tab. Whoever may edit the venue changes its
 * courts right here, live.
 */

/**
 * The control beside a picked venue that opens it. A sibling of the row's own
 * button, never inside it, so picking and looking never fight.
 */
export function VenuePreviewButton({ venue, testId }: { venue: Venue; testId?: string }) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: 'places.venue.open' }, { venue: venue.name })}
        aria-haspopup="dialog"
        data-testid={testId ?? `venue-preview-${venue.id}`}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Eye aria-hidden="true" className="size-5" />
      </IconButton>
      <WhileOpen open={open}>
        <VenuePreviewSheet venueId={venue.id} open={open} onOpenChange={setOpen} />
      </WhileOpen>
    </>
  )
}

function VenuePreviewSheet({
  venueId,
  open,
  onOpenChange,
}: {
  venueId: VenueId
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  /* Read live, so a court changed here or elsewhere shows at once. */
  const venue = useVenue(venueId)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={venue?.name ?? ''}
      testId="venue-preview-sheet"
      footer={
        <Link
          to="/app/campo/$venueId"
          params={{ venueId }}
          target="_blank"
          rel="noreferrer"
          className={buttonClass({ variant: 'secondary', fullWidth: true })}
          data-testid="venue-preview-page"
        >
          <FormattedMessage id="places.venue.page" />
          <ExternalLink aria-hidden="true" className="size-4" />
          <span className="sr-only">
            <FormattedMessage id="places.venue.newTab" />
          </span>
        </Link>
      }
    >
      {venue === undefined ? null : <VenuePreview venue={venue} />}
    </Sheet>
  )
}

function VenuePreview({ venue }: { venue: Venue }) {
  const intl = useIntl()
  const editable = useMayEditVenue(venue)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        {venue.address === undefined ? null : <p className="font-semibold">{venue.address}</p>}
        <p className="text-sm text-text-muted">{[venue.neighborhood, venue.city].join(dot)}</p>
      </div>
      {venue.location === undefined ? (
        <p className="rounded-2xl bg-surface-muted px-4 py-6 text-center text-sm text-text-muted">
          <FormattedMessage id="places.venue.noPin" />
        </p>
      ) : (
        <PlaceMap
          className="h-48 sm:h-56"
          point={venue.location}
          around={venue.location}
          labels={{
            map: intl.formatMessage({ id: 'venue.map.label' }, { venue: venue.name }),
            pin: venue.name,
            zoomIn: intl.formatMessage({ id: 'venue.map.zoomIn' }),
            zoomOut: intl.formatMessage({ id: 'venue.map.zoomOut' }),
          }}
        />
      )}
      <CourtsEditor
        label={intl.formatMessage({ id: 'venue.courts' })}
        testId="venue-preview-courts"
        source={{ kind: 'live', venue, editable }}
      />
    </div>
  )
}
