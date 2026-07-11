/** MRT line colours ordered as a warm→cool travel-time ramp. The slider and heatmap
    share these anchors, so a colour always means the same number of minutes. Values
    mirror the CSS tokens because MapLibre paint cannot read CSS variables; `ink`
    keeps text legible on each background. */
export const TIME_STOPS = [
  { minutes: 15, color: '#d42e12', ink: '#fff' }, // NSL red
  { minutes: 30, color: '#fa9e0d', ink: '#1d1f23' }, // CCL orange
  { minutes: 45, color: '#009645', ink: '#fff' }, // EWL green
  { minutes: 60, color: '#005ec4', ink: '#fff' }, // DTL blue
  { minutes: 75, color: '#9900aa', ink: '#fff' }, // NEL purple
  { minutes: 90, color: '#9d5b25', ink: '#fff' }, // TEL brown
] as const

export function stopIndex(minutes: number): number {
  const found = TIME_STOPS.findIndex((stop) => stop.minutes === minutes)
  return found === -1 ? 2 : found
}
