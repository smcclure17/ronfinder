'use client'

import { useEffect } from 'react'
import { MapContainer, CircleMarker, useMap, useMapEvents } from 'react-leaflet'
import {
  GUESS_MARKER,
  MARKER_RADIUS,
  showZoomButtons,
} from './mapStyle'
import BaseMap from './BaseMap'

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
      center={[42.4, -71.2]} // Greater Boston
      zoom={9.5}
      zoomSnap={0.25}
      zoomDelta={0.5}
      zoomControl={showZoomButtons()}
      style={{ height: '100%', width: '100%' }}
      className="rounded-lg"
    >
      <BaseMap />
      <ClickHandler onGuess={onGuess} />
      <AutoResize />
      {guess && (
        <CircleMarker center={[guess.lat, guess.lng]} radius={MARKER_RADIUS} pathOptions={GUESS_MARKER} />
      )}
    </MapContainer>
  )
}
