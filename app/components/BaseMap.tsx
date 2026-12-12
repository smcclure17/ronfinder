'use client'

import { useEffect } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import { setWorkerUrl } from 'maplibre-gl'
import '@maplibre/maplibre-gl-leaflet'
import 'maplibre-gl/dist/maplibre-gl.css'
import { loadMapStyle } from './mapStyle'

// MapLibre locates its worker relative to its own module URL, which breaks once
// bundled. Turbopack copies the (self-contained) worker file and gives us its URL.
setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href)

// Draws the restyled vector basemap under the Leaflet map. The adapter copies
// the tile credits (OpenFreeMap, OpenMapTiles, OSM) into Leaflet's credit line;
// we only drop Leaflet's own prefix.
export default function BaseMap() {
  const map = useMap()
  useEffect(() => {
    let layer: L.MaplibreGL | null = null
    let cancelled = false
    map.attributionControl?.setPrefix(false)
    loadMapStyle().then((style) => {
      if (!cancelled) layer = L.maplibreGL({ style }).addTo(map)
    })
    return () => {
      cancelled = true
      if (layer) map.removeLayer(layer)
    }
  }, [map])
  return null
}
