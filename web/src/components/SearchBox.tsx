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
        <div className="search-field">
          <svg
            className="search-icon"
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="5.25" stroke="currentColor" strokeWidth="1.5" />
            <path d="m12 12 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            className="plate"
            autoComplete="off"
            placeholder="Where do you stay?"
            aria-label="Where do you stay? Search by address or postal code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => results.length > 0 && setOpen(true)}
          />
        </div>
        <button
          type="button"
          className="locate plate"
          onClick={onLocate}
          aria-label="Use my location"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="5.25" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="10" cy="10" r="1.75" fill="currentColor" />
            <path
              d="M10 1v3M10 16v3M1 10h3M16 10h3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      {open && results.length > 0 && (
        <ul className="search-results plate">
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
