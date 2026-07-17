import { describe, expect, it } from 'vitest'
import {
  boundsForBetweenMode,
  clampBetweenMaximum,
  clampBetweenMinimum,
  hasTravelTimeSelectionMatch,
  isSelectableMinutes,
  normalizedSelectionBounds,
  snapMinutesToInterval,
  travelTimeSelectionAreaResult,
} from './timeSelection'

describe('travel-time interval grids', () => {
  it('uses true zero for fine intervals and 15 for the default interval', () => {
    expect(isSelectableMinutes(0, 1)).toBe(true)
    expect(isSelectableMinutes(0, 5)).toBe(true)
    expect(isSelectableMinutes(0, 15)).toBe(false)
    expect(isSelectableMinutes(1, 1)).toBe(true)
    expect(isSelectableMinutes(5, 5)).toBe(true)
    expect(isSelectableMinutes(15, 15)).toBe(true)
    expect(isSelectableMinutes(-1, 1)).toBe(false)
    expect(isSelectableMinutes(4, 5)).toBe(false)
    expect(isSelectableMinutes(14, 15)).toBe(false)
    expect(isSelectableMinutes(91, 1)).toBe(false)
    expect(isSelectableMinutes(150, 1, 150)).toBe(true)
    expect(isSelectableMinutes(150, 5, 150)).toBe(true)
    expect(isSelectableMinutes(150, 15, 150)).toBe(true)
    expect(isSelectableMinutes(0, 15, 150)).toBe(false)
    expect(isSelectableMinutes(151, 1, 150)).toBe(false)
  })

  it('snaps to the nearest valid value and clamps at each endpoint', () => {
    expect(snapMinutesToInterval(0, 1)).toBe(0)
    expect(snapMinutesToInterval(1, 5)).toBe(0)
    expect(snapMinutesToInterval(1, 15)).toBe(15)
    expect(snapMinutesToInterval(22, 15)).toBe(15)
    expect(snapMinutesToInterval(23, 15)).toBe(30)
    expect(snapMinutesToInterval(47, 5)).toBe(45)
    expect(snapMinutesToInterval(89, 5)).toBe(90)
    expect(snapMinutesToInterval(47, 1)).toBe(47)
    expect(snapMinutesToInterval(149, 15, 150)).toBe(150)
    expect(snapMinutesToInterval(151, 1, 150)).toBe(150)
  })

  it('preserves fine-compatible bounds and repairs coarsened ranges', () => {
    expect(
      normalizedSelectionBounds(
        { mode: 'between', minimumMinutes: 15, maximumMinutes: 45 },
        1,
      ),
    ).toEqual({ minimumMinutes: 15, maximumMinutes: 45 })
    expect(
      normalizedSelectionBounds(
        { mode: 'between', minimumMinutes: 6, maximumMinutes: 7 },
        5,
      ),
    ).toEqual({ minimumMinutes: 5, maximumMinutes: 10 })
    expect(
      normalizedSelectionBounds(
        { mode: 'between', minimumMinutes: 0, maximumMinutes: 1 },
        5,
      ),
    ).toEqual({ minimumMinutes: 0, maximumMinutes: 5 })
    expect(
      normalizedSelectionBounds(
        { mode: 'between', minimumMinutes: 0, maximumMinutes: 5 },
        15,
      ),
    ).toEqual({ minimumMinutes: 15, maximumMinutes: 30 })
    expect(
      normalizedSelectionBounds(
        { mode: 'between', minimumMinutes: 88, maximumMinutes: 89 },
        15,
      ),
    ).toEqual({ minimumMinutes: 75, maximumMinutes: 90 })
    expect(
      normalizedSelectionBounds(
        { mode: 'between', minimumMinutes: 120, maximumMinutes: 150 },
        15,
        150,
      ),
    ).toEqual({ minimumMinutes: 120, maximumMinutes: 150 })
    expect(
      normalizedSelectionBounds(
        { mode: 'between', minimumMinutes: 120, maximumMinutes: 150 },
        15,
        90,
      ),
    ).toEqual({ minimumMinutes: 75, maximumMinutes: 90 })
  })
})

describe('Between-mode bounds', () => {
  it('restores a remembered lower bound below the current upper bound', () => {
    expect(boundsForBetweenMode(30, 60)).toEqual({
      minimumMinutes: 30,
      maximumMinutes: 60,
    })
    expect(boundsForBetweenMode(75, 60)).toEqual({
      minimumMinutes: 45,
      maximumMinutes: 60,
    })
  })

  it('raises a 15-minute upper bound to create the smallest valid range', () => {
    expect(boundsForBetweenMode(15, 15)).toEqual({
      minimumMinutes: 15,
      maximumMinutes: 30,
    })
  })

  it('uses the active interval and keeps an upper bound that has room below it', () => {
    expect(boundsForBetweenMode(0, 0, 1)).toEqual({
      minimumMinutes: 0,
      maximumMinutes: 1,
    })
    expect(boundsForBetweenMode(0, 0, 5)).toEqual({
      minimumMinutes: 0,
      maximumMinutes: 5,
    })
    expect(boundsForBetweenMode(15, 15, 1)).toEqual({
      minimumMinutes: 14,
      maximumMinutes: 15,
    })
    expect(boundsForBetweenMode(15, 15, 5)).toEqual({
      minimumMinutes: 10,
      maximumMinutes: 15,
    })
  })

  it('clamps only the handle being moved', () => {
    expect(clampBetweenMinimum(75, 60)).toBe(45)
    expect(clampBetweenMaximum(15, 60)).toBe(75)
    expect(clampBetweenMinimum(49, 50, 5)).toBe(45)
    expect(clampBetweenMaximum(46, 45, 5)).toBe(50)
    expect(clampBetweenMaximum(150, 120, 15, 150)).toBe(150)
    expect(clampBetweenMinimum(149, 150, 1, 150)).toBe(149)
  })
})

