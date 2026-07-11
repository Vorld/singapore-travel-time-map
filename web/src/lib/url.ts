import { TIME_STOPS } from './timeStops'
import { MAX_STARTS } from './starts'

export type UrlView = 'reach' | 'heatmap'

export interface ParsedUrlState {
  cellIds: number[]
  point: { lat: number; lng: number } | null
  minutes: number
  view: UrlView
}

const DEFAULT_MINUTES = 45
function normalizedMinutes(raw: string | null): number {
  const value = Number(raw)
  return TIME_STOPS.some((stop) => stop.minutes === value) ? value : DEFAULT_MINUTES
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
  return {
    cellIds,
    point,
    minutes: normalizedMinutes(params.get('t')),
    view: parseView(params.get('view')),
  }
}

export function serializeUrlState(
  starts: readonly { cellId: number }[],
  minutes: number,
  view: UrlView,
): string {
  if (starts.length === 0) return ''
  const params = new URLSearchParams()
  params.set('s', starts.slice(0, MAX_STARTS).map((start) => start.cellId).join(','))
  params.set('t', String(normalizedMinutes(String(minutes))))
  if (starts.length === 1 && view === 'heatmap') params.set('view', 'heat')
  return params.toString()
}
