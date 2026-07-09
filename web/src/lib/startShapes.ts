// A start's identity is its shape, not a number: the first start is a circle —
// the natural "your pin" for the common single-point case — and the 2nd/3rd/4th
// take on distinct silhouettes. The same paths drive the rail chips and the map
// markers so the bottom bar reads as a legend of the pins on the map.

export const MAX_STARTS = 4

// 24×24 viewBox, centred on (12,12). stroke-linejoin:round softens the corners.
export const START_SHAPE_PATHS: readonly string[] = [
  // Circle
  'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0',
  // Triangle — the eye centres a triangle by its silhouette, not its mass, so
  // this is bounding-box centred with a slight nudge up (a triangle reads a touch
  // bottom-heavy), not centroid centred.
  'M12 3.3 L21.2 19.5 L2.8 19.5 Z',
  // Rounded square
  'M7 3.6 H17 A3.4 3.4 0 0 1 20.4 7 V17 A3.4 3.4 0 0 1 17 20.4 H7 A3.4 3.4 0 0 1 3.6 17 V7 A3.4 3.4 0 0 1 7 3.6 Z',
  // Diamond
  'M12 2.5 L21.5 12 L12 21.5 L2.5 12 Z',
]

export function startShapePath(index: number): string {
  return START_SHAPE_PATHS[index] ?? START_SHAPE_PATHS[0]
}

/**
 * SVG markup for a map marker, built as a string for the raw DOM marker element.
 * Two stacked copies of the shape: a dark keyline for legibility on the light
 * basemap, and the white body whose ring carries the accent/neutral colour.
 */
export function startMarkerSvg(index: number): string {
  const d = startShapePath(index)
  return (
    `<svg class="start-shape" viewBox="0 0 24 24" aria-hidden="true">` +
    `<path class="start-shape-keyline" d="${d}"/>` +
    `<path class="start-shape-body" d="${d}"/>` +
    `</svg>`
  )
}
