const TIME_STOPS = [15, 30, 45, 60, 75, 90] as const

interface Props {
  minutes: number
  onChange: (minutes: number) => void
}

export function TimeSlider({ minutes, onChange }: Props) {
  const index = TIME_STOPS.indexOf(minutes as (typeof TIME_STOPS)[number])
  return (
    <div className="time-slider">
      <label htmlFor="time-range">
        Travel time: <strong>within {minutes} min</strong>
      </label>
      <input
        id="time-range"
        type="range"
        min={0}
        max={TIME_STOPS.length - 1}
        step={1}
        value={index === -1 ? 2 : index}
        onChange={(e) => onChange(TIME_STOPS[Number(e.target.value)])}
      />
    </div>
  )
}
