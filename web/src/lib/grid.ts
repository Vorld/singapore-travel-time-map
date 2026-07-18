// Cell math mirroring traveltime-precomputation/grid.py. All constants come from meta.json
// (IMPLEMENTATION.md §3): row-major, row 0 = south, col 0 = west.

export interface GridDef {
  minLat: number
  minLng: number
  maxLat: number
  maxLng: number
  rows: number
  cols: number
  cellSizeMeters: number
}

export function latStep(g: GridDef): number {
  return (g.maxLat - g.minLat) / g.rows
}

export function lngStep(g: GridDef): number {
  return (g.maxLng - g.minLng) / g.cols
}

export function cellIdAt(g: GridDef, lat: number, lng: number): number | null {
  if (lat < g.minLat || lat >= g.maxLat || lng < g.minLng || lng >= g.maxLng) return null
  const row = Math.floor((lat - g.minLat) / latStep(g))
  const col = Math.floor((lng - g.minLng) / lngStep(g))
  return row * g.cols + col
}

export function centroid(g: GridDef, cellId: number): { lat: number; lng: number } {
  const row = Math.floor(cellId / g.cols)
  const col = cellId % g.cols
  return {
    lat: g.minLat + (row + 0.5) * latStep(g),
    lng: g.minLng + (col + 0.5) * lngStep(g),
  }
}

// meta.json "cells" bitmap: packed MSB-first (numpy packbits).
export function isValidCell(bitmap: Uint8Array, cellId: number): boolean {
  return (bitmap[cellId >> 3] & (0x80 >> (cellId & 7))) !== 0
}

export function countValidCells(
  bitmap: Uint8Array,
  totalCells: number,
): number {
  let count = 0
  for (let cellId = 0; cellId < totalCells; cellId++) {
    if (isValidCell(bitmap, cellId)) count++
  }
  return count
}

/**
 * Searches outward ring by ring and returns the nearest valid cell in the first
 * ring that contains one. Returns null when no candidate exists within maxRings.
 */
export function snapToValidCell(
  g: GridDef,
  bitmap: Uint8Array,
  lat: number,
  lng: number,
  maxRings = 4,
): number | null {
  const start = cellIdAt(g, lat, lng)
  if (start === null) return null
  const startRow = Math.floor(start / g.cols)
  const startCol = start % g.cols
  for (let ring = 0; ring <= maxRings; ring++) {
    let best: number | null = null
    let bestDist = Infinity
    for (let dr = -ring; dr <= ring; dr++) {
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue
        const row = startRow + dr
        const col = startCol + dc
        if (row < 0 || row >= g.rows || col < 0 || col >= g.cols) continue
        const id = row * g.cols + col
        if (!isValidCell(bitmap, id)) continue
        const c = centroid(g, id)
        const dist = (c.lat - lat) ** 2 + (c.lng - lng) ** 2
        if (dist < bestDist) {
          bestDist = dist
          best = id
        }
      }
    }
    if (best !== null) return best
  }
  return null
}
