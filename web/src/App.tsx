import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { EmptyState } from './components/EmptyState'
import { ErrorState } from './components/ErrorState'
import { SearchBox } from './components/SearchBox'
import { StartsRail } from './components/StartsRail'
import { TimeSlider } from './components/TimeSlider'
import { stopIndex, TIME_STOPS } from './lib/timeStops'
import { reachableArea } from './lib/contour'
import { heatmapBands } from './lib/heatmap'
import { fetchMeta, fetchOrigin, type Meta } from './lib/data'
import { centroid, isValidCell, snapToValidCell } from './lib/grid'
import { maxAcrossStarts } from './lib/multistart'
import { searchPlaces } from './lib/onemap'
import { parseUrlState, serializeUrlState } from './lib/url'

/* MapLibre dominates the bundle, so the map loads as its own chunk: the chrome
   (search, slider, empty state) paints while the engine streams in. */
const MapView = lazy(() =>
  import('./components/MapView').then((m) => ({ default: m.MapView })),
)

interface Start {
  lat: number
  lng: number
  cellId: number
  travelTimes: Uint8Array
}

type Status = 'idle' | 'loading' | 'ready' | 'error'

const MAX_STARTS = 4
const CANNOT_CALCULATE = "We couldn't map that spot. Try a point on land in Singapore."
const NO_DATA = "We couldn't load the map just now. Check your connection and try again."
const NO_LOCATION = "We couldn't find your location. Search an address or tap the map instead."

