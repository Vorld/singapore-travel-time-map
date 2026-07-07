/** Each time stop wears one MRT line's colour, in line-opening order
    (NSL, EWL, NEL, CCL, DTL, TEL). Hex values match the --mrt-* tokens in
    index.css; they live here too because MapLibre paint can't read CSS vars.
    `ink` is the checked text colour on that background. */
export const TIME_STOPS = [
  { minutes: 15, color: '#d42e12', ink: '#fff' },
  { minutes: 30, color: '#009645', ink: '#fff' },
  { minutes: 45, color: '#9900aa', ink: '#fff' },
  { minutes: 60, color: '#fa9e0d', ink: '#1d1f23' },
  { minutes: 75, color: '#005ec4', ink: '#fff' },
  { minutes: 90, color: '#9d5b25', ink: '#fff' },
] as const

export function stopIndex(minutes: number): number {
  const found = TIME_STOPS.findIndex((stop) => stop.minutes === minutes)
  return found === -1 ? 2 : found
}
