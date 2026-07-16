import { useEffect } from 'react'
import type { Start } from '../lib/starts'
import type { TravelTimeSelection } from '../lib/timeSelection'
import { serializeUrlState, type UrlView } from '../lib/url'

export function useUrlSync(
  hydrated: boolean,
  starts: readonly Start[],
  selection: TravelTimeSelection,
  view: UrlView,
) {
  useEffect(() => {
    if (!hydrated) return
    const query = serializeUrlState(starts, selection, view)
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (next !== current) window.history.replaceState(null, '', next)
  }, [hydrated, selection, starts, view])
}
