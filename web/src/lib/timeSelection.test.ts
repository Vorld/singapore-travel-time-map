import { describe, expect, it } from 'vitest'
import {
  boundsForBetweenMode,
  clampBetweenMaximum,
  clampBetweenMinimum,
  travelTimeSelectionMask,
} from './timeSelection'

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

  it('clamps only the handle being moved', () => {
    expect(clampBetweenMinimum(75, 60)).toBe(45)
    expect(clampBetweenMaximum(15, 60)).toBe(75)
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
