import { useEffect, useRef } from 'react'
import { usePlaceSearch } from '../hooks/usePlaceSearch'
import type { Place } from '../lib/onemap'

interface Props {
  search: (query: string, signal: AbortSignal) => Promise<Place[]>
  onSelect: (lat: number, lng: number) => void
  onLocate: () => void
  onOpenAbout: () => void
}

export function SearchBox({ search, onSelect, onLocate, onOpenAbout }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const {
    query,
    results,
    hasCurrentResults,
    showResults,
    updateQuery,
    focusSearch,
    dismissResults,
    clearSearch,
  } = usePlaceSearch(search)

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) {
        dismissResults()
      }
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [dismissResults])

  function pick(place: Place) {
    clearSearch()
    onSelect(place.lat, place.lng)
  }

  function locate() {
    clearSearch()
    onLocate()
  }

  function openAbout() {
    dismissResults()
    onOpenAbout()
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
            placeholder="Search address"
            aria-label="Search an address or postal code"
            value={query}
            onChange={(e) => updateQuery(e.target.value)}
            onFocus={focusSearch}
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
          className="search-action locate plate"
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
        <button
          type="button"
          className="search-action about-trigger plate"
          onClick={openAbout}
          aria-label="About this map"
          aria-haspopup="dialog"
          aria-controls="about-dialog"
          title="About this map"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="7.75" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="10" cy="6.25" r="1" fill="currentColor" />
            <path d="M10 9.25v5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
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
