import { describe, expect, it } from 'vitest'
import {
  cellIdAt,
  centroid,
  countValidCells,
  isValidCell,
  snapToValidCell,
  type GridDef,
} from './grid'

const g: GridDef = {
  minLat: 1.2,
  minLng: 103.6,
  maxLat: 1.5,
  maxLng: 104.0,
  rows: 30,
  cols: 40,
  cellSizeMeters: 1000,
}

function bitmapWith(...validIds: number[]): Uint8Array {
  const bitmap = new Uint8Array(Math.ceil((g.rows * g.cols) / 8))
  for (const id of validIds) bitmap[id >> 3] |= 0x80 >> (id & 7)
  return bitmap
}

describe('cell math', () => {
  it('centroid round-trips through cellIdAt', () => {
    for (const id of [0, 39, 40, 617, g.rows * g.cols - 1]) {
      const c = centroid(g, id)
      expect(cellIdAt(g, c.lat, c.lng)).toBe(id)
    }
  })

  it('returns null outside the box', () => {
    expect(cellIdAt(g, 0, 100)).toBeNull()
    expect(cellIdAt(g, 1.5, 103.8)).toBeNull() // maxLat is exclusive
  })
})

describe('bitmap', () => {
  it('reads MSB-first packed bits (numpy packbits order)', () => {
    const bitmap = bitmapWith(0, 7, 8, 617)
    expect(isValidCell(bitmap, 0)).toBe(true)
    expect(isValidCell(bitmap, 7)).toBe(true)
    expect(isValidCell(bitmap, 8)).toBe(true)
    expect(isValidCell(bitmap, 617)).toBe(true)
    expect(isValidCell(bitmap, 1)).toBe(false)
    expect(isValidCell(bitmap, 616)).toBe(false)
  })

  it('counts only cells inside the declared grid, not bitmap padding', () => {
    expect(countValidCells(new Uint8Array([0b1010_0000, 0xff]), 5)).toBe(2)
  })
})

describe('snapToValidCell', () => {
  it('returns the containing cell when it is valid', () => {
    const c = centroid(g, 617)
    expect(snapToValidCell(g, bitmapWith(617), c.lat, c.lng)).toBe(617)
  })

  it('snaps to the nearest valid neighbour when the hit cell is sea', () => {
    const c = centroid(g, 617)
    // 618 = one column east; 700 is several rows/columns away
    expect(snapToValidCell(g, bitmapWith(618, 700), c.lat, c.lng)).toBe(618)
  })

  it('gives up beyond maxRings', () => {
    const c = centroid(g, 0)
    expect(snapToValidCell(g, bitmapWith(617), c.lat, c.lng, 2)).toBeNull()
  })
})
