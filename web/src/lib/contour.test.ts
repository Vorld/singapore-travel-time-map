import type { MultiPolygon } from 'geojson'
import { describe, expect, it } from 'vitest'
import { reachableArea } from './contour'
import type { GridDef } from './grid'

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
    const areaAt = (minutes: number) => multiPolygonArea(reachableArea(g, times, minutes)!)
    expect(areaAt(45)).toBeGreaterThan(areaAt(15))
    expect(areaAt(90)).toBeGreaterThan(areaAt(45))
  })
})
