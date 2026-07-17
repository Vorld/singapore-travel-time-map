import type { MultiPolygon } from 'geojson'
import { maskToMultiPolygon } from './contour'
import type { GridDef } from './grid'

export type TravelTimeSelectionMode = 'within' | 'between'
export type TravelTimeIntervalMinutes = 1 | 5 | 15

export interface TravelTimeSelection {
  mode: TravelTimeSelectionMode
  minimumMinutes: number
  maximumMinutes: number
}

export const DEFAULT_INTERVAL_MINUTES: TravelTimeIntervalMinutes = 15
export const DEFAULT_MINIMUM_MINUTES = DEFAULT_INTERVAL_MINUTES
export const DEFAULT_MAXIMUM_MINUTES = 45
export const MAXIMUM_MINUTES = 90

export function isTravelTimeIntervalMinutes(
  value: number,
): value is TravelTimeIntervalMinutes {
  return value === 1 || value === 5 || value === 15
}

export function minimumMinutesForInterval(
  intervalMinutes: TravelTimeIntervalMinutes,
): number {
  return intervalMinutes === DEFAULT_INTERVAL_MINUTES ? DEFAULT_MINIMUM_MINUTES : 0
}

export function isSelectableMinutes(
  minutes: number,
  intervalMinutes: TravelTimeIntervalMinutes,
): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes >= minimumMinutesForInterval(intervalMinutes) &&
    minutes <= MAXIMUM_MINUTES &&
    minutes % intervalMinutes === 0
  )
}

/** Clamp and snap a minute value to the nearest value on the interval's grid. */
export function snapMinutesToInterval(
  minutes: number,
  intervalMinutes: TravelTimeIntervalMinutes,
): number {
  const finiteMinutes = Number.isFinite(minutes) ? minutes : DEFAULT_MAXIMUM_MINUTES
  const clampedMinutes = Math.min(
    MAXIMUM_MINUTES,
    Math.max(minimumMinutesForInterval(intervalMinutes), finiteMinutes),
  )
  return Math.min(
    MAXIMUM_MINUTES,
    Math.max(
      minimumMinutesForInterval(intervalMinutes),
      Math.round(clampedMinutes / intervalMinutes) * intervalMinutes,
    ),
  )
}

export function normalizedMaximumMinutes(
  minutes: number,
  intervalMinutes: TravelTimeIntervalMinutes = DEFAULT_INTERVAL_MINUTES,
): number {
  return snapMinutesToInterval(minutes, intervalMinutes)
}

/**
 * Restores a remembered lower bound when Between mode is entered. Prefer keeping
 * the upper bound fixed and moving the lower bound one step below it; only raise
 * the upper bound when it is already at the interval's minimum.
 */
export function boundsForBetweenMode(
  minimumMinutes: number,
  maximumMinutes: number,
  intervalMinutes: TravelTimeIntervalMinutes = DEFAULT_INTERVAL_MINUTES,
): Pick<TravelTimeSelection, 'minimumMinutes' | 'maximumMinutes'> {
  const normalizedMinimum = snapMinutesToInterval(minimumMinutes, intervalMinutes)
  const normalizedMaximum = snapMinutesToInterval(maximumMinutes, intervalMinutes)

  if (normalizedMinimum < normalizedMaximum) {
    return {
      minimumMinutes: normalizedMinimum,
      maximumMinutes: normalizedMaximum,
    }
  }

  const intervalMinimum = minimumMinutesForInterval(intervalMinutes)
  if (normalizedMaximum > intervalMinimum) {
    return {
      minimumMinutes: normalizedMaximum - intervalMinutes,
      maximumMinutes: normalizedMaximum,
    }
  }

  return {
    minimumMinutes: intervalMinimum,
    maximumMinutes: intervalMinimum + intervalMinutes,
  }
}

