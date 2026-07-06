// Travel-time grid + threshold → reachable-area polygon (marching squares).

import { contours } from 'd3-contour'
import type { MultiPolygon } from 'geojson'
import { latStep, lngStep, type GridDef } from './grid'

/**
 * GeoJSON MultiPolygon of cells reachable within `minutes`, or null when
 * nothing is reachable. Contours a 0/1 mask at 0.5 with smoothing, so the
 * boundary sits between reachable and unreachable cells rather than boxing
 * each cell.
 */
export function reachableArea(
  g: GridDef,
  travelTimes: Uint8Array,
  minutes: number,
): MultiPolygon | null {
  const mask = new Float64Array(travelTimes.length)
  let any = false
  for (let i = 0; i < travelTimes.length; i++) {
    if (travelTimes[i] <= minutes) {
      mask[i] = 1
      any = true
    }
  }
  if (!any) return null

  const polygon = contours().size([g.cols, g.rows]).smooth(true).contour(Array.from(mask), 0.5)

  const dLat = latStep(g)
  const dLng = lngStep(g)
  return {
    type: 'MultiPolygon',
    coordinates: polygon.coordinates.map((poly) =>
      poly.map((ring) => ring.map(([x, y]) => [g.minLng + x * dLng, g.minLat + y * dLat])),
    ),
  }
}
