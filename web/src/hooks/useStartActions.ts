import { useCallback, useRef, type Dispatch } from 'react'
import type { AppAction, AppState } from '../lib/appState'
import type { Meta } from '../lib/data'
import { snapToValidCell } from '../lib/grid'
import { loadStartForCell, MAX_STARTS } from '../lib/starts'

const CANNOT_CALCULATE = "We couldn't map that spot. Try a point on land in Singapore."
const NO_LOCATION = "We couldn't find your location. Search an address or tap the map instead."

export function useStartActions(
  meta: Meta | null,
  state: AppState,
  dispatch: Dispatch<AppAction>,
) {
  const latestRequestIdRef = useRef(0)
  const selectStart = useCallback(
    async (lat: number, lng: number) => {
      if (!meta) return
      const cellId = snapToValidCell(meta.grid, meta.validCells, lat, lng)
      if (cellId === null) {
        dispatch({ type: 'selectionFailed', message: CANNOT_CALCULATE })
        return
      }

      const targetIndex =
        state.placingIndex ??
        (state.starts.length === 0 ? 0 : Math.min(state.focusedIndex, state.starts.length - 1))
      if (targetIndex >= MAX_STARTS) return

      const requestId = ++latestRequestIdRef.current
      dispatch({ type: 'startLoadStarted', index: targetIndex })
      try {
        const start = await loadStartForCell(meta, cellId)
        if (latestRequestIdRef.current !== requestId) return
        dispatch({ type: 'startLoadSucceeded', index: targetIndex, start })
      } catch {
        if (latestRequestIdRef.current !== requestId) return
        dispatch({ type: 'selectionFailed', message: CANNOT_CALCULATE })
      }
    },
    [
      dispatch,
      meta,
      state.focusedIndex,
      state.placingIndex,
      state.starts.length,
    ],
  )

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      dispatch({ type: 'reportError', message: NO_LOCATION })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => selectStart(position.coords.latitude, position.coords.longitude),
      () => dispatch({ type: 'reportError', message: NO_LOCATION }),
      { timeout: 10_000 },
    )
  }, [dispatch, selectStart])

  const addStart = useCallback(() => {
    if (state.starts.length >= MAX_STARTS) return
    latestRequestIdRef.current++
    dispatch({ type: 'addStart' })
  }, [dispatch, state.starts.length])

  const focusStart = useCallback(
    (index: number) => {
      if (index < 0 || index >= state.starts.length) return
      latestRequestIdRef.current++
      dispatch({ type: 'focusStart', index })
    },
    [dispatch, state.starts.length],
  )

  const removeStart = useCallback(
    (index: number) => {
      if (index < 0 || index >= state.starts.length) return
      latestRequestIdRef.current++
      dispatch({ type: 'removeStart', index })
    },
    [dispatch, state.starts.length],
  )

  return { selectStart, locate, addStart, focusStart, removeStart }
}