/** Clamp an actively moved lower handle one interval below the fixed upper handle. */
export function clampBetweenMinimum(
  minimumMinutes: number,
  maximumMinutes: number,
  intervalMinutes: TravelTimeIntervalMinutes = DEFAULT_INTERVAL_MINUTES,
): number {
  const normalizedMaximum = snapMinutesToInterval(maximumMinutes, intervalMinutes)
  return Math.min(
    snapMinutesToInterval(minimumMinutes, intervalMinutes),
    Math.max(
      minimumMinutesForInterval(intervalMinutes),
      normalizedMaximum - intervalMinutes,
    ),
  )
}

/** Clamp an actively moved upper handle one interval above the fixed lower handle. */
export function clampBetweenMaximum(
  maximumMinutes: number,
  minimumMinutes: number,
  intervalMinutes: TravelTimeIntervalMinutes = DEFAULT_INTERVAL_MINUTES,
): number {
  const normalizedMinimum = snapMinutesToInterval(minimumMinutes, intervalMinutes)
  return Math.min(
    MAXIMUM_MINUTES,
    Math.max(
      snapMinutesToInterval(maximumMinutes, intervalMinutes),
      normalizedMinimum + intervalMinutes,
    ),
  )
}

/**
 * Normalize both remembered bounds after the interval changes. Coarsening can
 * collapse a narrow range onto one value; prefer advancing its upper bound, then
 * fall back to moving its lower bound when the range already ends at 90 minutes.
 */
export function selectionBoundsForInterval(
  selection: TravelTimeSelection,
  intervalMinutes: TravelTimeIntervalMinutes,
): Pick<TravelTimeSelection, 'minimumMinutes' | 'maximumMinutes'> {
  const minimumMinutes = snapMinutesToInterval(
    selection.minimumMinutes,
    intervalMinutes,
  )
  const maximumMinutes = snapMinutesToInterval(
    selection.maximumMinutes,
    intervalMinutes,
  )

  if (selection.mode === 'within' || minimumMinutes < maximumMinutes) {
    return { minimumMinutes, maximumMinutes }
  }

  if (maximumMinutes + intervalMinutes <= MAXIMUM_MINUTES) {
    return {
      minimumMinutes: maximumMinutes,
      maximumMinutes: maximumMinutes + intervalMinutes,
    }
  }

  return {
    minimumMinutes: MAXIMUM_MINUTES - intervalMinutes,
    maximumMinutes: MAXIMUM_MINUTES,
  }
}

function validatedFieldLength(fields: readonly Uint8Array[]): number | null {
  if (fields.length === 0) return null

  const length = fields[0].length
  for (const field of fields) {
    if (field.length !== length) {
      throw new Error(
        `travel-time field length mismatch: expected ${length}, got ${field.length}`,
      )
    }
  }
  return length
}

function destinationMatchesSelection(
  fields: readonly Uint8Array[],
  cellIndex: number,
  selection: TravelTimeSelection,
): boolean {
  for (const field of fields) {
    const minutes = field[cellIndex]
    if (
      minutes > selection.maximumMinutes ||
      (selection.mode === 'between' && minutes <= selection.minimumMinutes)
    ) {
      return false
    }
  }
  return true
}

/** Check exact selection feedback without allocating or contouring a destination mask. */
export function hasTravelTimeSelectionMatch(
  fields: readonly Uint8Array[],
  selection: TravelTimeSelection,
): boolean {
  const length = validatedFieldLength(fields)
  if (length === null) return false

  for (let cellIndex = 0; cellIndex < length; cellIndex++) {
    if (destinationMatchesSelection(fields, cellIndex, selection)) return true
  }
  return false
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
  const length = validatedFieldLength(fields)
  if (length === null) return null

  const mask = new Float64Array(length)
  for (let cellIndex = 0; cellIndex < length; cellIndex++) {
    if (destinationMatchesSelection(fields, cellIndex, selection)) {
      mask[cellIndex] = 1
    }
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
