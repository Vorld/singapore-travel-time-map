import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { rampGradientStops, TIME_STOPS } from '../lib/travelTimeColors'
import {
  minimumMinutesForInterval,
  type TravelTimeIntervalMinutes,
  type TravelTimeScaleMaximum,
  type TravelTimeSelectionMode,
} from '../lib/timeSelection'

interface Props {
  minutes: number
  onChange: (minutes: number) => void
  intervalMinutes: TravelTimeIntervalMinutes
  scaleMaximumMinutes: TravelTimeScaleMaximum
  selectionMode: TravelTimeSelectionMode
  minimumMinutes: number
  areaPercentage: number | null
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
const VALUE_SWAP_DURATION_MS = 240
const MINOR_TICK_INTERVAL_MINUTES = 5
const AREA_PERCENTAGE_FORMAT = new Intl.NumberFormat('en-SG', {
  maximumFractionDigits: 1,
})

function minuteSequence(
  minimumMinutes: number,
  maximumMinutes: number,
  intervalMinutes: number,
): number[] {
  if (minimumMinutes > maximumMinutes) return []
  return Array.from(
    {
      length:
        Math.floor((maximumMinutes - minimumMinutes) / intervalMinutes) + 1,
    },
    (_, index) => minimumMinutes + index * intervalMinutes,
  )
}

function normalizedAreaPercentage(percentage: number): number {
  return Math.min(100, Math.max(0, percentage))
}

function formatAreaPercentage(percentage: number): string {
  const normalized = normalizedAreaPercentage(percentage)
  return normalized > 0 && normalized < 0.1
    ? '<0.1%'
    : `${AREA_PERCENTAGE_FORMAT.format(normalized)}%`
}

function areaPercentageLabel(percentage: number): string {
  const normalized = normalizedAreaPercentage(percentage)
  const value =
    normalized > 0 && normalized < 0.1
      ? 'less than 0.1 percent'
      : `${AREA_PERCENTAGE_FORMAT.format(normalized)} percent`
  return `Estimated shaded area: ${value} of Singapore`
}

type MotionDirection = 'forward' | 'reverse'

interface SelectionSnapshot {
  mode: TravelTimeSelectionMode
  minimumMinutes: number
  maximumMinutes: number
}

interface ValueSwap {
  current: string
  previous: string | null
  direction: MotionDirection
  sequence: number
}

interface AnimatedTimeValueProps extends SelectionSnapshot {
  htmlFor: string
  text: string
}

function valueMotionDirection(
  previous: SelectionSnapshot,
  current: SelectionSnapshot,
): MotionDirection {
  if (previous.mode !== current.mode) {
    return current.mode === 'between' ? 'forward' : 'reverse'
  }
  if (previous.maximumMinutes !== current.maximumMinutes) {
    return current.maximumMinutes > previous.maximumMinutes ? 'forward' : 'reverse'
  }
  return current.minimumMinutes > previous.minimumMinutes ? 'forward' : 'reverse'
}

function AnimatedTimeValue({
  htmlFor,
  text,
  mode,
  minimumMinutes,
  maximumMinutes,
}: AnimatedTimeValueProps) {
  const previousSelectionRef = useRef<SelectionSnapshot>({
    mode,
    minimumMinutes,
    maximumMinutes,
  })
  const [swap, setSwap] = useState<ValueSwap>({
    current: text,
    previous: null,
    direction: 'forward',
    sequence: 0,
  })

  useLayoutEffect(() => {
    const previousSelection = previousSelectionRef.current
    const currentSelection = { mode, minimumMinutes, maximumMinutes }
    previousSelectionRef.current = currentSelection

    setSwap((current) =>
      current.current === text
        ? current
        : {
            current: text,
            previous: current.current,
            direction: valueMotionDirection(previousSelection, currentSelection),
            sequence: current.sequence + 1,
          },
    )
  }, [maximumMinutes, minimumMinutes, mode, text])

  useEffect(() => {
    if (swap.previous === null) return
    const sequence = swap.sequence
    const timeout = window.setTimeout(() => {
      setSwap((current) =>
        current.sequence === sequence ? { ...current, previous: null } : current,
      )
    }, VALUE_SWAP_DURATION_MS)
    return () => window.clearTimeout(timeout)
  }, [swap.previous, swap.sequence])

  const motionClass = `is-${swap.direction}`
  return (
    <output
      htmlFor={htmlFor}
      className="time-value"
      aria-label={text}
      data-motion-direction={swap.direction}
    >
      <span
        className="time-value-sizer"
        data-text={swap.current}
        aria-hidden="true"
      />
      {swap.previous !== null && (
        <span
          key={`previous-${swap.sequence}`}
          className={`time-value-copy is-leaving ${motionClass}`}
          aria-hidden="true"
        >
          {swap.previous}
        </span>
      )}
      <span
        key={`current-${swap.sequence}`}
        className={`time-value-copy${
          swap.sequence > 0 ? ` is-entering ${motionClass}` : ''
        }`}
        aria-hidden="true"
      >
        {swap.current}
      </span>
    </output>
  )
}

export function TimeSlider({
  minutes,
  onChange,
  intervalMinutes,
  scaleMaximumMinutes,
  selectionMode,
  minimumMinutes,
  areaPercentage,
  onMinimumChange,
  heatmap,
  startsCount,
  onToggleHeatmap,
}: Props) {
  const isBetween = selectionMode === 'between'
  const rangeMinimum = minimumMinutesForInterval(intervalMinutes)
  const rangeSpan = scaleMaximumMinutes - rangeMinimum
  const progressForMinutes = (value: number) =>
    (value - rangeMinimum) / rangeSpan
  const startMinutes = isBetween ? minimumMinutes : rangeMinimum
  const startProgress = progressForMinutes(startMinutes)
  const endProgress = progressForMinutes(minutes)
  const boundaryLabels = minuteSequence(
    rangeMinimum,
    scaleMaximumMinutes,
    FIRST,
  )
  const minorTickMinutes =
    intervalMinutes === FIRST
      ? []
      : minuteSequence(
          rangeMinimum + MINOR_TICK_INTERVAL_MINUTES,
          scaleMaximumMinutes - MINOR_TICK_INTERVAL_MINUTES,
          MINOR_TICK_INTERVAL_MINUTES,
        ).filter((minutes) => minutes % FIRST !== 0)
  const labelMinutes = heatmap
    ? TIME_STOPS.map((stop) => stop.minutes)
    : boundaryLabels
  const isSharedHeatmap = heatmap && startsCount >= 2
  const title = isSharedHeatmap ? 'Longest travel time' : 'Travel time'
  const legendLabel = isSharedHeatmap
    ? `${title}, ${FIRST} to ${LAST}+ minutes`
    : `Travel-time legend, ${FIRST} to ${LAST}+ minutes`
  const displayedValue = isBetween
    ? `${minimumMinutes}–${minutes} min`
    : `${minutes} min`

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
          <div className="time-values">
            {areaPercentage !== null && (
              <output
                className="time-area-value"
                aria-label={areaPercentageLabel(areaPercentage)}
                aria-live="off"
              >
                {formatAreaPercentage(areaPercentage)}
              </output>
            )}
            <AnimatedTimeValue
              htmlFor={
                isBetween
                  ? 'time-range-minimum time-range-maximum'
                  : 'time-range'
              }
              text={displayedValue}
              mode={selectionMode}
              minimumMinutes={minimumMinutes}
              maximumMinutes={minutes}
            />
          </div>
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
          {minorTickMinutes.length > 0 && (
            <div className="time-minor-ticks" aria-hidden="true">
              {minorTickMinutes.map((tickMinutes) => (
                <span
                  key={tickMinutes}
                  className="time-minor-tick"
                  style={
                    { '--t': progressForMinutes(tickMinutes) } as CSSProperties
                  }
                />
              ))}
            </div>
          )}
          {boundaryLabels.map((labelMinutes) => (
            <div
              key={labelMinutes}
              className={
                labelMinutes >= startMinutes && labelMinutes <= minutes
                  ? 'time-tick reached'
                  : 'time-tick'
              }
              style={{ '--t': progressForMinutes(labelMinutes) } as CSSProperties}
            />
          ))}
          <input
            id="time-range-minimum"
            className="time-range-minimum"
            type="range"
            min={rangeMinimum}
            max={scaleMaximumMinutes}
            step={intervalMinutes}
            value={minimumMinutes}
            disabled={!isBetween}
            aria-hidden={!isBetween}
            tabIndex={isBetween ? 0 : -1}
            aria-label="Minimum travel time"
            aria-valuemax={isBetween ? minutes - intervalMinutes : undefined}
            aria-valuetext={`more than ${minimumMinutes} minutes`}
            onChange={(event) => onMinimumChange(Number(event.target.value))}
          />
          <input
            id={isBetween ? 'time-range-maximum' : 'time-range'}
            className={isBetween ? 'time-range-maximum' : undefined}
            type="range"
            min={rangeMinimum}
            max={scaleMaximumMinutes}
            step={intervalMinutes}
            value={minutes}
            aria-label={isBetween ? 'Maximum travel time' : 'Travel time'}
            aria-valuemin={isBetween ? minimumMinutes + intervalMinutes : undefined}
            aria-valuetext={
              isBetween
                ? `up to ${minutes} minutes`
                : `within ${minutes} minutes`
            }
            onChange={(event) => onChange(Number(event.target.value))}
          />
        </div>
      )}

      <div className="time-labels">
        {labelMinutes.map((label, index) => (
          <span
            key={label}
            style={
              {
                '--t': heatmap
                  ? (label - FIRST) / (LAST - FIRST)
                  : progressForMinutes(label),
              } as CSSProperties
            }
          >
            {heatmap && index === labelMinutes.length - 1 ? `${label}+` : label}
          </span>
        ))}
      </div>
    </div>
  )
}
