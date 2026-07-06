import { useEffect, useMemo, useState } from 'react'
import { MapView } from './components/MapView'
import { TimeSlider } from './components/TimeSlider'
import { reachableArea } from './lib/contour'
import { fetchMeta, fetchOrigin, type Meta } from './lib/data'
import { centroid, snapToValidCell } from './lib/grid'

interface Home {
  lat: number
  lng: number
  cellId: number
}

const CANNOT_CALCULATE =
  'We could not calculate a reachable area for this location. Try another point in Singapore.'

function App() {
  const [meta, setMeta] = useState<Meta | null>(null)
  const [home, setHome] = useState<Home | null>(null)
  const [minutes, setMinutes] = useState(45)
  const [travelTimes, setTravelTimes] = useState<Uint8Array | null>(null)
  const [message, setMessage] = useState<string | null>('Tap the map to set where you stay.')

  useEffect(() => {
    fetchMeta()
      .then(setMeta)
      .catch(() => setMessage('Could not load map data. Try again later.'))
  }, [])

  async function selectHome(lat: number, lng: number) {
    if (!meta) return
    const cellId = snapToValidCell(meta.grid, meta.validCells, lat, lng)
    if (cellId === null) {
      setMessage(CANNOT_CALCULATE)
      return
    }
    setMessage(null)
    const snapped = centroid(meta.grid, cellId)
    setHome({ ...snapped, cellId })
    setTravelTimes(null)
    try {
      setTravelTimes(await fetchOrigin(cellId, meta.grid.rows * meta.grid.cols))
    } catch {
      setHome(null)
      setMessage(CANNOT_CALCULATE)
    }
  }

  const boundary = useMemo(
    () => (meta && travelTimes ? reachableArea(meta.grid, travelTimes, minutes) : null),
    [meta, travelTimes, minutes],
  )

  return (
    <div className="app">
      <MapView home={home} boundary={boundary} onMapClick={selectHome} />
      {message && <div className="notice">{message}</div>}
      <TimeSlider minutes={minutes} onChange={setMinutes} />
    </div>
  )
}

export default App
