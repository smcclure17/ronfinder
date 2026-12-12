'use client'

import { useEffect } from 'react'
import { MapContainer, TileLayer, CircleMarker, useMap, useMapEvents } from 'react-leaflet'
import {
  TILE_URL,
  TILE_ATTRIBUTION,
  TILE_CLASS,
  GUESS_MARKER,
  MARKER_RADIUS,
  showZoomButtons,
} from './mapStyle'
import MapCredit from './MapCredit'

type Props = {
  guess: { lat: number; lng: number } | null
  onGuess: (lat: number, lng: number) => void
}

function ClickHandler({ onGuess }: { onGuess: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onGuess(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

// The map is mounted hidden inside the mobile guess sheet, so Leaflet has to
// re-measure when it appears.
function AutoResize() {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

export default function MapPicker({ guess, onGuess }: Props) {
  return (
    <MapContainer
      center={[42.42, -71.3]} // Worcester to the North Shore
      zoom={9}
      zoomControl={showZoomButtons()}
      style={{ height: '100%', width: '100%' }}
      className="rounded-lg"
    >
      <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} className={TILE_CLASS} />
      <MapCredit />
      <ClickHandler onGuess={onGuess} />
      <AutoResize />
      {guess && (
        <CircleMarker center={[guess.lat, guess.lng]} radius={MARKER_RADIUS} pathOptions={GUESS_MARKER} />
      )}
    </MapContainer>
  )
}
