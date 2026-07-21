import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_MAXIMUM_MINUTES,
  DEFAULT_MINIMUM_MINUTES,
  type TravelTimeSelection,
} from '../lib/timeSelection'

const RESPONSE_TIME_CONSTANT_MS = 80
const SETTLE_DISTANCE_MINUTES = 0.5

const INITIAL_SELECTION: TravelTimeSelection = {
  mode: 'within',
  minimumMinutes: DEFAULT_MINIMUM_MINUTES,
  maximumMinutes: DEFAULT_MAXIMUM_MINUTES,
}

function selectionsEqual(
  first: TravelTimeSelection,
  second: TravelTimeSelection,
): boolean {
  return (
    first.mode === second.mode &&
    first.minimumMinutes === second.minimumMinutes &&
    first.maximumMinutes === second.maximumMinutes
  )
}

function selectionDistance(
  first: TravelTimeSelection,
  second: TravelTimeSelection,
): number {
  return Math.max(
    Math.abs(first.minimumMinutes - second.minimumMinutes),
    Math.abs(first.maximumMinutes - second.maximumMinutes),
  )
}

/**
 * Travel-time fields contain whole minutes, so fractional thresholds can rebuild
 * an identical contour. Present each crossed minute once while retaining the
 * continuous values internally for stable retargeting.
 */
function displayedSelection(selection: TravelTimeSelection): TravelTimeSelection {
  return {
    mode: selection.mode,
    minimumMinutes: Math.round(selection.minimumMinutes),
    maximumMinutes: Math.round(selection.maximumMinutes),
  }
}

/**
 * Follows the latest selection without restarting the animation timeline. The
 * travel-time field is used as the geometry identity: a new field gets the
 * existing empty-to-result entrance, while slider retargets share one RAF loop.
 */
export function useAnimatedTravelTimeSelection(
  travelTimes: Uint8Array | null,
  selection: TravelTimeSelection,
): TravelTimeSelection {
  const [shownSelection, setShownSelection] = useState(INITIAL_SELECTION)
  const shownSelectionRef = useRef(INITIAL_SELECTION)
  const currentSelectionRef = useRef(INITIAL_SELECTION)
  const targetSelectionRef = useRef(INITIAL_SELECTION)
  const previousTravelTimesRef = useRef<Uint8Array | null>(null)
  const frameRef = useRef<number | null>(null)
  const previousFrameTimeRef = useRef<number | null>(null)

  const commit = useCallback((next: TravelTimeSelection) => {
    if (selectionsEqual(shownSelectionRef.current, next)) return
    shownSelectionRef.current = next
    setShownSelection(next)
  }, [])

  const stopAnimation = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    previousFrameTimeRef.current = null
  }, [])

  const animateFrame = useCallback(
    function animateFrame(now: number) {
      frameRef.current = null
      const previousFrameTime = previousFrameTimeRef.current ?? now
      const elapsed = Math.max(0, now - previousFrameTime)
      previousFrameTimeRef.current = now

      const current = currentSelectionRef.current
      const target = targetSelectionRef.current
      const progress = 1 - Math.exp(-elapsed / RESPONSE_TIME_CONSTANT_MS)
      const next: TravelTimeSelection = {
        mode: target.mode,
        minimumMinutes:
          current.minimumMinutes +
          (target.minimumMinutes - current.minimumMinutes) * progress,
        maximumMinutes:
          current.maximumMinutes +
          (target.maximumMinutes - current.maximumMinutes) * progress,
      }

      if (selectionDistance(next, target) <= SETTLE_DISTANCE_MINUTES) {
        currentSelectionRef.current = target
        previousFrameTimeRef.current = null
        commit(target)
        return
      }

      currentSelectionRef.current = next
      commit(displayedSelection(next))
      frameRef.current = requestAnimationFrame(animateFrame)
    },
    [commit],
  )

  const ensureAnimation = useCallback(() => {
    if (frameRef.current !== null) return
    previousFrameTimeRef.current = performance.now()
    frameRef.current = requestAnimationFrame(animateFrame)
  }, [animateFrame])

  useEffect(() => {
    if (!travelTimes) {
      previousTravelTimesRef.current = null
      stopAnimation()
      currentSelectionRef.current = selection
      targetSelectionRef.current = selection
      commit(selection)
      return
    }

    const isNewOrigin = previousTravelTimesRef.current !== travelTimes
    previousTravelTimesRef.current = travelTimes
    const modeChanged = currentSelectionRef.current.mode !== selection.mode

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stopAnimation()
      currentSelectionRef.current = selection
      targetSelectionRef.current = selection
      commit(selection)
      return
    }

    // Changing the question should not imply a continuous threshold move.
    if (modeChanged && !isNewOrigin) {
      stopAnimation()
      currentSelectionRef.current = selection
      targetSelectionRef.current = selection
      commit(selection)
      return
    }

    targetSelectionRef.current = selection
    if (isNewOrigin) {
      stopAnimation()
      const from: TravelTimeSelection = {
        ...selection,
        maximumMinutes: selection.mode === 'between' ? selection.minimumMinutes : 0,
      }
      currentSelectionRef.current = from
      commit(from)
    }

    if (
      selectionDistance(currentSelectionRef.current, selection) <=
      SETTLE_DISTANCE_MINUTES
    ) {
      stopAnimation()
      currentSelectionRef.current = selection
      commit(selection)
      return
    }

    ensureAnimation()
  }, [commit, ensureAnimation, selection, stopAnimation, travelTimes])

  useEffect(() => stopAnimation, [stopAnimation])

  return shownSelection
}
