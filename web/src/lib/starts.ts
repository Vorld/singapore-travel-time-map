import { fetchOrigin, type Meta } from './data'
import { centroid, isValidCell, snapToValidCell } from './grid'

export const MAX_STARTS = 4

export interface Start {
  lat: number
  lng: number
  cellId: number
  travelTimes: Uint8Array
}

export interface Point {
  lat: number
  lng: number
}

export async function loadStartForCell(meta: Meta, cellId: number): Promise<Start> {
  const totalCells = meta.grid.rows * meta.grid.cols
  if (cellId < 0 || cellId >= totalCells || !isValidCell(meta.validCells, cellId)) {
    throw new Error(`invalid start cell ${cellId}`)
  }
  return {
    ...centroid(meta.grid, cellId),
    cellId,
    travelTimes: await fetchOrigin(cellId, totalCells),
  }
}

export async function loadStartForPoint(meta: Meta, point: Point): Promise<Start> {
  const cellId = snapToValidCell(meta.grid, meta.validCells, point.lat, point.lng)
  if (cellId === null) throw new Error('point cannot be snapped to a valid cell')
  return loadStartForCell(meta, cellId)
}
