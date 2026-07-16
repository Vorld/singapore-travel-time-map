import type { MultiPolygon } from 'geojson'
import { maskToMultiPolygon } from './contour'
import type { GridDef } from './grid'
import { TIME_STOPS } from './timeStops'

export type TravelTimeSelectionMode = 'within' | 'between'

export interface TravelTimeSelection {
  mode: TravelTimeSelectionMode
  minimumMinutes: number
  maximumMinutes: number
}

export const DEFAULT_MINIMUM_MINUTES = TIME_STOPS[0].minutes
export const DEFAULT_MAXIMUM_MINUTES = TIME_STOPS[2].minutes

function exactStopIndex(minutes: number): number {
  return TIME_STOPS.findIndex((stop) => stop.minutes === minutes)
}

function stopIndexOr(minutes: number, fallbackIndex: number): number {
  const index = exactStopIndex(minutes)
  return index === -1 ? fallbackIndex : index
}

export function isTravelTimeStop(minutes: number): boolean {
  return exactStopIndex(minutes) !== -1
}

export function normalizedMaximumMinutes(minutes: number): number {
  const index = stopIndexOr(minutes, 2)
  return TIME_STOPS[index].minutes
}

/**
 * Restores a remembered lower bound when Between mode is entered. If the current
 * upper bound is the first stop, it is raised by one stop so the range is valid.
 */
export function boundsForBetweenMode(
  minimumMinutes: number,
  maximumMinutes: number,
): Pick<TravelTimeSelection, 'minimumMinutes' | 'maximumMinutes'> {
  const maximumIndex = stopIndexOr(maximumMinutes, 2)
  if (maximumIndex === 0) {
    return {
      minimumMinutes: TIME_STOPS[0].minutes,
      maximumMinutes: TIME_STOPS[1].minutes,
    }
  }

  const minimumIndex = Math.min(
    stopIndexOr(minimumMinutes, 0),
    maximumIndex - 1,
  )
  return {
    minimumMinutes: TIME_STOPS[minimumIndex].minutes,
    maximumMinutes: TIME_STOPS[maximumIndex].minutes,
  }
}

/** Clamp an actively moved lower handle one stop below the fixed upper handle. */
export function clampBetweenMinimum(
  minimumMinutes: number,
  maximumMinutes: number,
): number {
  const maximumIndex = stopIndexOr(maximumMinutes, 2)
  const highestMinimumIndex = Math.max(0, maximumIndex - 1)
  const minimumIndex = Math.min(
    stopIndexOr(minimumMinutes, 0),
    highestMinimumIndex,
  )
  return TIME_STOPS[minimumIndex].minutes
}

/** Clamp an actively moved upper handle one stop above the fixed lower handle. */
export function clampBetweenMaximum(
  maximumMinutes: number,
  minimumMinutes: number,
): number {
  const highestMinimumIndex = TIME_STOPS.length - 2
  const minimumIndex = Math.min(
    stopIndexOr(minimumMinutes, 0),
    highestMinimumIndex,
  )
  const maximumIndex = Math.max(
    stopIndexOr(maximumMinutes, 2),
    minimumIndex + 1,
  )
  return TIME_STOPS[maximumIndex].minutes
}

/**
 * Builds the canonical destination mask for a boundary selection. A cell matches
 * only when every start independently satisfies the predicate. Between uses a
 * lower-exclusive, upper-inclusive interval: lower < time <= upper.
 */
export function travelTimeSelectionMask(
  fields: readonly Uint8Array[],
  selection: TravelTimeSelection,
): Float64Array | null {
  if (fields.length === 0) return null

  const length = fields[0].length
  for (const field of fields) {
    if (field.length !== length) {
      throw new Error(
        `travel-time field length mismatch: expected ${length}, got ${field.length}`,
      )
    }
  }

  const mask = new Float64Array(length)
  for (let cellIndex = 0; cellIndex < length; cellIndex++) {
    let matches = true
    for (const field of fields) {
      const minutes = field[cellIndex]
      if (
        minutes > selection.maximumMinutes ||
        (selection.mode === 'between' && minutes <= selection.minimumMinutes)
      ) {
        matches = false
        break
      }
    }
    if (matches) mask[cellIndex] = 1
  }
  return mask
}

/** Convert the canonical selection mask into the boundary drawn by the map. */
export function travelTimeSelectionArea(
  grid: GridDef,
  fields: readonly Uint8Array[],
  selection: TravelTimeSelection,
): MultiPolygon | null {
  const mask = travelTimeSelectionMask(fields, selection)
  if (!mask) return null

  for (let index = 0; index < mask.length; index++) {
    if (mask[index] === 1) return maskToMultiPolygon(grid, mask)
  }
  return null
}
