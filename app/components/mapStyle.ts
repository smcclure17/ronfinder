import type { PathOptions } from 'leaflet'
import type { StyleSpecification } from 'maplibre-gl'

// OpenFreeMap: free vector tiles, no API key. We start from its quiet
// "positron" style, strip the clutter, and warm up the colors.
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

const HIDDEN_LAYERS = [
  'building',
  'landuse_residential',
  'aeroway',
  'airport',
  'railway',
  'tunnel_',
  'highway_path',
  'highway-name-path',
  'highway-name-minor',
  'highway-shield',
  'road_shield',
  'label_other',
]

const PAINT: Record<string, Record<string, string>> = {
  background: { 'background-color': '#f6f3ea' },
  park: { 'fill-color': '#dfe8cf' },
  landcover_wood: { 'fill-color': '#e4ead8' },
  water: { 'fill-color': '#c4dbe6' },
  waterway: { 'line-color': '#c4dbe6' },
  highway_minor: { 'line-color': '#ece7da' },
  highway_major_casing: { 'line-color': '#e2dccd' },
  highway_major_subtle: { 'line-color': '#e2dccd' },
  highway_motorway_casing: { 'line-color': '#e2dccd' },
  highway_motorway_subtle: { 'line-color': '#e2dccd' },
  boundary_2: { 'line-color': '#c9c3b3' },
  boundary_3: { 'line-color': '#c9c3b3' },
  water_name_point_label: { 'text-color': '#5f8496' },
  water_name_line_label: { 'text-color': '#5f8496' },
  label_village: { 'text-color': '#5a594e' },
  label_town: { 'text-color': '#33332c' },
  label_city: { 'text-color': '#1f1f1a' },
  label_state: { 'text-color': '#8a8676' },
}

let style: Promise<StyleSpecification> | null = null

export function loadMapStyle(): Promise<StyleSpecification> {
  style ??= fetch(STYLE_URL)
    .then((res) => res.json() as Promise<StyleSpecification>)
    .then((base) => ({
      ...base,
      layers: base.layers
        .filter((layer) => !HIDDEN_LAYERS.some((prefix) => layer.id.startsWith(prefix)))
        .map((layer) =>
          PAINT[layer.id] && 'paint' in layer
            ? ({ ...layer, paint: { ...layer.paint, ...PAINT[layer.id] } } as typeof layer)
            : layer,
        ),
    }))
  return style
}

export const GUESS_MARKER: PathOptions = {
  color: '#000',
  weight: 2,
  fillColor: '#fff',
  fillOpacity: 1,
}

export const MARKER_RADIUS = 8

// Pinch-to-zoom covers touch screens, so the +/- buttons are just clutter there.
export function showZoomButtons(): boolean {
  return !window.matchMedia('(pointer: coarse)').matches
}