function App() {
  const [meta, setMeta] = useState<Meta | null>(null)
  const [starts, setStarts] = useState<Start[]>([])
  const [focusIndex, setFocusIndex] = useState(0)
  const [placingIndex, setPlacingIndex] = useState<number | null>(null)
  const [loadingStartIndex, setLoadingStartIndex] = useState<number | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const [minutes, setMinutes] = useState(45)
  // The boundary is drawn at shownMinutes, which tweens toward minutes so the
  // reachable area grows/shrinks through the in-between thresholds instead of
  // jumping between shapes.
  const [shownMinutes, setShownMinutes] = useState(45)
  const shownRef = useRef(45)
  const shownFrameRef = useRef<number | null>(null)
  const shownTravelTimesRef = useRef<Uint8Array | null>(null)
  const requestRef = useRef(0)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [view, setView] = useState<'reach' | 'heatmap'>('reach')

  useEffect(() => {
    let cancelled = false

    async function loadStartForCell(loadedMeta: Meta, cellId: number): Promise<Start> {
      const totalCells = loadedMeta.grid.rows * loadedMeta.grid.cols
      if (cellId < 0 || cellId >= totalCells || !isValidCell(loadedMeta.validCells, cellId)) {
        throw new Error(`invalid start cell ${cellId}`)
      }
      return {
        ...centroid(loadedMeta.grid, cellId),
        cellId,
        travelTimes: await fetchOrigin(cellId, totalCells),
      }
    }

    async function loadStartForPoint(
      loadedMeta: Meta,
      point: { lat: number; lng: number },
    ): Promise<Start> {
      const cellId = snapToValidCell(loadedMeta.grid, loadedMeta.validCells, point.lat, point.lng)
      if (cellId === null) throw new Error('point cannot be snapped to a valid cell')
      return loadStartForCell(loadedMeta, cellId)
    }

    async function loadInitialState() {
      try {
        const loadedMeta = await fetchMeta()
        if (cancelled) return
        setMeta(loadedMeta)

        const initial = parseUrlState(window.location.search)
        if (!initial) {
          setHydrated(true)
          return
        }

        setMinutes(initial.minutes)
        setShownMinutes(0)
        shownRef.current = 0
        setView(initial.view)
        setStatus('loading')

        try {
          const hydratedStarts =
            initial.cellIds.length > 0
              ? await Promise.all(
                  initial.cellIds.map((cellId) => loadStartForCell(loadedMeta, cellId)),
                )
              : initial.point
                ? [await loadStartForPoint(loadedMeta, initial.point)]
                : []
          if (cancelled) return
          setStarts(hydratedStarts)
          setFocusIndex(0)
          setStatus(hydratedStarts.length === 0 ? 'idle' : 'ready')
          setView(hydratedStarts.length >= 2 ? 'reach' : initial.view)
        } catch {
          if (cancelled) return
          setStatus('error')
          setError(CANNOT_CALCULATE)
        } finally {
          if (!cancelled) setHydrated(true)
        }
      } catch {
        if (cancelled) return
        setStatus('error')
        setError(NO_DATA)
        setHydrated(true)
      }
    }

    loadInitialState()
    return () => {
      cancelled = true
    }
  }, [])

  // Every way of choosing a point — search result, map tap, geolocation —
  // funnels into this one path. With starts present, it edits the focused start;
  // after pressing +, it places the pending start.
  async function selectStart(lat: number, lng: number) {
    if (!meta) return
    const cellId = snapToValidCell(meta.grid, meta.validCells, lat, lng)
    if (cellId === null) {
      setPlacingIndex(null)
      setLoadingStartIndex(null)
      setStatus('error')
      setError(CANNOT_CALCULATE)
      return
    }
    const snapped = centroid(meta.grid, cellId)
    const targetIndex =
      placingIndex ?? (starts.length === 0 ? 0 : Math.min(focusIndex, starts.length - 1))
    if (targetIndex >= MAX_STARTS) return
    const requestId = ++requestRef.current
    setLoadingStartIndex(targetIndex)
    setStatus('loading')
    setError('')
    try {
      const travelTimes = await fetchOrigin(cellId, meta.grid.rows * meta.grid.cols)
      if (requestRef.current !== requestId) return
      const nextStart = { ...snapped, cellId, travelTimes }
      setStarts((current) => {
        const next = current.slice()
        if (targetIndex >= next.length) next.push(nextStart)
        else next[targetIndex] = nextStart
        return next
      })
      setFocusIndex(targetIndex)
      setPlacingIndex(null)
      setLoadingStartIndex(null)
      if (targetIndex > 0) setView('reach')
      setStatus('ready')
    } catch {
      if (requestRef.current !== requestId) return
      setPlacingIndex(null)
      setLoadingStartIndex(null)
      setStatus('error')
      setError(CANNOT_CALCULATE)
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setStatus('error')
      setError(NO_LOCATION)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => selectStart(pos.coords.latitude, pos.coords.longitude),
      () => {
        setStatus('error')
        setError(NO_LOCATION)
      },
      { timeout: 10_000 },
    )
  }

  function addStart() {
    if (starts.length >= MAX_STARTS) return
    requestRef.current++
    setView('reach')
    setPlacingIndex(starts.length)
    setFocusIndex(starts.length)
    setLoadingStartIndex(null)
    setError('')
    setStatus(starts.length === 0 ? 'idle' : 'ready')
  }

  function focusStart(index: number) {
    if (index < 0 || index >= starts.length) return
    requestRef.current++
    setFocusIndex(index)
    setPlacingIndex(null)
    setLoadingStartIndex(null)
    setError('')
    setStatus('ready')
  }

  function removeStart(index: number) {
    if (index < 0 || index >= starts.length) return
    requestRef.current++
    const next = starts.filter((_, i) => i !== index)
    setStarts(next)
    setPlacingIndex(null)
    setLoadingStartIndex(null)
    setError('')
    if (next.length === 0) {
      setFocusIndex(0)
      setStatus('idle')
      setView('reach')
    } else {
      setFocusIndex(Math.min(index, next.length - 1))
      setStatus('ready')
      setView('reach')
    }
  }

  const activeTravelTimes = useMemo(() => {
    if (starts.length === 0) return null
    if (starts.length === 1) return starts[0].travelTimes
    return maxAcrossStarts(starts.map((start) => start.travelTimes))
  }, [starts])

  useEffect(() => {
    if (!activeTravelTimes) {
      shownTravelTimesRef.current = null
      return
    }

    const isNewOrigin = shownTravelTimesRef.current !== activeTravelTimes
    shownTravelTimesRef.current = activeTravelTimes
    const from = isNewOrigin ? 0 : shownRef.current

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shownRef.current = minutes
      setShownMinutes(minutes)
      return
    }
    if (from === minutes) return
    const duration = 350
    const start = performance.now()
    shownRef.current = from
    setShownMinutes(from)
    let frame = requestAnimationFrame(function step(now: number) {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - (1 - t) ** 3
      shownRef.current = from + (minutes - from) * eased
      setShownMinutes(shownRef.current)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    shownFrameRef.current = frame
    return () => {
      cancelAnimationFrame(frame)
      if (shownFrameRef.current === frame) shownFrameRef.current = null
    }
  }, [minutes, activeTravelTimes])

  const boundary = useMemo(
    () => (meta && activeTravelTimes ? reachableArea(meta.grid, activeTravelTimes, shownMinutes) : null),
    [meta, activeTravelTimes, shownMinutes],
  )

  const boundaryAtSelectedMinutes = useMemo(
    () => (meta && activeTravelTimes ? reachableArea(meta.grid, activeTravelTimes, minutes) : null),
    [meta, activeTravelTimes, minutes],
  )

  // Heatmap view can be requested before data exists; the map layers activate once
  // the selected origin's reachable field exists. Keep this independent of `status`:
  // an invalid follow-up tap shows an error notice but should not discard the current
  // valid pin's heatmap.
  const heatmapRequested = view === 'heatmap' && starts.length < 2
  const heatmapStart = starts.length === 1 ? starts[0] : null
  const heatmapReady = !!meta && !!heatmapStart
  const heatmapActive = heatmapRequested && heatmapReady
  const heatmap = useMemo(
    () =>
      heatmapActive && meta && heatmapStart ? heatmapBands(meta.grid, heatmapStart.travelTimes) : null,
    [heatmapActive, meta, heatmapStart],
  )
  const frontier = useMemo(
    // 254 = the whole reachable field (255 marks unreachable cells).
    () =>
      heatmapActive && meta && heatmapStart
        ? reachableArea(meta.grid, heatmapStart.travelTimes, 254)
        : null,
    [heatmapActive, meta, heatmapStart],
  )

  // The selected time stop's MRT line colour drives the whole surface:
  // slider, value pill, reachable area, home marker.
  const line = TIME_STOPS[stopIndex(minutes)]
  useEffect(() => {
    if (!hydrated) return
    const query = serializeUrlState(starts, minutes, view)
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(null, '', next)
    }
  }, [hydrated, starts, minutes, view])

  const placingNotice =
    placingIndex !== null && status !== 'loading' && status !== 'error'
      ? 'Tap the map to pin another start.'
      : ''
  const noSharedArea =
    starts.length >= 2 &&
    placingIndex === null &&
    status === 'ready' &&
    boundaryAtSelectedMinutes === null

  return (
    <div
      className="app"
      style={{ '--accent': line.color, '--accent-ink': line.ink } as CSSProperties}
    >
      <Suspense
        fallback={
          <div className="map-loading" role="status">
            Loading the map…
            <span className="loading-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
        }
      >
        <MapView
          starts={starts}
          focusedStartIndex={focusIndex < starts.length ? focusIndex : null}
          boundary={boundary}
          areaColor={line.color}
          heatmap={heatmap}
          frontier={frontier}
          onMapClick={selectStart}
        />
      </Suspense>
      <div className="topbar">
        <SearchBox search={searchPlaces} onSelect={selectStart} onLocate={locate} />
        {status === 'idle' && starts.length === 0 && <EmptyState />}
        {status === 'loading' && (
          <div className="notice plate" role="status">
            {/* No numbers: the UI identifies starts by shape, so a later start is
                just "the new start", not "start 3". */}
            {loadingStartIndex !== null && loadingStartIndex > 0
              ? 'Mapping the new start…'
              : 'Mapping where you can get to…'}
            <span className="loading-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
        )}
        {status === 'error' && <ErrorState message={error} />}
        {placingNotice && (
          <div className="notice plate" role="status">
            {placingIndex === 1 ? (
              <>
                <strong>Find common ground</strong>
                <p>
                  Pin where a friend is starting from. The map shades only what you can both reach
                  within the selected time — handy for finding somewhere to meet. You can add up to 4 pins.
                </p>
              </>
            ) : (
              placingNotice
            )}
          </div>
        )}
        {noSharedArea && (
          <div className="notice plate" role="status">
            {`Nowhere is within ${minutes} min of every start. Try a longer travel time.`}
          </div>
        )}
      </div>
      <StartsRail
        count={starts.length}
        focusedIndex={focusIndex < starts.length ? focusIndex : null}
        placingIndex={placingIndex}
        onFocus={focusStart}
        onAdd={addStart}
        onRemove={removeStart}
      />
      <TimeSlider
        minutes={minutes}
        onChange={setMinutes}
        heatmap={heatmapRequested}
        heatmapDisabled={starts.length >= 2}
        onToggleHeatmap={() => setView((v) => (v === 'heatmap' ? 'reach' : 'heatmap'))}
      />
    </div>
  )
}

export default App
