import { type GeoPoint, type VenueId } from '@repo/domain'
import { Map as MapView, Marker, NavigationControl, type MapRef } from '@vis.gl/react-maplibre'
import { MapPin } from 'lucide-react'
import { setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'
import { type VenuesMapLabels, type VenuePin } from './venues-map'

/* The same public tiles as a venue's own map: no key, no account. */
const streets = 'https://tiles.openfreemap.org/styles/liberty'

setWorkerUrl(workerUrl)

/** Rio, when no venue has a pin to look at. */
const fallback: GeoPoint = { lat: -22.9068, lng: -43.1729 }

/** The box around every pin, for the map to open on all of them. */
function boundsOf(points: readonly GeoPoint[]): [[number, number], [number, number]] | undefined {
  const [first] = points
  if (first === undefined || points.length < 2) return undefined
  let west = first.lng
  let east = first.lng
  let south = first.lat
  let north = first.lat
  for (const point of points) {
    west = Math.min(west, point.lng)
    east = Math.max(east, point.lng)
    south = Math.min(south, point.lat)
    north = Math.max(north, point.lat)
  }
  return [
    [west, south],
    [east, north],
  ]
}

/**
 * The venues as pins, each a button that picks it. Loaded on demand by
 * `VenuesMap`. The map opens on every pin, and flies to one when it is picked
 * from the list.
 */
export function VenuesMapCanvas({
  pins,
  selected,
  onSelect,
  labels,
}: {
  pins: readonly VenuePin[]
  selected: VenueId | undefined
  onSelect: (venueId: VenueId) => void
  labels: VenuesMapLabels
}) {
  const map = useRef<MapRef>(null)
  const chosen = pins.find((pin) => pin.id === selected)
  const bounds = boundsOf(pins.map((pin) => pin.point))
  const start = chosen?.point ?? pins[0]?.point ?? fallback

  /* Picked in the list: the map follows, without moving when the pin was tapped on it. */
  const lat = chosen?.point.lat
  const lng = chosen?.point.lng
  useEffect(() => {
    if (lat === undefined || lng === undefined) return
    const view = map.current
    if (!view) return
    const centre = view.getCenter()
    if (Math.abs(centre.lat - lat) < 0.002 && Math.abs(centre.lng - lng) < 0.002) return
    view.flyTo({ center: [lng, lat], zoom: Math.max(view.getZoom(), 13) })
  }, [lat, lng])

  return (
    <MapView
      ref={map}
      initialViewState={
        chosen === undefined && bounds !== undefined
          ? { bounds, fitBoundsOptions: { padding: 48, maxZoom: 14 } }
          : { longitude: start.lng, latitude: start.lat, zoom: pins.length === 0 ? 10 : 13 }
      }
      mapStyle={streets}
      /* Inside a sheet that scrolls, a finger or a wheel must not be caught by the map. */
      cooperativeGestures
      attributionControl={{ compact: true }}
      locale={{
        'Map.Title': labels.map,
        'NavigationControl.ZoomIn': labels.zoomIn,
        'NavigationControl.ZoomOut': labels.zoomOut,
      }}
    >
      <NavigationControl position="top-right" showCompass={false} />
      {/* The picked pin last, so it is drawn over any it overlaps. */}
      {[...pins]
        .sort((a, b) => Number(a.id === selected) - Number(b.id === selected))
        .map((pin) => {
          const active = pin.id === selected
          return (
            <Marker key={pin.id} longitude={pin.point.lng} latitude={pin.point.lat} anchor="bottom">
              <button
                type="button"
                aria-pressed={active}
                aria-label={labels.pin(pin.name)}
                data-testid={`venues-map-pin-${pin.id}`}
                className="flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-end focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                onClick={() => {
                  onSelect(pin.id)
                }}
              >
                {active ? (
                  <span className="mb-0.5 max-w-40 truncate rounded-full bg-action px-2 py-0.5 text-xs font-semibold text-on-action shadow-md">
                    {pin.name}
                  </span>
                ) : null}
                <MapPin
                  aria-hidden="true"
                  className={cn(
                    'drop-shadow-md',
                    active
                      ? 'size-10 fill-action stroke-on-action'
                      : 'size-8 fill-surface stroke-action',
                  )}
                />
              </button>
            </Marker>
          )
        })}
    </MapView>
  )
}
