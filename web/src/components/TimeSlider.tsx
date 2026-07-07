import type { CSSProperties } from 'react'
import { stopIndex, TIME_STOPS } from '../lib/timeStops'

interface Props {
  minutes: number
  onChange: (minutes: number) => void
}

export function TimeSlider({ minutes, onChange }: Props) {
  const index = stopIndex(minutes)
  const progress = index / (TIME_STOPS.length - 1)

  return (
    <div className="time-slider plate">
      <div className="time-slider-header">
        <label htmlFor="time-range">Travel time</label>
        <output htmlFor="time-range" className="time-value">
          {TIME_STOPS[index].minutes} min
        </output>
      </div>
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
      <div className="time-labels">
        {TIME_STOPS.map((stop, i) => (
          <span
            key={stop.minutes}
            style={{ '--t': i / (TIME_STOPS.length - 1) } as CSSProperties}
          >
            {stop.minutes}
          </span>
        ))}
      </div>
    </div>
  )
}
