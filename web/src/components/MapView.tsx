import maplibregl, { Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { MultiPolygon } from 'geojson'
import { useEffect, useRef } from 'react'

const ONEMAP_TILE_BOUNDS: [[number, number], [number, number]] = [
  [103.596, 1.1443],
  [104.4309, 1.4835],
]

const MAP_BOUNDS: [[number, number], [number, number]] = [
  [103.596, 1.1443],
  [104.08, 1.4835],
]

const ONEMAP_STYLE = {
  version: 8 as const,
  sources: {
    onemap: {
      type: 'raster' as const,
      // OneMap's HD raster style serves 256px images as 128 CSS-pixel tiles,
      // which keeps street labels sharp on high-DPI displays.
      tiles: ['https://www.onemap.gov.sg/maps/tiles/Grey_HD/{z}/{x}/{y}.png'],
      tileSize: 128,
      minzoom: 11,
      maxzoom: 20,
      bounds: [
        ONEMAP_TILE_BOUNDS[0][0],
        ONEMAP_TILE_BOUNDS[0][1],
        ONEMAP_TILE_BOUNDS[1][0],
        ONEMAP_TILE_BOUNDS[1][1],
      ],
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

interface Props {
  home: { lat: number; lng: number } | null
  boundary: MultiPolygon | null
  /** MRT line colour for the reachable area (follows the time slider). */
  areaColor: string
  onMapClick: (lat: number, lng: number) => void
}

export function MapView({ home, boundary, areaColor, onMapClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick
  const colorRef = useRef(areaColor)
  colorRef.current = areaColor

  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: ONEMAP_STYLE,
      center: [103.8198, 1.3521],
      zoom: 11,
      maxZoom: 18.5,
      maxBounds: MAP_BOUNDS,
      attributionControl: { compact: false },
    })
    map.on('load', () => {
      map.addSource('reachable', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'reachable-fill',
        type: 'fill',
        source: 'reachable',
        paint: { 'fill-color': colorRef.current, 'fill-opacity': 0.16 },
      })
      map.addLayer({
        id: 'reachable-line',
        type: 'line',
        source: 'reachable',
        paint: { 'line-color': colorRef.current, 'line-width': 2 },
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
    markerRef.current?.remove()
    markerRef.current = null
    if (home) {
      const el = document.createElement('div')
      el.className = 'home-marker'
      markerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([home.lng, home.lat])
        .addTo(map)
    }
  }, [home])

  return <div ref={containerRef} className="map" />
}
