import { MAX_STARTS } from './starts'
import {
  boundsForBetweenMode,
  DEFAULT_INTERVAL_MINUTES,
  DEFAULT_MAXIMUM_MINUTES,
  DEFAULT_SCALE_MAXIMUM_MINUTES,
  isSelectableMinutes,
  isTravelTimeIntervalMinutes,
  isTravelTimeScaleMaximum,
  minimumMinutesForInterval,
  snapMinutesToInterval,
  type TravelTimeIntervalMinutes,
  type TravelTimeScaleMaximum,
  type TravelTimeSelection,
  type TravelTimeSelectionMode,
} from './timeSelection'

export type UrlView = 'reach' | 'heatmap'

export interface ParsedUrlState {
  cellIds: number[]
  point: { lat: number; lng: number } | null
  minutes: number
  intervalMinutes: TravelTimeIntervalMinutes
  scaleMaximumMinutes: TravelTimeScaleMaximum
  selectionMode: TravelTimeSelectionMode
  minimumMinutes: number
  showAreaPercentage: boolean
  view: UrlView
}

function parseInterval(raw: string | null): TravelTimeIntervalMinutes {
  const intervalMinutes = Number(raw)
  return isTravelTimeIntervalMinutes(intervalMinutes)
    ? intervalMinutes
    : DEFAULT_INTERVAL_MINUTES
}

function parseScaleMaximum(raw: string | null): TravelTimeScaleMaximum {
  const scaleMaximumMinutes = Number(raw)
  return isTravelTimeScaleMaximum(scaleMaximumMinutes)
    ? scaleMaximumMinutes
    : DEFAULT_SCALE_MAXIMUM_MINUTES
}

function parseMinutes(
  raw: string | null,
  intervalMinutes: TravelTimeIntervalMinutes,
  scaleMaximumMinutes: TravelTimeScaleMaximum,
): number {
  if (raw === null || raw.trim() === '') return DEFAULT_MAXIMUM_MINUTES
  const minutes = Number(raw)
  return isSelectableMinutes(minutes, intervalMinutes, scaleMaximumMinutes)
    ? minutes
    : DEFAULT_MAXIMUM_MINUTES
}

function parseCellIds(raw: string | null): number[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((value) => Number.isInteger(value) && value >= 0)
    .slice(0, MAX_STARTS)
}

function parseView(raw: string | null): UrlView {
  return raw === 'heat' || raw === 'heatmap' ? 'heatmap' : 'reach'
}

export function parseUrlState(search: string): ParsedUrlState | null {
  const params = new URLSearchParams(search)
  const hasState =
    params.has('s') || params.has('starts') || params.has('lat') || params.has('lng')
  if (!hasState) return null

  const cellIds = parseCellIds(params.get('s') ?? params.get('starts'))
  const hasPoint = params.has('lat') && params.has('lng')
  const lat = hasPoint ? Number(params.get('lat')) : Number.NaN
  const lng = hasPoint ? Number(params.get('lng')) : Number.NaN
  const point = hasPoint && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null

  if (cellIds.length === 0 && !point) return null
  const intervalMinutes = parseInterval(params.get('step'))
  const scaleMaximumMinutes = parseScaleMaximum(params.get('range'))
  const minutes = parseMinutes(
    params.get('t'),
    intervalMinutes,
    scaleMaximumMinutes,
  )
  const rawMinimum = params.get('from')
  const rawMinimumMinutes =
    rawMinimum === null || rawMinimum.trim() === ''
      ? Number.NaN
      : Number(rawMinimum)
  const hasValidRange =
    isSelectableMinutes(
      rawMinimumMinutes,
      intervalMinutes,
      scaleMaximumMinutes,
    ) &&
    rawMinimumMinutes < minutes
  return {
    cellIds,
    point,
    minutes,
    intervalMinutes,
    scaleMaximumMinutes,
    selectionMode: hasValidRange ? 'between' : 'within',
    minimumMinutes: hasValidRange
      ? rawMinimumMinutes
      : minimumMinutesForInterval(intervalMinutes),
    showAreaPercentage: params.get('area') === '1',
    view: parseView(params.get('view')),
  }
}

export function serializeUrlState(
  starts: readonly { cellId: number }[],
  selection: TravelTimeSelection,
  intervalMinutes: TravelTimeIntervalMinutes,
  scaleMaximumMinutes: TravelTimeScaleMaximum,
  showAreaPercentage: boolean,
  view: UrlView,
): string {
  if (starts.length === 0) return ''
  const params = new URLSearchParams()
  const bounds =
    selection.mode === 'between'
      ? boundsForBetweenMode(
          selection.minimumMinutes,
          selection.maximumMinutes,
          intervalMinutes,
          scaleMaximumMinutes,
        )
      : {
          minimumMinutes: selection.minimumMinutes,
          maximumMinutes: snapMinutesToInterval(
            selection.maximumMinutes,
            intervalMinutes,
            scaleMaximumMinutes,
          ),
        }
  params.set('s', starts.slice(0, MAX_STARTS).map((start) => start.cellId).join(','))
  params.set('t', String(bounds.maximumMinutes))
  if (selection.mode === 'between') params.set('from', String(bounds.minimumMinutes))
  if (intervalMinutes !== DEFAULT_INTERVAL_MINUTES) {
    params.set('step', String(intervalMinutes))
  }
  if (scaleMaximumMinutes !== DEFAULT_SCALE_MAXIMUM_MINUTES) {
    params.set('range', String(scaleMaximumMinutes))
  }
  if (showAreaPercentage) params.set('area', '1')
  if (view === 'heatmap') params.set('view', 'heat')
  return params.toString()
}
