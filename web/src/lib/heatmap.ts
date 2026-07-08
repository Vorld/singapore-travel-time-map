// Heatmap view: colour the whole reachable field by travel time, as fine smooth
// bands (DESIGN-heatmap-multistart.md §2). The ramp anchors ARE the TIME_STOPS
// (§2.2), so a colour means the same minutes in the slider and on the map. Colours
// interpolate in OKLab; the legend CSS gradient uses the same space so they match.

import type { Feature, FeatureCollection, MultiPolygon as GeoMultiPolygon } from 'geojson'
import { difference, type MultiPolygon as ClipMultiPolygon } from 'polygon-clipping'
import { maskToMultiPolygon } from './contour'
import type { GridDef } from './grid'
import { TIME_STOPS } from './timeStops'

const BAND_STEP = 5 // minutes per band; fine enough to read as continuous
const RAMP_MAX = TIME_STOPS[TIME_STOPS.length - 1].minutes // last anchor (90)
const RAMP_MIN = TIME_STOPS[0].minutes // first anchor (15)
const REACHABLE_MAX = 254 // 255 = unreachable; everything <= 254 is reachable

// ---- OKLab colour interpolation -------------------------------------------------

type Triple = [number, number, number]

function hexToRgb(hex: string): Triple {
  const h = hex.replace('#', '')
  const s = h.length === 3 ? h.replace(/./g, (c) => c + c) : h
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
}

const srgbToLinear = (c: number) => {
  const x = c / 255
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}

const linearToSrgb = (x: number) => {
  const c = x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, c)) * 255)
}

function rgbToOklab([r, g, b]: Triple): Triple {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToHex([L, a, b]: Triple): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const r = linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
  const g = linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
  const bl = linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  return '#' + [r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')
}

const ANCHORS = TIME_STOPS.map((stop) => ({
  minutes: stop.minutes,
  hex: stop.color,
  lab: rgbToOklab(hexToRgb(stop.color)),
}))

/**
 * Colour for a travel time, interpolated through the TIME_STOPS ramp in OKLab.
 * Clamps below the first anchor (near colour) and above the last (far colour),
 * returning the exact anchor hex there so the end bands match the legend precisely.
 */
export function rampColor(minutes: number): string {
  if (minutes <= ANCHORS[0].minutes) return ANCHORS[0].hex
  const last = ANCHORS[ANCHORS.length - 1]
  if (minutes >= last.minutes) return last.hex
  let i = 1
  while (i < ANCHORS.length && ANCHORS[i].minutes < minutes) i++
  const lo = ANCHORS[i - 1]
  const hi = ANCHORS[i]
  const t = (minutes - lo.minutes) / (hi.minutes - lo.minutes)
  return oklabToHex([
    lo.lab[0] + (hi.lab[0] - lo.lab[0]) * t,
    lo.lab[1] + (hi.lab[1] - lo.lab[1]) * t,
    lo.lab[2] + (hi.lab[2] - lo.lab[2]) * t,
  ])
}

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

/**
 * CSS gradient colour-stops for the legend bar, positioned so each anchor lands under
 * its slider tick. Interpolate with `in oklab` to match the map bands.
 */
export function rampGradientStops(): string {
  const span = RAMP_MAX - RAMP_MIN
  return TIME_STOPS.map(
    (stop) => `${stop.color} ${(((stop.minutes - RAMP_MIN) / span) * 100).toFixed(0)}%`,
  ).join(', ')
}
