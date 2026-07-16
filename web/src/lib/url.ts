import { MAX_STARTS } from './starts'
import {
  boundsForBetweenMode,
  DEFAULT_MINIMUM_MINUTES,
  isTravelTimeStop,
  normalizedMaximumMinutes,
  type TravelTimeSelection,
  type TravelTimeSelectionMode,
} from './timeSelection'

export type UrlView = 'reach' | 'heatmap'

export interface ParsedUrlState {
  cellIds: number[]
  point: { lat: number; lng: number } | null
  minutes: number
  selectionMode: TravelTimeSelectionMode
  minimumMinutes: number
  view: UrlView
}

function normalizedMinutes(raw: string | null): number {
  return normalizedMaximumMinutes(Number(raw))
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
  const minutes = normalizedMinutes(params.get('t'))
  const rawMinimumMinutes = params.has('from') ? Number(params.get('from')) : Number.NaN
  const hasValidRange =
    isTravelTimeStop(rawMinimumMinutes) && rawMinimumMinutes < minutes
  return {
    cellIds,
    point,
    minutes,
    selectionMode: hasValidRange ? 'between' : 'within',
    minimumMinutes: hasValidRange ? rawMinimumMinutes : DEFAULT_MINIMUM_MINUTES,
    view: parseView(params.get('view')),
  }
}

export function serializeUrlState(
  starts: readonly { cellId: number }[],
  selection: TravelTimeSelection,
  view: UrlView,
): string {
  if (starts.length === 0) return ''
  const params = new URLSearchParams()
  const bounds =
    selection.mode === 'between'
      ? boundsForBetweenMode(selection.minimumMinutes, selection.maximumMinutes)
      : {
          minimumMinutes: selection.minimumMinutes,
          maximumMinutes: normalizedMaximumMinutes(selection.maximumMinutes),
        }
  params.set('s', starts.slice(0, MAX_STARTS).map((start) => start.cellId).join(','))
  params.set('t', String(bounds.maximumMinutes))
  if (selection.mode === 'between') params.set('from', String(bounds.minimumMinutes))
  if (view === 'heatmap') params.set('view', 'heat')
  return params.toString()
}
