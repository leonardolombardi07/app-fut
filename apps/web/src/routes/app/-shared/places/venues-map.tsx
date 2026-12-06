import { type GeoPoint, type VenueId } from '@repo/domain'
import { Suspense, lazy } from 'react'
import { cn } from '@/lib/cn'

/*
 * The map library is large: it loads when the picker first shows its map,
 * never with the screen that opens the picker.
 */
const VenuesMapCanvas = lazy(() =>
  import('./venues-map-canvas').then((module) => ({ default: module.VenuesMapCanvas })),
)

/** A venue that has a place on the map. */
export type VenuePin = { id: VenueId; name: string; point: GeoPoint }

export type VenuesMapLabels = {
  /** What the map is, for assistive tech. */
  map: string
  /** Names a pin's button: "Escolher Campo do Aterro". */
  pin: (venue: string) => string
  zoomIn: string
  zoomOut: string
}

/** A map of venues to pick from by their pins. */
export function VenuesMap({
  className,
  ...props
}: {
  pins: readonly VenuePin[]
  selected: VenueId | undefined
  onSelect: (venueId: VenueId) => void
  labels: VenuesMapLabels
  className?: string
}) {
  return (
    <div
      className={cn('relative isolate overflow-hidden rounded-2xl bg-surface-muted', className)}
      data-testid="venues-map"
    >
      <Suspense fallback={null}>
        <VenuesMapCanvas {...props} />
      </Suspense>
    </div>
  )
}
