import { useEffect, useMemo, useRef, useState } from 'react'
import { reachableArea } from '../lib/contour'
import { UNREACHABLE, type Meta } from '../lib/data'
import { heatmapBands } from '../lib/heatmap'
import { maxAcrossStarts } from '../lib/multistart'
import type { Start } from '../lib/starts'
import {
  DEFAULT_MAXIMUM_MINUTES,
  DEFAULT_MINIMUM_MINUTES,
  travelTimeSelectionArea,
  type TravelTimeSelection,
} from '../lib/timeSelection'
import type { UrlView } from '../lib/url'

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
  const shownSelection = useAnimatedSelection(sharedTravelTimes, selection)

  const boundary = useMemo(
    () =>
      meta && travelTimeFields.length > 0
        ? travelTimeSelectionArea(meta.grid, travelTimeFields, shownSelection)
        : null,
    [meta, shownSelection, travelTimeFields],
  )
  const boundaryAtSelection = useMemo(
    () =>
      meta && travelTimeFields.length > 0
        ? travelTimeSelectionArea(meta.grid, travelTimeFields, selection)
        : null,
    [meta, selection, travelTimeFields],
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

  return { boundary, boundaryAtSelection, heatmapRequested, heatmap, frontier }
}

const INITIAL_SELECTION: TravelTimeSelection = {
  mode: 'within',
  minimumMinutes: DEFAULT_MINIMUM_MINUTES,
  maximumMinutes: DEFAULT_MAXIMUM_MINUTES,
}

function useAnimatedSelection(
  travelTimes: Uint8Array | null,
  selection: TravelTimeSelection,
): TravelTimeSelection {
  const [shownSelection, setShownSelection] = useState(INITIAL_SELECTION)
  const shownSelectionRef = useRef(INITIAL_SELECTION)
  const previousTravelTimesRef = useRef<Uint8Array | null>(null)

  useEffect(() => {
    function commit(next: TravelTimeSelection) {
      const current = shownSelectionRef.current
      if (
        current.mode === next.mode &&
        current.minimumMinutes === next.minimumMinutes &&
        current.maximumMinutes === next.maximumMinutes
      ) {
        return
      }
      shownSelectionRef.current = next
      setShownSelection(next)
    }

    if (!travelTimes) {
      previousTravelTimesRef.current = null
      return
    }

    const isNewOrigin = previousTravelTimesRef.current !== travelTimes
    previousTravelTimesRef.current = travelTimes
    const modeChanged = shownSelectionRef.current.mode !== selection.mode

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commit(selection)
      return
    }

    // Changing the question should not visually imply a continuous threshold move.
    if (modeChanged && !isNewOrigin) {
      commit(selection)
      return
    }

    const from: TravelTimeSelection = isNewOrigin
      ? {
          ...selection,
          maximumMinutes: selection.mode === 'between' ? selection.minimumMinutes : 0,
        }
      : shownSelectionRef.current
    if (
      from.minimumMinutes === selection.minimumMinutes &&
      from.maximumMinutes === selection.maximumMinutes
    ) {
      commit(selection)
      return
    }

    const duration = 350
    const startedAt = performance.now()
    commit(from)
    let frame = requestAnimationFrame(function step(now: number) {
      const progress = Math.min((now - startedAt) / duration, 1)
      const eased = 1 - (1 - progress) ** 3
      const next = {
        mode: selection.mode,
        minimumMinutes:
          from.minimumMinutes +
          (selection.minimumMinutes - from.minimumMinutes) * eased,
        maximumMinutes:
          from.maximumMinutes +
          (selection.maximumMinutes - from.maximumMinutes) * eased,
      }
      commit(next)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [selection, travelTimes])

  return shownSelection
}
