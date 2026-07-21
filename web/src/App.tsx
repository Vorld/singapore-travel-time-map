import { lazy, Suspense, useMemo, useReducer, useState, type CSSProperties } from 'react'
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
import { appReducer, INITIAL_APP_STATE } from './lib/appState'
import { searchPlaces } from './lib/onemap'
import { rampColor, rampInkColor } from './lib/travelTimeColors'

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
  const { meta, hydrated } = useAppBootstrap(dispatch)
  const { selectStart, locate, addStart, focusStart, removeStart } = useStartActions(
    meta,
    state,
    dispatch,
  )
  const selection = useMemo(
    () => ({
      mode: state.advancedOptions.selectionMode,
      minimumMinutes: state.advancedOptions.minimumMinutes,
      maximumMinutes: state.minutes,
    }),
    [
      state.advancedOptions.minimumMinutes,
      state.advancedOptions.selectionMode,
      state.minutes,
    ],
  )
  const {
    boundary,
    areaPercentage,
    selectionHasMatches,
    heatmapRequested,
    heatmap,
    frontier,
  } = useTravelGeometry(meta, state.starts, selection, state.view)
  useUrlSync(
    hydrated,
    state.starts,
    selection,
    state.advancedOptions.intervalMinutes,
    state.advancedOptions.scaleMaximumMinutes,
    state.advancedOptions.showAreaPercentage,
    state.view,
  )

  const areaColor = rampColor(state.minutes)
  const accent = heatmapRequested ? 'var(--heatmap-accent)' : areaColor
  const shouldReportNoMatchingArea =
    selection.mode === 'between' ? state.starts.length >= 1 : state.starts.length >= 2
  const noMatchingArea =
    shouldReportNoMatchingArea &&
    !heatmapRequested &&
    state.placingIndex === null &&
    state.status === 'ready' &&
    !selectionHasMatches

  return (
    <div
      className={heatmapRequested ? 'app heatmap' : 'app'}
      style={
        {
          '--accent': accent,
          '--accent-ink': rampInkColor(state.minutes),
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
          areaColor={areaColor}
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
          minimumMinutes={state.advancedOptions.minimumMinutes}
          selectionMode={state.advancedOptions.selectionMode}
          noMatchingArea={noMatchingArea}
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
      <AdvancedOptions
        value={state.advancedOptions}
        disabled={heatmapRequested}
        onAction={(action) => dispatch({ type: 'advancedOptionsChanged', action })}
      >
        <TimeSlider
          minutes={state.minutes}
          onChange={(minutes) => dispatch({ type: 'setMinutes', minutes })}
          intervalMinutes={state.advancedOptions.intervalMinutes}
          scaleMaximumMinutes={state.advancedOptions.scaleMaximumMinutes}
          selectionMode={state.advancedOptions.selectionMode}
          minimumMinutes={state.advancedOptions.minimumMinutes}
          areaPercentage={
            state.advancedOptions.showAreaPercentage && !heatmapRequested
              ? areaPercentage
              : null
          }
          onMinimumChange={(minimumMinutes) =>
            dispatch({
              type: 'advancedOptionsChanged',
              action: { type: 'minimumMinutesChanged', minimumMinutes },
            })
          }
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
