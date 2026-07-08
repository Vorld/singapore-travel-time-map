import type { CSSProperties } from 'react'
import { stopIndex, TIME_STOPS } from '../lib/timeStops'
import { rampGradientStops } from '../lib/heatmap'

interface Props {
  minutes: number
  onChange: (minutes: number) => void
  /** True while the heatmap view is active: the slider becomes a static legend. */
  heatmap: boolean
  onToggleHeatmap: () => void
  /** Render the toggle (once a start exists) so it doesn't pop in and out. */
  showToggle: boolean
  /** Enable the toggle only once a reachable field is ready to colour. */
  canHeatmap: boolean
}

// `in oklab` matches the map bands, which interpolate the same ramp in OKLab.
const RAMP = `linear-gradient(90deg in oklab, ${rampGradientStops()})`
const FIRST = TIME_STOPS[0].minutes
const LAST = TIME_STOPS[TIME_STOPS.length - 1].minutes

export function TimeSlider({
  minutes,
  onChange,
  heatmap,
  onToggleHeatmap,
  showToggle,
  canHeatmap,
}: Props) {
  const index = stopIndex(minutes)
  const progress = index / (TIME_STOPS.length - 1)

  return (
    <div className="time-slider plate">
      <div className="time-slider-header">
        <label htmlFor="time-range">Travel time</label>
        <div className="time-slider-tools">
          {!heatmap && (
            <output htmlFor="time-range" className="time-value">
              {TIME_STOPS[index].minutes} min
            </output>
          )}
          {showToggle && (
            <button
              type="button"
              className="heatmap-toggle"
              aria-pressed={heatmap}
              aria-label="Heatmap"
              title="Heatmap"
              disabled={!canHeatmap}
              onClick={onToggleHeatmap}
            >
              <svg
                className="heatmap-icon"
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="7.25" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="9" cy="9" r="4.25" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="9" cy="9" r="1.4" fill="currentColor" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {heatmap ? (
        <div className="time-track">
          <div
            className="time-legend-bar"
            style={{ background: RAMP }}
            role="img"
            aria-label={`Travel-time legend, ${FIRST} minutes near to ${LAST} minutes far`}
          />
        </div>
      ) : (
        <div className="time-track" style={{ '--p': progress } as CSSProperties}>
          <div className="time-track-line" />
          <div className="time-track-fill" />
          {TIME_STOPS.map((stop, i) => (
            <div
              key={stop.minutes}
              className={i <= index ? 'time-tick reached' : 'time-tick'}
              style={{ '--t': i / (TIME_STOPS.length - 1) } as CSSProperties}
            />
          ))}
          <input
            id="time-range"
            type="range"
            min={0}
            max={TIME_STOPS.length - 1}
            step={1}
            value={index}
            aria-valuetext={`within ${TIME_STOPS[index].minutes} minutes`}
            onChange={(e) => onChange(TIME_STOPS[Number(e.target.value)].minutes)}
          />
        </div>
      )}

      <div className="time-labels">
        {TIME_STOPS.map((stop, i) => (
          <span key={stop.minutes} style={{ '--t': i / (TIME_STOPS.length - 1) } as CSSProperties}>
            {stop.minutes}
          </span>
        ))}
      </div>
    </div>
  )
}
