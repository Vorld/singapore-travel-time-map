// Travel-time grid + threshold → reachable-area polygon (marching squares).

import { contours } from 'd3-contour'
import type { MultiPolygon } from 'geojson'
import { latStep, lngStep, type GridDef } from './grid'

/**
 * Marching-squares a scalar mask into a GeoJSON MultiPolygon in lng/lat, or null
 * when the contour is empty. Smoothing is on; for a 0/1 mask at threshold 0.5 the
 * boundary sits between set and unset cells, and any unset region enclosed by set
 * cells becomes a hole. That hole behaviour is what lets the heatmap build annular
 * bands from disjoint membership masks (contour.ts is shared by reachableArea and
 * heatmapBands): adjacent bands tile exactly with no gaps or overlaps.
 */
export function maskToMultiPolygon(
  g: GridDef,
  mask: ArrayLike<number>,
  threshold = 0.5,
): MultiPolygon | null {
  const polygon = contours()
    .size([g.cols, g.rows])
    .smooth(true)
    // d3-contour reads values by index, so a typed array works despite the number[] type.
    .contour(mask as unknown as number[], threshold)
  if (polygon.coordinates.length === 0) return null

  const dLat = latStep(g)
  const dLng = lngStep(g)
  return {
    type: 'MultiPolygon',
    coordinates: polygon.coordinates.map((poly) =>
      poly.map((ring) => ring.map(([x, y]) => [g.minLng + x * dLng, g.minLat + y * dLat])),
    ),
  }
}

/**
 * GeoJSON MultiPolygon of cells reachable within `minutes`, or null when nothing is
 * reachable. Contours a 0/1 mask at 0.5, so the boundary sits between reachable and
 * unreachable cells rather than boxing each cell.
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
  return maskToMultiPolygon(g, mask, 0.5)
}
