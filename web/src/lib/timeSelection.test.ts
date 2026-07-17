import { describe, expect, it } from 'vitest'
import {
  boundsForBetweenMode,
  clampBetweenMaximum,
  clampBetweenMinimum,
  hasTravelTimeSelectionMatch,
  isSelectableMinutes,
  selectionBoundsForInterval,
  snapMinutesToInterval,
  travelTimeSelectionMask,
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
  })

  it('preserves fine-compatible bounds and repairs coarsened ranges', () => {
    expect(
      selectionBoundsForInterval(
        { mode: 'between', minimumMinutes: 15, maximumMinutes: 45 },
        1,
      ),
    ).toEqual({ minimumMinutes: 15, maximumMinutes: 45 })
    expect(
      selectionBoundsForInterval(
        { mode: 'between', minimumMinutes: 6, maximumMinutes: 7 },
        5,
      ),
    ).toEqual({ minimumMinutes: 5, maximumMinutes: 10 })
    expect(
      selectionBoundsForInterval(
        { mode: 'between', minimumMinutes: 0, maximumMinutes: 1 },
        5,
      ),
    ).toEqual({ minimumMinutes: 0, maximumMinutes: 5 })
    expect(
      selectionBoundsForInterval(
        { mode: 'between', minimumMinutes: 0, maximumMinutes: 5 },
        15,
      ),
    ).toEqual({ minimumMinutes: 15, maximumMinutes: 30 })
    expect(
      selectionBoundsForInterval(
        { mode: 'between', minimumMinutes: 88, maximumMinutes: 89 },
        15,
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
  })
})

describe('travelTimeSelectionMask', () => {
  const fields = [
    new Uint8Array([15, 16, 30, 45, 255]),
    new Uint8Array([15, 20, 29, 50, 30]),
  ]

  it('includes a destination only when every start is within the upper bound', () => {
    const mask = travelTimeSelectionMask(fields, {
      mode: 'within',
      minimumMinutes: 15,
      maximumMinutes: 30,
    })

    expect(Array.from(mask!)).toEqual([1, 1, 1, 0, 0])
  })

  it('applies the lower-exclusive, upper-inclusive predicate to every start', () => {
    const mask = travelTimeSelectionMask(fields, {
      mode: 'between',
      minimumMinutes: 15,
      maximumMinutes: 30,
    })

    expect(Array.from(mask!)).toEqual([0, 1, 1, 0, 0])
  })

  it('includes exact zero only for a Within-zero selection', () => {
    const zeroField = [new Uint8Array([0, 1, 5])]

    expect(
      Array.from(
        travelTimeSelectionMask(zeroField, {
          mode: 'within',
          minimumMinutes: 0,
          maximumMinutes: 0,
        })!,
      ),
    ).toEqual([1, 0, 0])
    expect(
      Array.from(
        travelTimeSelectionMask(zeroField, {
          mode: 'between',
          minimumMinutes: 0,
          maximumMinutes: 5,
        })!,
      ),
    ).toEqual([0, 1, 1])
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

  it('returns no mask without a start and rejects mismatched fields', () => {
    expect(
      travelTimeSelectionMask([], {
        mode: 'within',
        minimumMinutes: 15,
        maximumMinutes: 45,
      }),
    ).toBeNull()
    expect(() =>
      travelTimeSelectionMask([new Uint8Array(2), new Uint8Array(3)], {
        mode: 'within',
        minimumMinutes: 15,
        maximumMinutes: 45,
      }),
    ).toThrow('travel-time field length mismatch')
  })
})
