import { describe, expect, it } from 'vitest'
import { heatmapBands, rampColor, rampGradientStops } from './heatmap'
import { TIME_STOPS } from './timeStops'
import { reachableArea } from './contour'
import type { GridDef } from './grid'
import type { MultiPolygon } from 'geojson'

const NEAR = TIME_STOPS[0].color // red, 15 min
const FAR = TIME_STOPS[TIME_STOPS.length - 1].color // brown, 90 min
const isHex = (s: string) => /^#[0-9a-f]{6}$/.test(s)

function ringArea(ring: number[][]): number {
  let area = 0
  for (let index = 0; index < ring.length - 1; index++) {
    const [x1, y1] = ring[index]
    const [x2, y2] = ring[index + 1]
    area += x1 * y2 - x2 * y1
  }
  return area / 2
}

function multiPolygonArea(geometry: MultiPolygon): number {
  return geometry.coordinates.reduce(
    (total, polygon) =>
      total +
      Math.abs(ringArea(polygon[0])) -
      polygon.slice(1).reduce((sum, hole) => sum + Math.abs(ringArea(hole)), 0),
    0,
  )
}

describe('rampColor', () => {
  it('clamps to the exact anchor hex at and beyond the ends', () => {
    expect(rampColor(0)).toBe(NEAR)
    expect(rampColor(15)).toBe(NEAR)
    expect(rampColor(90)).toBe(FAR)
    expect(rampColor(240)).toBe(FAR)
  })

  it('interpolates to a valid, distinct colour in between', () => {
    const mid = rampColor(52)
    expect(isHex(mid)).toBe(true)
    expect(mid).not.toBe(NEAR)
    expect(mid).not.toBe(FAR)
  })

  it('returns every configured anchor exactly', () => {
    for (const stop of TIME_STOPS) expect(rampColor(stop.minutes)).toBe(stop.color)
  })
})

describe('rampGradientStops', () => {
  it('places every anchor under its slider tick (0%…100%)', () => {
    const stops = rampGradientStops()
    const expected = TIME_STOPS.map(
      (stop, index) =>
        `${stop.color} ${((index / (TIME_STOPS.length - 1)) * 100).toFixed(0)}%`,
    ).join(', ')
    expect(stops).toBe(expected)
  })
})

describe('heatmapBands', () => {
  const g: GridDef = {
    minLat: 0,
    minLng: 0,
    maxLat: 4,
    maxLng: 4,
    rows: 4,
    cols: 4,
    cellSizeMeters: 111000,
  }

  it('is empty when nothing is reachable', () => {
    const times = new Uint8Array(16).fill(255)
    expect(heatmapBands(g, times).features).toHaveLength(0)
  })

  it('emits banded features, each with a ramp colour, hottest nearest', () => {
    const times = new Uint8Array(16).fill(255)
    times[5] = 5 // near → red end
    times[6] = 50 // mid
    times[9] = 88 // far → brown end
    const fc = heatmapBands(g, times)
    expect(fc.type).toBe('FeatureCollection')
    expect(fc.features.length).toBeGreaterThan(0)
    for (const f of fc.features) {
      expect(f.geometry.type).toBe('MultiPolygon')
      expect(isHex((f.properties as { color: string }).color)).toBe(true)
    }
    // the nearest cell's band wears the near colour
    const colours = fc.features.map((f) => (f.properties as { color: string }).color)
    expect(colours).toContain(NEAR)
  })

  it('keeps a smoothed contour instead of drawing cell boxes', () => {
    const times = new Uint8Array(16).fill(255)
    times[5] = 5
    const fc = heatmapBands(g, times)
    const geometry = fc.features[0].geometry as MultiPolygon
    const ring = geometry.coordinates[0][0]

    expect(ring).toContainEqual([2, 1.5])
    expect(ring).toContainEqual([1.5, 1])
    expect(ring).not.toContainEqual([1, 1])
  })

  it('tiles mixed 2x2 patches up to the outer smooth contour', () => {
    const twoByTwo: GridDef = {
      minLat: 0,
      minLng: 0,
      maxLat: 2,
      maxLng: 2,
      rows: 2,
      cols: 2,
      cellSizeMeters: 111000,
    }
    const times = new Uint8Array([5, 10, 15, 20])
    const fc = heatmapBands(twoByTwo, times)
    const outer = reachableArea(twoByTwo, times, 254)!
    const area = fc.features.reduce(
      (sum, feature) => sum + multiPolygonArea(feature.geometry as MultiPolygon),
      0,
    )

    expect(area).toBeCloseTo(multiPolygonArea(outer))
  })
})
