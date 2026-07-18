/** MRT line colours ordered as a warm→cool travel-time ramp. The slider, boundary,
    and heatmap share these anchors, so a colour always means the same number of
    minutes. Values mirror the CSS tokens because MapLibre cannot read CSS variables. */
export const TIME_STOPS = [
  { minutes: 15, color: '#d42e12' }, // NSL red
  { minutes: 30, color: '#fa9e0d' }, // CCL orange
  { minutes: 45, color: '#009645' }, // EWL green
  { minutes: 60, color: '#005ec4' }, // DTL blue
  { minutes: 75, color: '#9900aa' }, // NEL purple
  { minutes: 90, color: '#9d5b25' }, // TEL brown
] as const

const RAMP_MIN = TIME_STOPS[0].minutes
const RAMP_MAX = TIME_STOPS[TIME_STOPS.length - 1].minutes
const DARK_INK_MIN_OKLAB_LIGHTNESS = 0.67

type Triple = [number, number, number]

function hexToRgb(hex: string): Triple {
  const h = hex.replace('#', '')
  const s = h.length === 3 ? h.replace(/./g, (character) => character + character) : h
  return [
    Number.parseInt(s.slice(0, 2), 16),
    Number.parseInt(s.slice(2, 4), 16),
    Number.parseInt(s.slice(4, 6), 16),
  ]
}

function srgbToLinear(channel: number): number {
  const normalized = channel / 255
  return normalized <= 0.04045
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(channel: number): number {
  const normalized =
    channel <= 0.0031308
      ? channel * 12.92
      : 1.055 * channel ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, normalized)) * 255)
}

function rgbToOklab([red, green, blue]: Triple): Triple {
  const r = srgbToLinear(red)
  const g = srgbToLinear(green)
  const b = srgbToLinear(blue)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToHex([lightness, a, b]: Triple): string {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  const red = linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
  const green = linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
  const blue = linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  return `#${[red, green, blue]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`
}

const ANCHORS = TIME_STOPS.map((stop) => ({
  minutes: stop.minutes,
  hex: stop.color,
  lab: rgbToOklab(hexToRgb(stop.color)),
}))

/** Interpolate a travel-time colour through the MRT anchors in OKLab. */
export function rampColor(minutes: number): string {
  if (minutes <= ANCHORS[0].minutes) return ANCHORS[0].hex
  const last = ANCHORS[ANCHORS.length - 1]
  if (minutes >= last.minutes) return last.hex
  let index = 1
  while (index < ANCHORS.length && ANCHORS[index].minutes < minutes) index++
  const lower = ANCHORS[index - 1]
  const upper = ANCHORS[index]
  const progress = (minutes - lower.minutes) / (upper.minutes - lower.minutes)
  return oklabToHex([
    lower.lab[0] + (upper.lab[0] - lower.lab[0]) * progress,
    lower.lab[1] + (upper.lab[1] - lower.lab[1]) * progress,
    lower.lab[2] + (upper.lab[2] - lower.lab[2]) * progress,
  ])
}

/** Use dark ink only when the actual interpolated colour is perceptually light. */
export function rampInkColor(minutes: number): '#000' | '#fff' {
  const [lightness] = rgbToOklab(hexToRgb(rampColor(minutes)))
  return lightness >= DARK_INK_MIN_OKLAB_LIGHTNESS ? '#000' : '#fff'
}

/** CSS colour stops that place every anchor beneath its corresponding slider tick. */
export function rampGradientStops(): string {
  const span = RAMP_MAX - RAMP_MIN
  return TIME_STOPS.map(
    (stop) =>
      `${stop.color} ${(((stop.minutes - RAMP_MIN) / span) * 100).toFixed(0)}%`,
  ).join(', ')
}
