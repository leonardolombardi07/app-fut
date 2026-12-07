import { type GeoPoint } from '@repo/domain'
import { Map as MapView, Marker, NavigationControl, type MapRef } from '@vis.gl/react-maplibre'
import { MapPin } from 'lucide-react'
import { setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef } from 'react'
import { type PlaceMapLabels } from './place-map'

/*
 * Streets drawn by MapLibre from OpenFreeMap's public tiles (OpenStreetMap
 * data): no key and no account. Nothing about the viewer is sent but the
 * tiles their map asks for.
 */
const streets = 'https://tiles.openfreemap.org/styles/liberty'

/*
 * MapLibre looks for its worker beside its own file, which a bundler has moved:
 * it is told where the bundled worker is.
 */
setWorkerUrl(workerUrl)

function pointOf(lngLat: { lng: number; lat: number }): GeoPoint {
  /* Five decimals is about a metre: no need to store a drag's noise. */
  return { lat: Number(lngLat.lat.toFixed(5)), lng: Number(lngLat.lng.toFixed(5)) }
}

/** The map itself. Loaded on demand by `PlaceMap`, which sizes and frames it. */
export function MapCanvas({
  point,
  around,
  onMove,
  onCentre,
  labels,
}: {
  point: GeoPoint | undefined
  around: GeoPoint
  onMove?: ((point: GeoPoint) => void) | undefined
  onCentre?: ((point: GeoPoint) => void) | undefined
  labels: PlaceMapLabels
}) {
  const map = useRef<MapRef>(null)
  const start = point ?? around
  const target = point ?? around
  const zoom = point === undefined ? 13 : 15

  /*
   * The pin or the place to look at changed from outside (an address picked,
   * another tab): the view follows. A pin put by a tap or a drag is already in
   * view, so the map stays where the person left it.
   */
  const lat = target.lat
  const lng = target.lng
  const pinned = point !== undefined
  useEffect(() => {
    const view = map.current
    if (!view) return
    if (pinned && view.getBounds().contains([lng, lat])) return
    const centre = view.getCenter()
    if (Math.abs(centre.lat - lat) < 0.0005 && Math.abs(centre.lng - lng) < 0.0005) return
    view.flyTo({ center: [lng, lat], zoom: Math.max(view.getZoom(), zoom) })
  }, [lat, lng, pinned, zoom])

  return (
    <MapView
      ref={map}
      initialViewState={{
        longitude: start.lng,
        latitude: start.lat,
        zoom: point === undefined ? 11 : 15,
      }}
      mapStyle={streets}
      /* A page that scrolls must not be caught by the map under a finger or a wheel. */
      cooperativeGestures
      attributionControl={{ compact: true }}
      locale={{
        'Map.Title': labels.map,
        'NavigationControl.ZoomIn': labels.zoomIn,
        'NavigationControl.ZoomOut': labels.zoomOut,
      }}
      {...(onMove === undefined
        ? {}
        : {
            cursor: 'crosshair',
            onClick: (event) => {
              onMove(pointOf(event.lngLat))
            },
          })}
      onMoveEnd={(event) => {
        onCentre?.(pointOf({ lng: event.viewState.longitude, lat: event.viewState.latitude }))
      }}
      onLoad={(event) => {
        onCentre?.(pointOf(event.target.getCenter()))
      }}
    >
      <NavigationControl position="top-right" showCompass={false} />
      {point === undefined ? null : (
        <Marker
          longitude={point.lng}
          latitude={point.lat}
          anchor="bottom"
          draggable={onMove !== undefined}
          {...(onMove === undefined
            ? {}
            : {
                onDragEnd: (event) => {
                  onMove(pointOf(event.lngLat))
                },
              })}
        >
          <MapPin
            role="img"
            aria-label={labels.pin}
            className="size-10 fill-action stroke-on-action drop-shadow-md"
          />
        </Marker>
      )}
    </MapView>
  )
}
