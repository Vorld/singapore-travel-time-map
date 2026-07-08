import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { EmptyState } from './components/EmptyState'
import { ErrorState } from './components/ErrorState'
import { MapView } from './components/MapView'
import { SearchBox } from './components/SearchBox'
import { TimeSlider } from './components/TimeSlider'
import { stopIndex, TIME_STOPS } from './lib/timeStops'
import { reachableArea } from './lib/contour'
import { heatmapBands } from './lib/heatmap'
import { fetchMeta, fetchOrigin, type Meta } from './lib/data'
import { centroid, snapToValidCell } from './lib/grid'
import { searchPlaces } from './lib/onemap'

interface Home {
  lat: number
  lng: number
  cellId: number
}

type Status = 'idle' | 'loading' | 'ready' | 'error'

const CANNOT_CALCULATE =
  'We could not calculate a reachable area for this location. Try another point in Singapore.'
const NO_DATA = 'Could not load map data. Try again later.'
const NO_LOCATION = 'We could not get your location. Search or tap the map instead.'

function App() {
  const [meta, setMeta] = useState<Meta | null>(null)
  const [home, setHome] = useState<Home | null>(null)
  const [minutes, setMinutes] = useState(45)
  // The boundary is drawn at shownMinutes, which tweens toward minutes so the
  // reachable area grows/shrinks through the in-between thresholds instead of
  // jumping between shapes.
  const [shownMinutes, setShownMinutes] = useState(45)
  const shownRef = useRef(45)
  const shownFrameRef = useRef<number | null>(null)
  const shownTravelTimesRef = useRef<Uint8Array | null>(null)
  const [travelTimes, setTravelTimes] = useState<Uint8Array | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [view, setView] = useState<'reach' | 'heatmap'>('reach')

  useEffect(() => {
    fetchMeta()
      .then(setMeta)
      .catch(() => {
        setStatus('error')
        setError(NO_DATA)
      })
  }, [])

  // Every way of choosing home — search result, map tap, geolocation —
  // funnels into this one path (IMPLEMENTATION.md §5).
  async function selectHome(lat: number, lng: number) {
    if (!meta) return
    const cellId = snapToValidCell(meta.grid, meta.validCells, lat, lng)
    if (cellId === null) {
      setStatus('error')
      setError(CANNOT_CALCULATE)
      return
    }
    const snapped = centroid(meta.grid, cellId)
    if (shownFrameRef.current !== null) {
      cancelAnimationFrame(shownFrameRef.current)
      shownFrameRef.current = null
    }
    shownRef.current = 0
    setShownMinutes(0)
    setHome({ ...snapped, cellId })
    setTravelTimes(null)
    setStatus('loading')
    try {
      setTravelTimes(await fetchOrigin(cellId, meta.grid.rows * meta.grid.cols))
      setStatus('ready')
    } catch {
      setHome(null)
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
      (pos) => selectHome(pos.coords.latitude, pos.coords.longitude),
      () => {
        setStatus('error')
        setError(NO_LOCATION)
      },
      { timeout: 10_000 },
    )
  }

  useEffect(() => {
    if (!travelTimes) {
      shownTravelTimesRef.current = null
      return
    }

    const isNewOrigin = shownTravelTimesRef.current !== travelTimes
    shownTravelTimesRef.current = travelTimes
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
  }, [minutes, travelTimes])

  const boundary = useMemo(
    () => (meta && travelTimes ? reachableArea(meta.grid, travelTimes, shownMinutes) : null),
    [meta, travelTimes, shownMinutes],
  )

  // Heatmap view can be requested before data exists; the map layers activate once
  // the selected origin's reachable field exists. Keep this independent of `status`:
  // an invalid follow-up tap shows an error notice but should not discard the current
  // valid pin's heatmap.
  const heatmapRequested = view === 'heatmap'
  const heatmapReady = !!meta && !!travelTimes
  const heatmapActive = heatmapRequested && heatmapReady
  const heatmap = useMemo(
    () => (heatmapActive && meta && travelTimes ? heatmapBands(meta.grid, travelTimes) : null),
    [heatmapActive, meta, travelTimes],
  )
  const frontier = useMemo(
    // 254 = the whole reachable field (255 marks unreachable cells).
    () => (heatmapActive && meta && travelTimes ? reachableArea(meta.grid, travelTimes, 254) : null),
    [heatmapActive, meta, travelTimes],
  )

  // The selected time stop's MRT line colour drives the whole surface:
  // slider, value pill, reachable area, home marker.
  const line = TIME_STOPS[stopIndex(minutes)]

  return (
    <div
      className="app"
      style={{ '--accent': line.color, '--accent-ink': line.ink } as CSSProperties}
    >
      <MapView
        home={home}
        boundary={boundary}
        areaColor={line.color}
        heatmap={heatmap}
        frontier={frontier}
        onMapClick={selectHome}
      />
      <div className="topbar">
        <SearchBox search={searchPlaces} onSelect={selectHome} onLocate={locate} />
        {status === 'idle' && <EmptyState />}
        {status === 'loading' && (
          <div className="notice plate">
            Working out your reachable area
            <span className="loading-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
        )}
        {status === 'error' && <ErrorState message={error} />}
      </div>
      <TimeSlider
        minutes={minutes}
        onChange={setMinutes}
        heatmap={heatmapRequested}
        onToggleHeatmap={() => setView((v) => (v === 'heatmap' ? 'reach' : 'heatmap'))}
      />
    </div>
  )
}

export default App
