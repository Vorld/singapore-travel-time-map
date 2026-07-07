// OneMap search client: addresses and 6-digit postal codes -> coordinates.
// Free government API, no key needed for search (IMPLEMENTATION.md §5).

export interface Place {
  name: string
  address: string
  lat: number
  lng: number
}

const SEARCH_URL = 'https://www.onemap.gov.sg/api/common/elastic/search'
const MAX_RESULTS = 6

export function parseResults(json: unknown): Place[] {
  const results = (json as { results?: unknown })?.results
  if (!Array.isArray(results)) return []
  const places: Place[] = []
  for (const row of results) {
    const r = row as Record<string, string>
    const lat = Number(r.LATITUDE)
    const lng = Number(r.LONGITUDE)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    places.push({ name: r.SEARCHVAL ?? r.ADDRESS ?? '', address: r.ADDRESS ?? '', lat, lng })
    if (places.length === MAX_RESULTS) break
  }
  return places
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const q = query.trim()
  if (q.length < 3) return []
  const params = new URLSearchParams({
    searchVal: q,
    returnGeom: 'Y',
    getAddrDetails: 'Y',
    pageNum: '1',
  })
  const res = await fetch(`${SEARCH_URL}?${params}`, { signal })
  if (!res.ok) throw new Error(`OneMap search failed: ${res.status}`)
  return parseResults(await res.json())
}
