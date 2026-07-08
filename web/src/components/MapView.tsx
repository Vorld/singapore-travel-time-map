import maplibregl, {
  type LngLatBoundsLike,
  type Map as MlMap,
  type Marker,
  type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Feature, FeatureCollection, MultiPolygon } from 'geojson'
import { useEffect, useRef } from 'react'

const ONEMAP_TILE_BOUNDS: [number, number, number, number] = [
  103.596,
  1.1443,
  104.4309,
  1.4835,
]

const SINGAPORE_BOUNDS: LngLatBoundsLike = [
  [103.596, 1.1443],
  [104.08, 1.4835],
]

// maxBounds constrains the whole visible viewport, not just the map center.
// Keep breathing room around Singapore so narrow phones can fit the island.
const CAMERA_BOUNDS: LngLatBoundsLike = [
  [103.4, 1.08],
  [104.25, 1.6],
]

const MOBILE_FIT_PADDING = {
  top: 88,
  right: 16,
  bottom: 128,
  left: 16,
}

const ONEMAP_STYLE: StyleSpecification = {
  version: 8 as const,
  sources: {
    onemap: {
      type: 'raster' as const,
      // OneMap's HD raster style serves 256px images as 128 CSS-pixel tiles,
      // which keeps street labels sharp on high-DPI displays.
      tiles: ['https://www.onemap.gov.sg/maps/tiles/Grey_HD/{z}/{x}/{y}.png'],
      tileSize: 128,
      minzoom: 8,
      maxzoom: 20,
      bounds: ONEMAP_TILE_BOUNDS,
      attribution:
        '<a href="https://www.onemap.gov.sg/" target="_blank">OneMap</a> © contributors | <a href="https://www.sla.gov.sg/" target="_blank">Singapore Land Authority</a>',
    },
  },
  layers: [
    { id: 'background', type: 'background' as const, paint: { 'background-color': '#eef0ed' } },
    { id: 'onemap', type: 'raster' as const, source: 'onemap' },
  ],
}

const EMPTY: MultiPolygon = { type: 'MultiPolygon', coordinates: [] }
const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] }
const REACHABLE_FILL_OPACITY = 0.16
const HEATMAP_FILL_OPACITY = 0.5
const HEATMAP_FRONTIER_OPACITY = 0.5

function multiPolygonsToFeatureCollection(polygons: readonly MultiPolygon[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: polygons.map(
      (geometry, index): Feature => ({
        type: 'Feature',
        properties: { start: index + 1 },
        geometry,
      }),
    ),
  }
}

interface Props {
  starts: readonly { lat: number; lng: number }[]
  focusedStartIndex: number | null
  boundary: MultiPolygon | null
  individualAreas: MultiPolygon[]
  /** MRT line colour for the reachable area (follows the time slider). */
  areaColor: string
  /** When non-null, the heatmap view is active: banded field replaces the single area. */
  heatmap: FeatureCollection | null
  /** Outer edge of everything reachable, traced for definition in heatmap view. */
  frontier: MultiPolygon | null
  onMapClick: (lat: number, lng: number) => void
}

