import type { MultiPolygon } from 'geojson'
import { maskToMultiPolygon } from './contour'
import type { GridDef } from './grid'

export type TravelTimeSelectionMode = 'within' | 'between'
export type TravelTimeIntervalMinutes = 1 | 5 | 15
export type TravelTimeScaleMaximum = 90 | 150

export interface TravelTimeSelection {
  mode: TravelTimeSelectionMode
  minimumMinutes: number
  maximumMinutes: number
}

export const DEFAULT_INTERVAL_MINUTES: TravelTimeIntervalMinutes = 15
export const DEFAULT_MINIMUM_MINUTES = DEFAULT_INTERVAL_MINUTES
export const DEFAULT_MAXIMUM_MINUTES = 45
export const DEFAULT_SCALE_MAXIMUM_MINUTES: TravelTimeScaleMaximum = 90
export const EXTENDED_SCALE_MAXIMUM_MINUTES: TravelTimeScaleMaximum = 150

export function isTravelTimeIntervalMinutes(
  value: number,
): value is TravelTimeIntervalMinutes {
  return value === 1 || value === 5 || value === 15
}

export function isTravelTimeScaleMaximum(
  value: number,
): value is TravelTimeScaleMaximum {
  return (
    value === DEFAULT_SCALE_MAXIMUM_MINUTES ||
    value === EXTENDED_SCALE_MAXIMUM_MINUTES
  )
}

export function minimumMinutesForInterval(
  intervalMinutes: TravelTimeIntervalMinutes,
): number {
  return intervalMinutes === DEFAULT_INTERVAL_MINUTES ? DEFAULT_MINIMUM_MINUTES : 0
}

export function isSelectableMinutes(
  minutes: number,
  intervalMinutes: TravelTimeIntervalMinutes,
  scaleMaximumMinutes: TravelTimeScaleMaximum = DEFAULT_SCALE_MAXIMUM_MINUTES,
): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes >= minimumMinutesForInterval(intervalMinutes) &&
    minutes <= scaleMaximumMinutes &&
    minutes % intervalMinutes === 0
  )
}

/** Clamp and snap a minute value to the nearest value on the interval's grid. */
export function snapMinutesToInterval(
  minutes: number,
  intervalMinutes: TravelTimeIntervalMinutes,
  scaleMaximumMinutes: TravelTimeScaleMaximum = DEFAULT_SCALE_MAXIMUM_MINUTES,
): number {
  const finiteMinutes = Number.isFinite(minutes) ? minutes : DEFAULT_MAXIMUM_MINUTES
  const clampedMinutes = Math.min(
    scaleMaximumMinutes,
    Math.max(minimumMinutesForInterval(intervalMinutes), finiteMinutes),
  )
  return Math.min(
    scaleMaximumMinutes,
    Math.max(
      minimumMinutesForInterval(intervalMinutes),
      Math.round(clampedMinutes / intervalMinutes) * intervalMinutes,
    ),
  )
}

export function normalizedMaximumMinutes(
  minutes: number,
  intervalMinutes: TravelTimeIntervalMinutes = DEFAULT_INTERVAL_MINUTES,
  scaleMaximumMinutes: TravelTimeScaleMaximum = DEFAULT_SCALE_MAXIMUM_MINUTES,
): number {
  return snapMinutesToInterval(minutes, intervalMinutes, scaleMaximumMinutes)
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
  scaleMaximumMinutes: TravelTimeScaleMaximum = DEFAULT_SCALE_MAXIMUM_MINUTES,
): Pick<TravelTimeSelection, 'minimumMinutes' | 'maximumMinutes'> {
  const normalizedMinimum = snapMinutesToInterval(
    minimumMinutes,
    intervalMinutes,
    scaleMaximumMinutes,
  )
  const normalizedMaximum = snapMinutesToInterval(
    maximumMinutes,
    intervalMinutes,
    scaleMaximumMinutes,
  )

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
  scaleMaximumMinutes: TravelTimeScaleMaximum = DEFAULT_SCALE_MAXIMUM_MINUTES,
): number {
  const normalizedMaximum = snapMinutesToInterval(
    maximumMinutes,
    intervalMinutes,
    scaleMaximumMinutes,
  )
  return Math.min(
    snapMinutesToInterval(minimumMinutes, intervalMinutes, scaleMaximumMinutes),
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
  scaleMaximumMinutes: TravelTimeScaleMaximum = DEFAULT_SCALE_MAXIMUM_MINUTES,
): number {
  const normalizedMinimum = snapMinutesToInterval(
    minimumMinutes,
    intervalMinutes,
    scaleMaximumMinutes,
  )
  return Math.min(
    scaleMaximumMinutes,
    Math.max(
      snapMinutesToInterval(maximumMinutes, intervalMinutes, scaleMaximumMinutes),
      normalizedMinimum + intervalMinutes,
    ),
  )
}

/**
 * Normalize both remembered bounds after the interval or scale changes. A change
 * can collapse a narrow range onto one value; prefer advancing its upper bound,
 * then fall back to moving its lower bound at the active scale maximum.
 */
export function normalizedSelectionBounds(
  selection: TravelTimeSelection,
  intervalMinutes: TravelTimeIntervalMinutes,
  scaleMaximumMinutes: TravelTimeScaleMaximum = DEFAULT_SCALE_MAXIMUM_MINUTES,
): Pick<TravelTimeSelection, 'minimumMinutes' | 'maximumMinutes'> {
  const minimumMinutes = snapMinutesToInterval(
    selection.minimumMinutes,
    intervalMinutes,
    scaleMaximumMinutes,
  )
  const maximumMinutes = snapMinutesToInterval(
    selection.maximumMinutes,
    intervalMinutes,
    scaleMaximumMinutes,
  )

  if (selection.mode === 'within' || minimumMinutes < maximumMinutes) {
    return { minimumMinutes, maximumMinutes }
  }

  if (maximumMinutes + intervalMinutes <= scaleMaximumMinutes) {
    return {
      minimumMinutes: maximumMinutes,
      maximumMinutes: maximumMinutes + intervalMinutes,
    }
  }

  return {
    minimumMinutes: scaleMaximumMinutes - intervalMinutes,
    maximumMinutes: scaleMaximumMinutes,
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

interface TravelTimeSelectionMaskResult {
  mask: Float64Array
  matchingCellCount: number
}

function buildTravelTimeSelectionMask(
  fields: readonly Uint8Array[],
  selection: TravelTimeSelection,
): TravelTimeSelectionMaskResult | null {
  const length = validatedFieldLength(fields)
  if (length === null) return null

  const mask = new Float64Array(length)
  let matchingCellCount = 0
  for (let cellIndex = 0; cellIndex < length; cellIndex++) {
    if (destinationMatchesSelection(fields, cellIndex, selection)) {
      mask[cellIndex] = 1
      matchingCellCount++
    }
  }
  return { mask, matchingCellCount }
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

export interface TravelTimeSelectionAreaResult {
  boundary: MultiPolygon | null
  matchingCellCount: number
}

/** Build the boundary and its matched-cell count from one canonical mask pass. */
export function travelTimeSelectionAreaResult(
  grid: GridDef,
  fields: readonly Uint8Array[],
  selection: TravelTimeSelection,
): TravelTimeSelectionAreaResult | null {
  const result = buildTravelTimeSelectionMask(fields, selection)
  if (!result) return null

  return {
    boundary:
      result.matchingCellCount > 0
        ? maskToMultiPolygon(grid, result.mask)
        : null,
    matchingCellCount: result.matchingCellCount,
  }
}
