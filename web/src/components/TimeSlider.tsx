import type { CSSProperties } from 'react'
import { stopIndex, TIME_STOPS } from '../lib/timeStops'
import { rampGradientStops } from '../lib/heatmap'
import type { TravelTimeSelectionMode } from '../lib/timeSelection'

interface Props {
  minutes: number
  onChange: (minutes: number) => void
  selectionMode: TravelTimeSelectionMode
  minimumMinutes: number
  onMinimumChange: (minutes: number) => void
  /** True while the heatmap view is active: the slider becomes a static legend. */
  heatmap: boolean
  startsCount: number
  onToggleHeatmap: () => void
}

// `in oklab` matches the map bands, which interpolate the same ramp in OKLab.
const RAMP = `linear-gradient(90deg in oklab, ${rampGradientStops()})`
const FIRST = TIME_STOPS[0].minutes
const LAST = TIME_STOPS[TIME_STOPS.length - 1].minutes

export function TimeSlider({
  minutes,
  onChange,
  selectionMode,
  minimumMinutes,
  onMinimumChange,
  heatmap,
  startsCount,
  onToggleHeatmap,
}: Props) {
  const index = stopIndex(minutes)
  const minimumIndex = stopIndex(minimumMinutes)
  const isBetween = selectionMode === 'between'
  const startIndex = isBetween ? minimumIndex : 0
  const startProgress = startIndex / (TIME_STOPS.length - 1)
  const endProgress = index / (TIME_STOPS.length - 1)
  const isSharedHeatmap = heatmap && startsCount >= 2
  const title = isSharedHeatmap ? 'Longest travel time' : 'Travel time'
  const legendLabel = isSharedHeatmap
    ? `${title}, ${FIRST} to ${LAST}+ minutes`
    : `Travel-time legend, ${FIRST} to ${LAST}+ minutes`

  return (
    <div className="time-slider plate">
      <div className="time-slider-header">
        <div className="time-slider-title">
          <button
            type="button"
            className="heatmap-toggle"
            aria-pressed={heatmap}
            aria-label="Heatmap"
            title="Heatmap"
            onClick={onToggleHeatmap}
          >
            <svg
              className="heatmap-icon"
              width="16"
              height="16"
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="7.25" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="9" cy="9" r="4.25" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="9" cy="9" r="1.4" fill="currentColor" />
            </svg>
          </button>
          <span className="time-slider-heading">{title}</span>
        </div>
        {!heatmap && (
          <output
            htmlFor={isBetween ? 'time-range-minimum time-range-maximum' : 'time-range'}
            className="time-value"
          >
            {isBetween
              ? `${TIME_STOPS[minimumIndex].minutes}–${TIME_STOPS[index].minutes} min`
              : `${TIME_STOPS[index].minutes} min`}
          </output>
        )}
      </div>

      {heatmap ? (
        <div className="time-track">
          <div
            className="time-legend-bar"
            style={{ background: RAMP }}
            role="img"
            aria-label={legendLabel}
          />
        </div>
      ) : (
        <div
          className={`time-track${isBetween ? ' is-between' : ''}`}
          style={
            {
              '--p-start': startProgress,
              '--p-end': endProgress,
            } as CSSProperties
          }
        >
          <div className="time-track-line" />
          <div className="time-track-fill" />
          {TIME_STOPS.map((stop, i) => (
            <div
              key={stop.minutes}
              className={
                i >= startIndex && i <= index ? 'time-tick reached' : 'time-tick'
              }
              style={{ '--t': i / (TIME_STOPS.length - 1) } as CSSProperties}
            />
          ))}
          {isBetween && (
            <input
              id="time-range-minimum"
              className="time-range-minimum"
              type="range"
              min={0}
              max={TIME_STOPS.length - 1}
              step={1}
              value={minimumIndex}
              aria-label="Minimum travel time"
              aria-valuemax={index - 1}
              aria-valuetext={`more than ${TIME_STOPS[minimumIndex].minutes} minutes`}
              onChange={(event) =>
                onMinimumChange(TIME_STOPS[Number(event.target.value)].minutes)
              }
            />
          )}
          <input
            id={isBetween ? 'time-range-maximum' : 'time-range'}
            className={isBetween ? 'time-range-maximum' : undefined}
            type="range"
            min={0}
            max={TIME_STOPS.length - 1}
            step={1}
            value={index}
            aria-label={isBetween ? 'Maximum travel time' : 'Travel time'}
            aria-valuemin={isBetween ? minimumIndex + 1 : undefined}
            aria-valuetext={
              isBetween
                ? `up to ${TIME_STOPS[index].minutes} minutes`
                : `within ${TIME_STOPS[index].minutes} minutes`
            }
            onChange={(event) =>
              onChange(TIME_STOPS[Number(event.target.value)].minutes)
            }
          />
        </div>
      )}

      <div className="time-labels">
        {TIME_STOPS.map((stop, i) => (
          <span key={stop.minutes} style={{ '--t': i / (TIME_STOPS.length - 1) } as CSSProperties}>
            {heatmap && i === TIME_STOPS.length - 1 ? `${stop.minutes}+` : stop.minutes}
          </span>
        ))}
      </div>
    </div>
  )
}