describe('travelTimeSelectionAreaResult', () => {
  const fields = [
    new Uint8Array([15, 16, 30, 45, 255]),
    new Uint8Array([15, 20, 29, 50, 30]),
  ]
  const grid = {
    minLat: 1.2,
    minLng: 103.6,
    maxLat: 1.21,
    maxLng: 103.65,
    rows: 1,
    cols: 5,
    cellSizeMeters: 1000,
  }

  it('includes a destination only when every start is within the upper bound', () => {
    const result = travelTimeSelectionAreaResult(grid, fields, {
      mode: 'within',
      minimumMinutes: 15,
      maximumMinutes: 30,
    })

    expect(result?.matchingCellCount).toBe(3)
  })

  it('applies the lower-exclusive, upper-inclusive predicate to every start', () => {
    const result = travelTimeSelectionAreaResult(grid, fields, {
      mode: 'between',
      minimumMinutes: 15,
      maximumMinutes: 30,
    })

    expect(result?.matchingCellCount).toBe(2)
  })

  it('includes exact zero only for a Within-zero selection', () => {
    const zeroField = [new Uint8Array([0, 1, 5])]
    const zeroGrid = { ...grid, cols: 3, maxLng: 103.63 }

    expect(
      travelTimeSelectionAreaResult(zeroGrid, zeroField, {
        mode: 'within',
        minimumMinutes: 0,
        maximumMinutes: 0,
      })?.matchingCellCount,
    ).toBe(1)
    expect(
      travelTimeSelectionAreaResult(zeroGrid, zeroField, {
        mode: 'between',
        minimumMinutes: 0,
        maximumMinutes: 5,
      })?.matchingCellCount,
    ).toBe(2)
  })

  it('counts the same shared matches used to build the boundary', () => {
    const grid = {
      minLat: 1.2,
      minLng: 103.6,
      maxLat: 1.23,
      maxLng: 103.63,
      rows: 3,
      cols: 3,
      cellSizeMeters: 1000,
    }
    const result = travelTimeSelectionAreaResult(
      grid,
      [
        new Uint8Array([0, 5, 10, 15, 20, 25, 30, 255, 45]),
        new Uint8Array([0, 6, 9, 18, 19, 26, 29, 35, 255]),
      ],
      { mode: 'between', minimumMinutes: 10, maximumMinutes: 30 },
    )

    expect(result?.matchingCellCount).toBe(4)
    expect(result?.boundary).not.toBeNull()
  })

  it('returns a zero count and no boundary for a valid empty result', () => {
    const result = travelTimeSelectionAreaResult(
      {
        minLat: 1.2,
        minLng: 103.6,
        maxLat: 1.21,
        maxLng: 103.61,
        rows: 1,
        cols: 1,
        cellSizeMeters: 1000,
      },
      [new Uint8Array([30])],
      { mode: 'within', minimumMinutes: 0, maximumMinutes: 0 },
    )

    expect(result).toEqual({ boundary: null, matchingCellCount: 0 })
  })

  it('reports whether the exact selection has any matching destination', () => {
    expect(
      hasTravelTimeSelectionMatch(fields, {
        mode: 'between',
        minimumMinutes: 15,
        maximumMinutes: 30,
      }),
    ).toBe(true)
    expect(
      hasTravelTimeSelectionMatch(fields, {
        mode: 'between',
        minimumMinutes: 30,
        maximumMinutes: 44,
      }),
    ).toBe(false)
    expect(
      hasTravelTimeSelectionMatch([], {
        mode: 'within',
        minimumMinutes: 15,
        maximumMinutes: 45,
      }),
    ).toBe(false)
  })

  it('returns no result without a start and rejects mismatched fields', () => {
    expect(
      travelTimeSelectionAreaResult(grid, [], {
        mode: 'within',
        minimumMinutes: 15,
        maximumMinutes: 45,
      }),
    ).toBeNull()
    expect(() =>
      travelTimeSelectionAreaResult(
        grid,
        [new Uint8Array(2), new Uint8Array(3)],
        {
          mode: 'within',
          minimumMinutes: 15,
          maximumMinutes: 45,
        },
      ),
    ).toThrow('travel-time field length mismatch')
  })
})
