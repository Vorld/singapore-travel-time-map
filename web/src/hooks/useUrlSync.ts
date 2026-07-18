import { useEffect } from 'react'
import type { Start } from '../lib/starts'
import type {
  TravelTimeIntervalMinutes,
  TravelTimeScaleMaximum,
  TravelTimeSelection,
} from '../lib/timeSelection'
import { serializeUrlState, type UrlView } from '../lib/url'

export function useUrlSync(
  hydrated: boolean,
  starts: readonly Start[],
  selection: TravelTimeSelection,
  intervalMinutes: TravelTimeIntervalMinutes,
  scaleMaximumMinutes: TravelTimeScaleMaximum,
  showAreaPercentage: boolean,
  view: UrlView,
) {
  useEffect(() => {
    if (!hydrated) return
    const query = serializeUrlState(
      starts,
      selection,
      intervalMinutes,
      scaleMaximumMinutes,
      showAreaPercentage,
      view,
    )
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (next !== current) window.history.replaceState(null, '', next)
  }, [
    hydrated,
    intervalMinutes,
    scaleMaximumMinutes,
    selection,
    showAreaPercentage,
    starts,
    view,
  ])
}
