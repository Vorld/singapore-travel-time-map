import { describe, expect, it } from 'vitest'
import { heatmapBands, rampColor, rampGradientStops } from './heatmap'
import { TIME_STOPS } from './timeStops'
import type { GridDef } from './grid'

const NEAR = TIME_STOPS[0].color // red, 15 min
const FAR = TIME_STOPS[TIME_STOPS.length - 1].color // brown, 90 min
const isHex = (s: string) => /^#[0-9a-f]{6}$/.test(s)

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
})

describe('rampGradientStops', () => {
  it('places each anchor under its slider tick (0%…100%)', () => {
    const stops = rampGradientStops()
    expect(stops).toContain(`${NEAR} 0%`)
    expect(stops).toContain(`${FAR} 100%`)
    // one stop per time stop
    expect(stops.split(',')).toHaveLength(TIME_STOPS.length)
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
})
