// Fetch + decode the published dataset (IMPLEMENTATION.md §3).

import type { GridDef } from './grid'

export const UNREACHABLE = 255

export interface Meta {
  version: number
  generatedAt: string
  grid: GridDef
  /** Unpacked from the base64 bitmap: 1 bit per cell, 1 = land cell with data. */
  validCells: Uint8Array
  params: Record<string, unknown>
}

const DATA_BASE = (import.meta.env.VITE_DATA_BASE_URL as string | undefined) ?? '/data'

export async function fetchMeta(): Promise<Meta> {
  const res = await fetch(`${DATA_BASE}/meta.json`)
  if (!res.ok) throw new Error(`meta.json: HTTP ${res.status}`)
  const raw = await res.json()
  const bytes = Uint8Array.from(atob(raw.cells), (c) => c.charCodeAt(0))
  return { ...raw, validCells: bytes }
}

/** One origin's travel times: byte i = minutes to cell i, 255 = unreachable. */
export async function fetchOrigin(cellId: number, expectedCells: number): Promise<Uint8Array> {
  const res = await fetch(`${DATA_BASE}/cells/${cellId}.bin`)
  if (!res.ok) throw new Error(`cells/${cellId}.bin: HTTP ${res.status}`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  // Guards against SPA-fallback/error pages served with a 200 (e.g. a
  // missing file on a misconfigured host) being decoded as travel times.
  if (bytes.length !== expectedCells) {
    throw new Error(`cells/${cellId}.bin: expected ${expectedCells} bytes, got ${bytes.length}`)
  }
  return bytes
}
