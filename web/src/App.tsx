import { lazy, Suspense, useReducer, useState, type CSSProperties } from 'react'
import { AboutDialog } from './components/AboutDialog'
import { AdvancedOptions } from './components/AdvancedOptions'
import { EmptyState } from './components/EmptyState'
import { SearchBox } from './components/SearchBox'
import { StartsRail } from './components/StartsRail'
import { StatusNotices } from './components/StatusNotices'
import { TimeSlider } from './components/TimeSlider'
import { useAppBootstrap } from './hooks/useAppBootstrap'
import { useStartActions } from './hooks/useStartActions'
import { useTravelGeometry } from './hooks/useTravelGeometry'
import { useUrlSync } from './hooks/useUrlSync'
import { DEFAULT_ADVANCED_OPTIONS } from './lib/advancedOptions'
import { appReducer, INITIAL_APP_STATE } from './lib/appState'
import { searchPlaces } from './lib/onemap'
import { stopIndex, TIME_STOPS } from './lib/timeStops'

/* MapLibre dominates the bundle, so the map loads as its own chunk: the chrome
   (search, slider, empty state) paints while the engine streams in. */
const MapView = lazy(() =>
  import('./components/MapView').then((module) => ({ default: module.MapView })),
)

function MapLoadingFallback() {
  return (
    <div className="map-loading" role="status">
      Loading the map…
      <span className="loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </div>
  )
}

function App() {
  const [state, dispatch] = useReducer(appReducer, INITIAL_APP_STATE)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [advancedOptions, setAdvancedOptions] = useState(DEFAULT_ADVANCED_OPTIONS)
  const { meta, hydrated } = useAppBootstrap(dispatch)
  const { selectStart, locate, addStart, focusStart, removeStart } = useStartActions(
    meta,
    state,
    dispatch,
  )
  const { boundary, boundaryAtSelectedMinutes, heatmapRequested, heatmap, frontier } =
    useTravelGeometry(meta, state.starts, state.minutes, state.view)
  useUrlSync(hydrated, state.starts, state.minutes, state.view)

  const selectedTimeStop = TIME_STOPS[stopIndex(state.minutes)]
  const accent = heatmapRequested ? 'var(--heatmap-accent)' : selectedTimeStop.color
  const noSharedArea =
    state.starts.length >= 2 &&
    !heatmapRequested &&
    state.placingIndex === null &&
    state.status === 'ready' &&
    boundaryAtSelectedMinutes === null

  return (
    <div
      className={heatmapRequested ? 'app heatmap' : 'app'}
      style={
        {
          '--accent': accent,
          '--accent-ink': selectedTimeStop.ink,
        } as CSSProperties
      }
    >
      <Suspense fallback={<MapLoadingFallback />}>
        <MapView
          starts={state.starts}
          focusedStartIndex={
            state.focusedIndex < state.starts.length ? state.focusedIndex : null
          }
          boundary={boundary}
          areaColor={selectedTimeStop.color}
          heatmap={heatmap}
          frontier={frontier}
          onMapClick={selectStart}
        />
      </Suspense>
      <div className="topbar">
        <SearchBox
          search={searchPlaces}
          onSelect={selectStart}
          onLocate={locate}
          onOpenAbout={() => setAboutOpen(true)}
        />
        {state.status === 'idle' && state.starts.length === 0 && <EmptyState />}
        <StatusNotices
          status={state.status}
          error={state.error}
          loadingStartIndex={state.loadingStartIndex}
          placingIndex={state.placingIndex}
          startsCount={state.starts.length}
          minutes={state.minutes}
          noSharedArea={noSharedArea}
        />
      </div>
      <StartsRail
        count={state.starts.length}
        focusedIndex={
          state.focusedIndex < state.starts.length ? state.focusedIndex : null
        }
        placingIndex={state.placingIndex}
        onFocus={focusStart}
        onAdd={addStart}
        onRemove={removeStart}
      />
      <AdvancedOptions value={advancedOptions} onChange={setAdvancedOptions}>
        <TimeSlider
          minutes={state.minutes}
          onChange={(minutes) => dispatch({ type: 'setMinutes', minutes })}
          heatmap={heatmapRequested}
          startsCount={state.starts.length}
          onToggleHeatmap={() => dispatch({ type: 'toggleView' })}
        />
      </AdvancedOptions>
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  )
}

export default App
