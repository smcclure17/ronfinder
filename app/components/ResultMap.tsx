'use client'

import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Marker, Polyline, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  TILE_URL,
  TILE_ATTRIBUTION,
  TILE_CLASS,
  GUESS_MARKER,
  MARKER_RADIUS,
  showZoomButtons,
} from './mapStyle'
import MapCredit from './MapCredit'

type LatLng = { lat: number; lng: number }

type Props = {
  guess: LatLng
  actual: LatLng
  photoSrc: string
  onPhotoClick: () => void
}

const LINE_DELAY_MS = 300
const LINE_DURATION_MS = 700

function FitBounds({ guess, actual }: { guess: LatLng; actual: LatLng }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(
      L.latLngBounds([
        [guess.lat, guess.lng],
        [actual.lat, actual.lng],
      ]),
      { padding: [60, 60] },
    )
  }, [map, guess, actual])
  return null
}

// 0 → 1 over the line animation, eased.
function useLineProgress(key: unknown) {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now() + LINE_DELAY_MS
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / LINE_DURATION_MS))
      setProgress(1 - (1 - t) ** 3)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [key])
  return progress
}

export default function ResultMap({ guess, actual, photoSrc, onPhotoClick }: Props) {
  const progress = useLineProgress(`${actual.lat},${actual.lng}`)
  const tip: [number, number] = [
    guess.lat + (actual.lat - guess.lat) * progress,
    guess.lng + (actual.lng - guess.lng) * progress,
  ]

  const photoIcon = useMemo(
    () =>
      L.divIcon({
        className: 'photo-pin',
        html: `<img src="${photoSrc}" alt="" />`,
        iconSize: [44, 58],
        iconAnchor: [22, 29],
      }),
    [photoSrc],
  )

  return (
    <MapContainer
      center={[actual.lat, actual.lng]}
      zoom={9}
      zoomControl={showZoomButtons()}
      style={{ height: '100%', width: '100%' }}
      className="rounded-lg"
    >
      <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} className={TILE_CLASS} />
      <MapCredit />
      <FitBounds guess={guess} actual={actual} />
      <Polyline
        positions={[[guess.lat, guess.lng], tip]}
        pathOptions={{ color: '#5a594e', weight: 2, dashArray: '6' }}
      />
      <CircleMarker center={[guess.lat, guess.lng]} radius={MARKER_RADIUS} pathOptions={GUESS_MARKER}>
        <Tooltip permanent direction="top" offset={[0, -10]} className="pin-label">
          You
        </Tooltip>
      </CircleMarker>
      {progress === 1 && (
        <Marker
          position={[actual.lat, actual.lng]}
          icon={photoIcon}
          eventHandlers={{ click: onPhotoClick }}
        />
      )}
    </MapContainer>
  )
}