export function MapView({
  starts,
  focusedStartIndex,
  boundary,
  individualAreas,
  areaColor,
  heatmap,
  frontier,
  onMapClick,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const markerRefs = useRef<Marker[]>([])
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick
  const colorRef = useRef(areaColor)
  colorRef.current = areaColor
  // In heatmap view the pin wears a neutral ring (matching the plate) instead of an
  // accent colour that no longer maps to one selected travel-time area.
  const heatmapOnRef = useRef(heatmap !== null)
  heatmapOnRef.current = heatmap !== null

  useEffect(() => {
    const isNarrow = containerRef.current!.clientWidth < 520
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: ONEMAP_STYLE,
      bounds: SINGAPORE_BOUNDS,
      fitBoundsOptions: { padding: isNarrow ? MOBILE_FIT_PADDING : 32, maxZoom: 11.2 },
      minZoom: isNarrow ? 8.5 : 10.4,
      maxZoom: 18.5,
      maxBounds: CAMERA_BOUNDS,
      renderWorldCopies: false,
      attributionControl: { compact: false },
    })
    map.on('load', () => {
      map.addSource('start-outlines', { type: 'geojson', data: EMPTY_FC })
      map.addLayer({
        id: 'start-outline-halo',
        type: 'line',
        source: 'start-outlines',
        layout: { visibility: 'none' },
        paint: {
          'line-color': '#f7f8f8',
          'line-width': 4.5,
          'line-opacity': 0.72,
        },
      })
      map.addLayer({
        id: 'start-outline-lines',
        type: 'line',
        source: 'start-outlines',
        layout: { visibility: 'none' },
        paint: {
          'line-color': '#101113',
          'line-width': 1.75,
          'line-opacity': 0.55,
        },
      })

      map.addSource('reachable', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'reachable-fill',
        type: 'fill',
        source: 'reachable',
        paint: { 'fill-color': colorRef.current, 'fill-opacity': REACHABLE_FILL_OPACITY },
      })
      map.addLayer({
        id: 'reachable-line',
        type: 'line',
        source: 'reachable',
        paint: { 'line-color': colorRef.current, 'line-width': 2, 'line-opacity': 1 },
      })

      // Heatmap layers sit above the single-area layers; only one set is visible at a
      // time. No JS animation here: heatmap mode should switch immediately.
      map.addSource('heatmap', { type: 'geojson', data: EMPTY_FC })
      map.addLayer({
        id: 'heatmap-fill',
        type: 'fill',
        source: 'heatmap',
        layout: { visibility: 'none' },
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': HEATMAP_FILL_OPACITY },
      })
      map.addSource('heatmap-frontier', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'heatmap-frontier-line',
        type: 'line',
        source: 'heatmap-frontier',
        layout: { visibility: 'none' },
        paint: {
          'line-color': '#101113',
          'line-width': 1.25,
          'line-opacity': HEATMAP_FRONTIER_OPACITY,
        },
      })
    })
    map.on('click', (e) => clickRef.current(e.lngLat.lat, e.lngLat.lng))
    mapRef.current = map
    return () => map.remove()
  }, [])

  // Check for the source/layer directly rather than isStyleLoaded(): that
  // flag flips false again while tiles stream in, and 'load' only ever fires
  // once, so a deferred update queued after startup would be dropped.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      const source = map.getSource('reachable') as maplibregl.GeoJSONSource | undefined
      source?.setData(boundary ?? EMPTY)
    }
    if (map.getSource('reachable')) apply()
    else map.once('load', apply)
  }, [boundary])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!map.getLayer('reachable-fill')) return // initial colour is set at layer creation
    map.setPaintProperty('reachable-fill', 'fill-color', areaColor)
    map.setPaintProperty('reachable-line', 'line-color', areaColor)
  }, [areaColor])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      const source = map.getSource('start-outlines') as maplibregl.GeoJSONSource | undefined
      if (!source || !map.getLayer('start-outline-halo') || !map.getLayer('start-outline-lines')) return
      const on = individualAreas.length > 0 && heatmap === null
      source.setData(on ? multiPolygonsToFeatureCollection(individualAreas) : EMPTY_FC)
      map.setLayoutProperty('start-outline-halo', 'visibility', on ? 'visible' : 'none')
      map.setLayoutProperty('start-outline-lines', 'visibility', on ? 'visible' : 'none')
    }
    if (map.getSource('start-outlines')) apply()
    else map.once('load', apply)
  }, [individualAreas, heatmap])

  // Heatmap data + mode toggle: instant swap between the single reachable area and
  // the banded field. Guard on getSource for the same reason as the boundary effect above.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      const bands = map.getSource('heatmap') as maplibregl.GeoJSONSource | undefined
      const edge = map.getSource('heatmap-frontier') as maplibregl.GeoJSONSource | undefined
      if (!bands || !edge) return
      const on = heatmap !== null
      bands.setData(heatmap ?? EMPTY_FC)
      edge.setData(frontier ?? EMPTY)
      map.setLayoutProperty('heatmap-fill', 'visibility', on ? 'visible' : 'none')
      map.setLayoutProperty('heatmap-frontier-line', 'visibility', on ? 'visible' : 'none')
      map.setLayoutProperty('reachable-fill', 'visibility', on ? 'none' : 'visible')
      map.setLayoutProperty('reachable-line', 'visibility', on ? 'none' : 'visible')
      if (map.getLayer('start-outline-halo')) {
        map.setLayoutProperty('start-outline-halo', 'visibility', on ? 'none' : 'visible')
      }
      if (map.getLayer('start-outline-lines')) {
        map.setLayoutProperty('start-outline-lines', 'visibility', on ? 'none' : 'visible')
      }
    }
    if (map.getSource('heatmap')) apply()
    else map.once('load', apply)
  }, [heatmap, frontier])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markerRefs.current.forEach((marker) => marker.remove())
    markerRefs.current = []
    const showNumbers = starts.length > 1
    starts.forEach((start, index) => {
      const el = document.createElement('div')
      const classes = [
        'home-marker',
        'start-marker',
        showNumbers ? '' : 'solo',
        focusedStartIndex === index ? 'focused' : 'unfocused',
        heatmapOnRef.current ? 'neutral' : '',
      ]
      el.className = classes.filter(Boolean).join(' ')
      el.textContent = showNumbers ? String(index + 1) : ''
      markerRefs.current.push(
        new maplibregl.Marker({ element: el })
        .setLngLat([start.lng, start.lat])
        .addTo(map)
      )
    })
  }, [starts, focusedStartIndex])

  // Swap the pin's ring between accent (reach) and neutral (heatmap) live, without
  // recreating the marker, when the mode changes under a fixed home.
  useEffect(() => {
    markerRefs.current.forEach((marker) => {
      marker.getElement().classList.toggle('neutral', heatmap !== null)
    })
  }, [heatmap])

  return <div ref={containerRef} className="map" />
}
