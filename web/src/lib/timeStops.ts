/** Each time stop wears one MRT line's colour, ordered as a warm→cool heatmap ramp
    near→far: red, orange, green, blue, purple, brown. One palette means a colour
    reads as the same travel time in the default slider and in the heatmap view,
    which uses these same stops as its gradient anchors
    (DESIGN-heatmap-multistart.md §1, §2.2). Hex values match the --mrt-* tokens in
    index.css; they live here too because MapLibre paint can't read CSS vars.
    `ink` is the checked text colour on that background — only orange is light
    enough to need dark ink. */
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
