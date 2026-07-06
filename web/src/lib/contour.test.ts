import { describe, expect, it } from 'vitest'
import { reachableArea } from './contour'
import type { GridDef } from './grid'

const g: GridDef = {
  minLat: 0,
  minLng: 0,
  maxLat: 4,
  maxLng: 4,
  rows: 4,
  cols: 4,
  cellSizeMeters: 111000,
}

describe('reachableArea', () => {
  it('returns null when nothing is reachable', () => {
    const times = new Uint8Array(16).fill(255)
    expect(reachableArea(g, times, 90)).toBeNull()
  })

  it('draws a polygon around the reachable block', () => {
    const times = new Uint8Array(16).fill(255)
    // 2x2 reachable block: cells (1,1),(1,2),(2,1),(2,2)
    for (const id of [5, 6, 9, 10]) times[id] = 10
    const area = reachableArea(g, times, 45)!
    expect(area.type).toBe('MultiPolygon')
    expect(area.coordinates.length).toBe(1)
    const [lngs, lats] = [0, 1].map((axis) => area.coordinates[0][0].map((pt) => pt[axis]))
    // boundary must sit between the block (cols/rows 1-2) and its neighbours
    expect(Math.min(...lngs)).toBeGreaterThan(0.5)
    expect(Math.max(...lngs)).toBeLessThan(3.5)
    expect(Math.min(...lats)).toBeGreaterThan(0.5)
    expect(Math.max(...lats)).toBeLessThan(3.5)
  })

  it('grows monotonically with the time budget', () => {
    const times = new Uint8Array(16).fill(255)
    times[5] = 10
    times[6] = 40
    times[9] = 70
    const ringLength = (minutes: number) =>
      reachableArea(g, times, minutes)!.coordinates[0][0].length
    expect(ringLength(90)).toBeGreaterThanOrEqual(ringLength(45))
    expect(ringLength(45)).toBeGreaterThanOrEqual(ringLength(15))
  })
})
