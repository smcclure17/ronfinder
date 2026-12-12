'use client'

import { useEffect } from 'react'
import { useMap } from 'react-leaflet'

// Keep the required OSM credit but drop the "Leaflet" prefix.
export default function MapCredit() {
  const map = useMap()
  useEffect(() => {
    map.attributionControl?.setPrefix(false)
  }, [map])
  return null
}
