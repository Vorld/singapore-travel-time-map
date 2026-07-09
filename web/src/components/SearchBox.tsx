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
  const [resultsQuery, setResultsQuery] = useState('')
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef(false)
  const searchRunRef = useRef(0)

  useEffect(() => {
    const q = query.trim()
    const runId = ++searchRunRef.current
    setOpen(false)

    if (q.length < 3) {
      setResults([])
      setResultsQuery('')
      return
    }

    setResults([])
    setResultsQuery('')
    const controller = new AbortController()
    const timer = setTimeout(() => {
      search(q, controller.signal)
        .then((places) => {
          if (controller.signal.aborted || searchRunRef.current !== runId) return
          setResults(places)
          setResultsQuery(q)
          setOpen(activeRef.current && places.length > 0)
        })
        .catch(() => {
          if (controller.signal.aborted || searchRunRef.current !== runId) return
          setResults([])
          setResultsQuery('')
          setOpen(false)
        })
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, search])

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) {
        activeRef.current = false
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  function clearSearch() {
    activeRef.current = false
    setQuery('')
    setResults([])
    setResultsQuery('')
    setOpen(false)
  }

  function pick(place: Place) {
    clearSearch()
    onSelect(place.lat, place.lng)
  }

  function locate() {
    clearSearch()
    onLocate()
  }

  const normalizedQuery = query.trim()
  const hasCurrentResults = resultsQuery === normalizedQuery && results.length > 0
  const showResults = open && hasCurrentResults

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
            placeholder="Search an address or postal code"
            aria-label="Search an address or postal code"
            value={query}
            onChange={(e) => {
              activeRef.current = true
              setQuery(e.target.value)
            }}
            onFocus={() => {
              activeRef.current = true
              if (hasCurrentResults) setOpen(true)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                clearSearch()
                return
              }
              if (e.key === 'Enter' && hasCurrentResults) {
                e.preventDefault()
                pick(results[0])
              }
            }}
          />
        </div>
        <button
          type="button"
          className="locate plate"
          onClick={locate}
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
      {showResults && (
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
