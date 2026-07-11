import { useEffect } from 'react'
import type { Start } from '../lib/starts'
import { serializeUrlState, type UrlView } from '../lib/url'

export function useUrlSync(
  hydrated: boolean,
  starts: readonly Start[],
  minutes: number,
  view: UrlView,
) {
  useEffect(() => {
    if (!hydrated) return
    const query = serializeUrlState(starts, minutes, view)
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (next !== current) window.history.replaceState(null, '', next)
  }, [hydrated, minutes, starts, view])
}
