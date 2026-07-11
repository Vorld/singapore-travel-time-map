import { useEffect, useMemo, useRef, useState } from 'react'
import { reachableArea } from '../lib/contour'
import { UNREACHABLE, type Meta } from '../lib/data'
import { heatmapBands } from '../lib/heatmap'
import { maxAcrossStarts } from '../lib/multistart'
import type { Start } from '../lib/starts'
import type { UrlView } from '../lib/url'

export function useTravelGeometry(
  meta: Meta | null,
  starts: readonly Start[],
  minutes: number,
  view: UrlView,
) {
  const activeTravelTimes = useMemo(() => {
    if (starts.length === 0) return null
    if (starts.length === 1) return starts[0].travelTimes
    return maxAcrossStarts(starts.map((start) => start.travelTimes))
  }, [starts])
  const shownMinutes = useAnimatedMinutes(activeTravelTimes, minutes)

  const boundary = useMemo(
    () =>
      meta && activeTravelTimes
        ? reachableArea(meta.grid, activeTravelTimes, shownMinutes)
        : null,
    [activeTravelTimes, meta, shownMinutes],
  )
  const boundaryAtSelectedMinutes = useMemo(
    () =>
      meta && activeTravelTimes ? reachableArea(meta.grid, activeTravelTimes, minutes) : null,
    [activeTravelTimes, meta, minutes],
  )

  const heatmapRequested = view === 'heatmap' && starts.length < 2
  const heatmapStart = starts.length === 1 ? starts[0] : null
  const heatmapActive = heatmapRequested && !!meta && !!heatmapStart
  const heatmap = useMemo(
    () =>
      heatmapActive && meta && heatmapStart
        ? heatmapBands(meta.grid, heatmapStart.travelTimes)
        : null,
    [heatmapActive, heatmapStart, meta],
  )
  const frontier = useMemo(
    () =>
      heatmapActive && meta && heatmapStart
        ? reachableArea(meta.grid, heatmapStart.travelTimes, UNREACHABLE - 1)
        : null,
    [heatmapActive, heatmapStart, meta],
  )

  return { boundary, boundaryAtSelectedMinutes, heatmapRequested, heatmap, frontier }
}

function useAnimatedMinutes(travelTimes: Uint8Array | null, minutes: number): number {
  const [shownMinutes, setShownMinutes] = useState(45)
  const shownMinutesRef = useRef(45)
  const previousTravelTimesRef = useRef<Uint8Array | null>(null)

  useEffect(() => {
    if (!travelTimes) {
      previousTravelTimesRef.current = null
      return
    }

    const isNewOrigin = previousTravelTimesRef.current !== travelTimes
    previousTravelTimesRef.current = travelTimes
    const from = isNewOrigin ? 0 : shownMinutesRef.current

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shownMinutesRef.current = minutes
      setShownMinutes(minutes)
      return
    }
    if (from === minutes) return

    const duration = 350
    const startedAt = performance.now()
    shownMinutesRef.current = from
    setShownMinutes(from)
    let frame = requestAnimationFrame(function step(now: number) {
      const progress = Math.min((now - startedAt) / duration, 1)
      const eased = 1 - (1 - progress) ** 3
      shownMinutesRef.current = from + (minutes - from) * eased
      setShownMinutes(shownMinutesRef.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [minutes, travelTimes])

  return shownMinutes
}
