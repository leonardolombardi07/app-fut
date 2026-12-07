import { type GeoPoint } from '@repo/domain'
import { Suspense, lazy } from 'react'
import { cn } from '@/lib/cn'

/*
 * The map library is large and only this card draws one, so it loads when a
 * map is first shown, never with the rest of the app.
 */
const MapCanvas = lazy(() =>
  import('./place-map-canvas').then((module) => ({ default: module.MapCanvas })),
)

export type PlaceMapLabels = {
  /** What the map is, for assistive tech: "Mapa de Campo do Aterro". */
  map: string
  pin: string
  zoomIn: string
  zoomOut: string
}

/**
 * A map with one pin. With `onMove` the pin can be put somewhere else: by
 * tapping the map, by dragging the pin, or with the keyboard (the arrows move
 * the map, and a button outside puts the pin at its centre through `centre`).
 */
export function PlaceMap({
  className,
  ...props
}: {
  /** Where the pin is. `undefined`: no pin yet, and the map opens on `around`. */
  point: GeoPoint | undefined
  /** Where to look when there is no pin. */
  around: GeoPoint
  onMove?: ((point: GeoPoint) => void) | undefined
  /** Told the map's centre whenever it settles, so a button can put the pin there. */
  onCentre?: ((point: GeoPoint) => void) | undefined
  labels: PlaceMapLabels
  className?: string
}) {
  return (
    <div
      className={cn('relative isolate overflow-hidden rounded-2xl bg-surface-muted', className)}
      data-testid="place-map"
    >
      <Suspense fallback={null}>
        <MapCanvas {...props} />
      </Suspense>
    </div>
  )
}
