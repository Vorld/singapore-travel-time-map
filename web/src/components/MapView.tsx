import maplibregl, { Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { MultiPolygon } from 'geojson'
import { useEffect, useRef } from 'react'

const ONEMAP_STYLE = {
  version: 8 as const,
  sources: {
    onemap: {
      type: 'raster' as const,
      tiles: ['https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 18,
      attribution:
        '<a href="https://www.onemap.gov.sg/" target="_blank">OneMap</a> © contributors | <a href="https://www.sla.gov.sg/" target="_blank">Singapore Land Authority</a>',
    },
  },
  layers: [{ id: 'onemap', type: 'raster' as const, source: 'onemap' }],
}

const EMPTY: MultiPolygon = { type: 'MultiPolygon', coordinates: [] }

interface Props {
  home: { lat: number; lng: number } | null
  boundary: MultiPolygon | null
  onMapClick: (lat: number, lng: number) => void
}

export function MapView({ home, boundary, onMapClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick

  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: ONEMAP_STYLE,
      center: [103.8198, 1.3521],
      zoom: 11,
      maxBounds: [
        [103.4, 1.1],
        [104.2, 1.6],
      ],
      attributionControl: { compact: false },
    })
    map.on('load', () => {
      map.addSource('reachable', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'reachable-fill',
        type: 'fill',
        source: 'reachable',
        paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.25 },
      })
      map.addLayer({
        id: 'reachable-line',
        type: 'line',
        source: 'reachable',
        paint: { 'line-color': '#2563eb', 'line-width': 2 },
      })
    })
    map.on('click', (e) => clickRef.current(e.lngLat.lat, e.lngLat.lng))
    mapRef.current = map
    return () => map.remove()
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      const source = map.getSource('reachable') as maplibregl.GeoJSONSource | undefined
      source?.setData(boundary ?? EMPTY)
    }
    if (map.isStyleLoaded()) apply()
    else map.once('load', apply)
  }, [boundary])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markerRef.current?.remove()
    markerRef.current = null
    if (home) {
      markerRef.current = new maplibregl.Marker({ color: '#dc2626' })
        .setLngLat([home.lng, home.lat])
        .addTo(map)
    }
  }, [home])

  return <div ref={containerRef} className="map" />
}
