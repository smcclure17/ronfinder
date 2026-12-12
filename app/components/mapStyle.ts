import type { PathOptions } from 'leaflet'

// OSM tiles need no API key; `.muted-tiles` in globals.css grays them out.
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
export const TILE_ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
export const TILE_CLASS = 'muted-tiles'

export const GUESS_MARKER: PathOptions = {
  color: '#000',
  weight: 2,
  fillColor: '#efefe6',
  fillOpacity: 1,
}

export const MARKER_RADIUS = 8

// Pinch-to-zoom covers touch screens, so the +/- buttons are just clutter there.
export function showZoomButtons(): boolean {
  return !window.matchMedia('(pointer: coarse)').matches
}
