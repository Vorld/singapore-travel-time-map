import { useMemo } from 'react'
import { reachableArea } from '../lib/contour'
import { UNREACHABLE, type Meta } from '../lib/data'
import { countValidCells } from '../lib/grid'
import { heatmapBands } from '../lib/heatmap'
import { maxAcrossStarts } from '../lib/multistart'
import type { Start } from '../lib/starts'
import {
  hasTravelTimeSelectionMatch,
  travelTimeSelectionAreaResult,
  type TravelTimeSelection,
} from '../lib/timeSelection'
import type { UrlView } from '../lib/url'
import { useAnimatedTravelTimeSelection } from './useAnimatedTravelTimeSelection'

export function useTravelGeometry(
  meta: Meta | null,
  starts: readonly Start[],
  selection: TravelTimeSelection,
  view: UrlView,
) {
  const travelTimeFields = useMemo(
    () => starts.map((start) => start.travelTimes),
    [starts],
  )
  const sharedTravelTimes = useMemo(() => {
    if (travelTimeFields.length === 0) return null
    if (travelTimeFields.length === 1) return travelTimeFields[0]
    return maxAcrossStarts(travelTimeFields)
  }, [travelTimeFields])
  const shownSelection = useAnimatedTravelTimeSelection(sharedTravelTimes, selection)

  const selectionAreaResult = useMemo(
    () =>
      meta && travelTimeFields.length > 0
        ? travelTimeSelectionAreaResult(
            meta.grid,
            travelTimeFields,
            shownSelection,
          )
        : null,
    [meta, shownSelection, travelTimeFields],
  )
  const validCellCount = useMemo(
    () =>
      meta
        ? countValidCells(
            meta.validCells,
            meta.grid.rows * meta.grid.cols,
          )
        : 0,
    [meta],
  )
  const boundary = selectionAreaResult?.boundary ?? null
  const areaPercentage =
    selectionAreaResult && validCellCount > 0
      ? (selectionAreaResult.matchingCellCount / validCellCount) * 100
      : null
  const selectionHasMatches = useMemo(
    () => hasTravelTimeSelectionMatch(travelTimeFields, selection),
    [selection, travelTimeFields],
  )

  const heatmapRequested = view === 'heatmap'
  const heatmap = useMemo(
    () =>
      heatmapRequested && meta && sharedTravelTimes
        ? heatmapBands(meta.grid, sharedTravelTimes)
        : null,
    [heatmapRequested, meta, sharedTravelTimes],
  )
  const frontier = useMemo(
    () =>
      heatmapRequested && meta && sharedTravelTimes
        ? reachableArea(meta.grid, sharedTravelTimes, UNREACHABLE - 1)
        : null,
    [heatmapRequested, meta, sharedTravelTimes],
  )

  return {
    boundary,
    areaPercentage,
    selectionHasMatches,
    heatmapRequested,
    heatmap,
    frontier,
  }
}
