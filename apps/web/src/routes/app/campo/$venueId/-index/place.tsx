import { type GeoPoint, type Venue } from '@repo/domain'
import { Crosshair, MapPinOff } from 'lucide-react'
import { useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { editVenue } from '@/lib/data'
import { PlaceMap } from '../../../-shared/places/place-map'

/* Where the map looks before anyone put a pin: Rio, where the app starts. */
const fallback: GeoPoint = { lat: -22.9068, lng: -43.1729 }

/**
 * The venue on a map. Whoever may edit moves the pin where it is: a tap on
 * the map, a drag of the pin, or the button that puts it at the map's centre
 * (the way with a keyboard). Each move is saved at once.
 */
export function Place({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const [moving, setMoving] = useState(false)
  /* The centre changes with every pan: kept out of state, read on the tap. */
  const centre = useRef<GeoPoint>(venue.location ?? fallback)
  if (venue.location === undefined && !editable) return null

  function move(location: GeoPoint): void {
    void editVenue({ venueId: venue.id, location })
  }
  const placing = editable && (moving || venue.location === undefined)

  return (
    <div className="flex flex-col gap-2" data-testid="venue-place">
      <PlaceMap
        className="h-56 sm:h-64 xl:h-80"
        point={venue.location}
        around={fallback}
        onMove={placing ? move : undefined}
        onCentre={(point) => {
          centre.current = point
        }}
        labels={{
          map: intl.formatMessage({ id: 'venue.map.label' }, { venue: venue.name }),
          pin: venue.name,
          zoomIn: intl.formatMessage({ id: 'venue.map.zoomIn' }),
          zoomOut: intl.formatMessage({ id: 'venue.map.zoomOut' }),
        }}
      />
      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          {placing ? (
            <>
              <FieldHelp
                label={intl.formatMessage({ id: 'venue.map.move' })}
                help={intl.formatMessage({ id: 'venue.map.hint' })}
              />
              <Button
                size="sm"
                variant="secondary"
                data-testid="pin-centre"
                onClick={() => {
                  move(centre.current)
                }}
              >
                <Crosshair aria-hidden="true" className="size-4" />
                <FormattedMessage id="venue.map.centre" />
              </Button>
              {venue.location === undefined ? null : (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    data-testid="pin-remove"
                    onClick={() => {
                      void editVenue({ venueId: venue.id, location: null })
                    }}
                  >
                    <MapPinOff aria-hidden="true" className="size-4" />
                    <FormattedMessage id="venue.map.remove" />
                  </Button>
                  <Button
                    size="sm"
                    data-testid="pin-done"
                    onClick={() => {
                      setMoving(false)
                    }}
                  >
                    <FormattedMessage id="group.slot.done" />
                  </Button>
                </>
              )}
            </>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              data-testid="pin-move"
              onClick={() => {
                setMoving(true)
              }}
            >
              <FormattedMessage id="venue.map.move" />
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}
