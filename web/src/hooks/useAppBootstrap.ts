import { useEffect, useState, type Dispatch } from 'react'
import { fetchMeta, type Meta } from '../lib/data'
import type { AppAction } from '../lib/appState'
import { loadStartForCell, loadStartForPoint } from '../lib/starts'
import { parseUrlState } from '../lib/url'

const CANNOT_CALCULATE = "We couldn't map that spot. Try a point on land in Singapore."
const NO_DATA = "We couldn't load the map just now. Check your connection and try again."

export function useAppBootstrap(dispatch: Dispatch<AppAction>) {
  const [meta, setMeta] = useState<Meta | null>(null)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function bootstrap() {
      try {
        const loadedMeta = await fetchMeta()
        if (cancelled) return
        setMeta(loadedMeta)

        const initial = parseUrlState(window.location.search)
        if (!initial) {
          setHydrated(true)
          return
        }

        dispatch({
          type: 'bootstrapStarted',
          minutes: initial.minutes,
          view: initial.view,
          intervalMinutes: initial.intervalMinutes,
          scaleMaximumMinutes: initial.scaleMaximumMinutes,
          selectionMode: initial.selectionMode,
          minimumMinutes: initial.minimumMinutes,
          showAreaPercentage: initial.showAreaPercentage,
        })
        try {
          const starts =
            initial.cellIds.length > 0
              ? await Promise.all(
                  initial.cellIds.map((cellId) => loadStartForCell(loadedMeta, cellId)),
                )
              : initial.point
                ? [await loadStartForPoint(loadedMeta, initial.point)]
                : []
          if (!cancelled) dispatch({ type: 'bootstrapSucceeded', starts })
        } catch {
          if (!cancelled) dispatch({ type: 'selectionFailed', message: CANNOT_CALCULATE })
        } finally {
          if (!cancelled) setHydrated(true)
        }
      } catch {
        if (cancelled) return
        dispatch({ type: 'reportError', message: NO_DATA })
        setHydrated(true)
      }
    }

    bootstrap()
    return () => {
      cancelled = true
    }
  }, [dispatch])

  return { meta, hydrated }
}
