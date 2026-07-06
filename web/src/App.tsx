import { useEffect, useMemo, useState } from 'react'
import { EmptyState } from './components/EmptyState'
import { ErrorState } from './components/ErrorState'
import { MapView } from './components/MapView'
import { SearchBox } from './components/SearchBox'
import { TimeSlider } from './components/TimeSlider'
import { reachableArea } from './lib/contour'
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
  const [travelTimes, setTravelTimes] = useState<Uint8Array | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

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

  const boundary = useMemo(
    () => (meta && travelTimes ? reachableArea(meta.grid, travelTimes, minutes) : null),
    [meta, travelTimes, minutes],
  )

  return (
    <div className="app">
      <MapView home={home} boundary={boundary} onMapClick={selectHome} />
      <div className="topbar">
        <SearchBox search={searchPlaces} onSelect={selectHome} onLocate={locate} />
        {status === 'idle' && <EmptyState />}
        {status === 'loading' && <div className="notice">Working out your reachable area…</div>}
        {status === 'error' && <ErrorState message={error} />}
      </div>
      <TimeSlider minutes={minutes} onChange={setMinutes} />
    </div>
  )
}

export default App
