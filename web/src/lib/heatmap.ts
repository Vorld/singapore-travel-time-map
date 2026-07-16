// Heatmap view: turn one travel-time field into fine, smooth colour bands.

import type { Feature, FeatureCollection, MultiPolygon as GeoMultiPolygon } from 'geojson'
import { difference, type MultiPolygon as ClipMultiPolygon } from 'polygon-clipping'
import { maskToMultiPolygon } from './contour'
import type { GridDef } from './grid'
import { rampColor, TIME_STOPS } from './travelTimeColors'

const BAND_STEP = 5 // minutes per band; fine enough to read as continuous
const RAMP_MAX = TIME_STOPS[TIME_STOPS.length - 1].minutes // last anchor (90)
const REACHABLE_MAX = 254 // 255 = unreachable; everything <= 254 is reachable

// ---- Band builder ---------------------------------------------------------------

function cumulativeArea(
  g: GridDef,
  travelTimes: Uint8Array,
  minutes: number,
): GeoMultiPolygon | null {
  const mask = new Float64Array(travelTimes.length)
  let any = false
  for (let i = 0; i < travelTimes.length; i++) {
    if (travelTimes[i] <= minutes) {
      mask[i] = 1
      any = true
    }
  }
  return any ? maskToMultiPolygon(g, mask, 0.5) : null
}

function bandHasCells(travelTimes: Uint8Array, lower: number, upper: number): boolean {
  for (let i = 0; i < travelTimes.length; i++) {
    const minutes = travelTimes[i]
    if (minutes > lower && minutes <= upper) return true
  }
  return false
}

function toClipMultiPolygon(geometry: GeoMultiPolygon): ClipMultiPolygon {
  return geometry.coordinates.map((polygon) =>
    polygon.map((ring) => ring.map(([lng, lat]) => [lng, lat])),
  )
}

function fromClipMultiPolygon(coordinates: ClipMultiPolygon): GeoMultiPolygon {
  return { type: 'MultiPolygon', coordinates }
}

function bandGeometry(
  upper: GeoMultiPolygon,
  lower: GeoMultiPolygon | null,
): GeoMultiPolygon | null {
  if (!lower) return upper
  const clipped = difference(toClipMultiPolygon(upper), toClipMultiPolygon(lower))
  return clipped.length > 0 ? fromClipMultiPolygon(clipped) : null
}

/**
 * Fine smooth bands of the reachable field, each a Feature filled with its ramp
 * colour (property `color`). Bands are built from cumulative contours: band N is the
 * smooth region reachable by its upper threshold minus the previous cumulative region.
 * The actual subtraction is handled by polygon-clipping, so adjacent bands share
 * contour boundaries without invalid manual hole construction.
 */
export function heatmapBands(g: GridDef, travelTimes: Uint8Array): FeatureCollection {
  const features: Feature[] = []
  const uppers: number[] = []
  for (let t = BAND_STEP; t <= RAMP_MAX; t += BAND_STEP) uppers.push(t)
  uppers.push(REACHABLE_MAX)

  let lower = -1 // so the first band includes the origin cell (time 0)
  let previous: GeoMultiPolygon | null = null
  for (const upper of uppers) {
    const cumulative = cumulativeArea(g, travelTimes, upper)
    if (cumulative && bandHasCells(travelTimes, lower, upper)) {
      const geometry = bandGeometry(cumulative, previous)
      const centre = upper >= REACHABLE_MAX ? RAMP_MAX : (Math.max(lower, 0) + upper) / 2
      if (geometry) {
        features.push({
          type: 'Feature',
          properties: { color: rampColor(centre), minutes: Math.round(centre) },
          geometry,
        })
      }
    }
    previous = cumulative
    lower = upper
  }

  return { type: 'FeatureCollection', features }
}
