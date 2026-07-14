import maplibregl, {
  type LngLatBoundsLike,
  type Map as MlMap,
  type Marker,
  type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection, MultiPolygon } from 'geojson'
import { useEffect, useRef } from 'react'
import { startMarkerSvg } from '../lib/startShapes'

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

const EMPTY_MULTI_POLYGON: MultiPolygon = { type: 'MultiPolygon', coordinates: [] }
const EMPTY_FEATURE_COLLECTION: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
}
const REACHABLE_FILL_OPACITY = 0.16
const HEATMAP_FILL_OPACITY = 0.5
const HEATMAP_FRONTIER_OPACITY = 0.5

function createMap(container: HTMLDivElement): MlMap {
  const isNarrow = container.clientWidth < 520
  const compactAttribution = container.clientWidth < 640
  const map = new maplibregl.Map({
    container,
    style: ONEMAP_STYLE,
    bounds: SINGAPORE_BOUNDS,
    fitBoundsOptions: { padding: isNarrow ? MOBILE_FIT_PADDING : 32, maxZoom: 11.2 },
    minZoom: isNarrow ? 8.5 : 10.4,
    maxZoom: 18.5,
    maxBounds: CAMERA_BOUNDS,
    renderWorldCopies: false,
    // A compact attribution control keeps the phone's bottom-centre pull tab
    // clear while retaining the full credits behind MapLibre's disclosure.
    attributionControl: { compact: compactAttribution },
  })

  if (compactAttribution) {
    // MapLibre initially expands its compact attribution until the first drag.
    // Start it collapsed so the centred advanced-options tab remains unobstructed;
    // the disclosure button still opens the complete credits on demand.
    const collapseAttribution = () =>
      container
        .querySelector('.maplibregl-ctrl-attrib')
        ?.classList.remove('maplibregl-compact-show')
    collapseAttribution()
    map.once('load', collapseAttribution)
  }

  return map
}

function addTravelTimeLayers(map: MlMap, areaColor: string) {
  map.addSource('reachable', { type: 'geojson', data: EMPTY_MULTI_POLYGON })
  map.addLayer({
    id: 'reachable-fill',
    type: 'fill',
    source: 'reachable',
    paint: { 'fill-color': areaColor, 'fill-opacity': REACHABLE_FILL_OPACITY },
  })
  map.addLayer({
    id: 'reachable-line',
    type: 'line',
    source: 'reachable',
    paint: { 'line-color': areaColor, 'line-width': 2, 'line-opacity': 1 },
  })

  // Heatmap layers sit above the single-area layers. Only one set is visible
  // at a time, and switching modes does not need JavaScript animation.
  map.addSource('heatmap', { type: 'geojson', data: EMPTY_FEATURE_COLLECTION })
  map.addLayer({
    id: 'heatmap-fill',
    type: 'fill',
    source: 'heatmap',
    layout: { visibility: 'none' },
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': HEATMAP_FILL_OPACITY },
  })
  map.addSource('heatmap-frontier', { type: 'geojson', data: EMPTY_MULTI_POLYGON })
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
}

// Check for the source directly rather than isStyleLoaded(). That flag flips
// false while tiles stream in, whereas the load event only fires once.
function updateReachableArea(map: MlMap, boundary: MultiPolygon | null) {
  const setBoundaryData = () => {
    const source = map.getSource('reachable') as maplibregl.GeoJSONSource | undefined
    source?.setData(boundary ?? EMPTY_MULTI_POLYGON)
  }

  if (map.getSource('reachable')) setBoundaryData()
  else map.once('load', setBoundaryData)
}

function updateReachableColor(map: MlMap, areaColor: string) {
  if (!map.getLayer('reachable-fill')) return
  map.setPaintProperty('reachable-fill', 'fill-color', areaColor)
  map.setPaintProperty('reachable-line', 'line-color', areaColor)
}

function updateHeatmap(
  map: MlMap,
  heatmap: FeatureCollection | null,
  frontier: MultiPolygon | null,
) {
  const applyHeatmapState = () => {
    const heatmapSource = map.getSource('heatmap') as maplibregl.GeoJSONSource | undefined
    const frontierSource = map.getSource('heatmap-frontier') as
      | maplibregl.GeoJSONSource
      | undefined
    if (!heatmapSource || !frontierSource) return

    const heatmapOn = heatmap !== null
    heatmapSource.setData(heatmap ?? EMPTY_FEATURE_COLLECTION)
    frontierSource.setData(frontier ?? EMPTY_MULTI_POLYGON)
    map.setLayoutProperty('heatmap-fill', 'visibility', heatmapOn ? 'visible' : 'none')
    map.setLayoutProperty(
      'heatmap-frontier-line',
      'visibility',
      heatmapOn ? 'visible' : 'none',
    )
    map.setLayoutProperty('reachable-fill', 'visibility', heatmapOn ? 'none' : 'visible')
    map.setLayoutProperty('reachable-line', 'visibility', heatmapOn ? 'none' : 'visible')
  }

  if (map.getSource('heatmap')) applyHeatmapState()
  else map.once('load', applyHeatmapState)
}

function syncMarkerClasses(
  markers: readonly Marker[],
  focusedStartIndex: number | null,
) {
  markers.forEach((marker, index) => {
    const el = marker.getElement()
    const focused = focusedStartIndex === index
    el.classList.toggle('focused', focused)
    el.classList.toggle('unfocused', !focused)
  })
}

function replaceMarkers(
  map: MlMap,
  currentMarkers: readonly Marker[],
  starts: readonly { lat: number; lng: number }[],
  focusedStartIndex: number | null,
): Marker[] {
  currentMarkers.forEach((marker) => marker.remove())

  const markers = starts.map((start, index) => {
    const element = document.createElement('div')
    element.className = 'start-marker'
    element.innerHTML = startMarkerSvg(index)
    return new maplibregl.Marker({ element }).setLngLat([start.lng, start.lat]).addTo(map)
  })
  syncMarkerClasses(markers, focusedStartIndex)
  return markers
}

interface Props {
  starts: readonly { lat: number; lng: number }[]
  focusedStartIndex: number | null
  boundary: MultiPolygon | null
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
  const focusedStartIndexRef = useRef(focusedStartIndex)
  focusedStartIndexRef.current = focusedStartIndex
  useEffect(() => {
    const map = createMap(containerRef.current!)
    map.on('load', () => addTravelTimeLayers(map, colorRef.current))
    map.on('click', (e) => clickRef.current(e.lngLat.lat, e.lngLat.lng))
    mapRef.current = map
    return () => map.remove()
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    updateReachableArea(map, boundary)
  }, [boundary])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    updateReachableColor(map, areaColor)
  }, [areaColor])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    updateHeatmap(map, heatmap, frontier)
  }, [heatmap, frontier])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markerRefs.current = replaceMarkers(
      map,
      markerRefs.current,
      starts,
      focusedStartIndexRef.current,
    )
  }, [starts])

  // Keep the marker DOM nodes mounted so focus changes do not replay the entrance animation.
  useEffect(() => {
    syncMarkerClasses(markerRefs.current, focusedStartIndex)
  }, [focusedStartIndex])

  return <div ref={containerRef} className="map" />
}
