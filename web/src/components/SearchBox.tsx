import { useEffect, useRef, useState } from 'react'
import type { Place } from '../lib/onemap'

interface Props {
  search: (query: string, signal: AbortSignal) => Promise<Place[]>
  onSelect: (lat: number, lng: number) => void
  onLocate: () => void
}

export function SearchBox({ search, onSelect, onLocate }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) {
      setResults([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      search(q, controller.signal)
        .then((places) => {
          setResults(places)
          setOpen(true)
        })
        .catch(() => {}) // aborted or offline: keep whatever is shown
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, search])

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  function pick(place: Place) {
    setQuery(place.name)
    setOpen(false)
    onSelect(place.lat, place.lng)
  }

  return (
    <div className="searchbox" ref={boxRef}>
      <div className="searchbox-row">
        <input
          type="search"
          placeholder="Where do you stay? Address or postal code"
          aria-label="Where do you stay? Search by address or postal code"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
        />
        <button type="button" className="locate" onClick={onLocate} aria-label="Use my location">
          ◎
        </button>
      </div>
      {open && results.length > 0 && (
        <ul className="search-results">
          {results.map((place) => (
            <li key={`${place.lat},${place.lng}`}>
              <button type="button" onClick={() => pick(place)}>
                <span className="place-name">{place.name}</span>
                <span className="place-address">{place.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
