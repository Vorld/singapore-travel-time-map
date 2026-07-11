import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { Place } from '../lib/onemap'

type SearchPlaces = (query: string, signal: AbortSignal) => Promise<Place[]>

export function usePlaceSearch(search: SearchPlaces) {
  const [query, setQuery] = useState('')
  const isSearchActiveRef = useRef(false)
  const { results, resultsQuery, resultsOpen, setResultsOpen, clearResults } =
    useDebouncedPlaceResults(query, search, isSearchActiveRef)

  const normalizedQuery = query.trim()
  const hasCurrentResults = resultsQuery === normalizedQuery && results.length > 0

  function updateQuery(value: string) {
    isSearchActiveRef.current = true
    setQuery(value)
  }

  function focusSearch() {
    isSearchActiveRef.current = true
    if (hasCurrentResults) setResultsOpen(true)
  }

  const dismissResults = useCallback(() => {
    isSearchActiveRef.current = false
    setResultsOpen(false)
  }, [setResultsOpen])

  function clearSearch() {
    isSearchActiveRef.current = false
    setQuery('')
    clearResults()
  }

  return {
    query,
    results,
    hasCurrentResults,
    showResults: resultsOpen && hasCurrentResults,
    updateQuery,
    focusSearch,
    dismissResults,
    clearSearch,
  }
}

function useDebouncedPlaceResults(
  query: string,
  search: SearchPlaces,
  isSearchActiveRef: MutableRefObject<boolean>,
) {
  const [results, setResults] = useState<Place[]>([])
  const [resultsQuery, setResultsQuery] = useState('')
  const [resultsOpen, setResultsOpen] = useState(false)
  const latestSearchRunIdRef = useRef(0)

  useEffect(() => {
    const normalizedQuery = query.trim()
    const runId = ++latestSearchRunIdRef.current
    setResultsOpen(false)

    if (normalizedQuery.length < 3) {
      setResults([])
      setResultsQuery('')
      return
    }

    setResults([])
    setResultsQuery('')
    const controller = new AbortController()
    const debounceTimer = setTimeout(() => {
      search(normalizedQuery, controller.signal)
        .then((places) => {
          if (controller.signal.aborted || latestSearchRunIdRef.current !== runId) return
          setResults(places)
          setResultsQuery(normalizedQuery)
          setResultsOpen(isSearchActiveRef.current && places.length > 0)
        })
        .catch(() => {
          if (controller.signal.aborted || latestSearchRunIdRef.current !== runId) return
          setResults([])
          setResultsQuery('')
          setResultsOpen(false)
        })
    }, 300)

    return () => {
      clearTimeout(debounceTimer)
      controller.abort()
    }
  }, [isSearchActiveRef, query, search])

  const clearResults = useCallback(() => {
    setResults([])
    setResultsQuery('')
    setResultsOpen(false)
  }, [])

  return {
    results,
    resultsQuery,
    resultsOpen,
    setResultsOpen,
    clearResults,
  }
}
