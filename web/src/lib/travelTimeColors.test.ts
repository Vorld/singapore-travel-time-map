import { describe, expect, it } from 'vitest'
import {
  rampColor,
  rampGradientStops,
  rampInkColor,
  TIME_STOPS,
} from './travelTimeColors'

const NEAR = TIME_STOPS[0].color
const FAR = TIME_STOPS[TIME_STOPS.length - 1].color
const isHex = (value: string) => /^#[0-9a-f]{6}$/.test(value)

describe('rampColor', () => {
  it('clamps to the exact anchor hex at and beyond the ends', () => {
    expect(rampColor(0)).toBe(NEAR)
    expect(rampColor(15)).toBe(NEAR)
    expect(rampColor(90)).toBe(FAR)
    expect(rampColor(240)).toBe(FAR)
  })

  it('interpolates to a valid, distinct colour in between', () => {
    const middle = rampColor(52)
    expect(isHex(middle)).toBe(true)
    expect(middle).not.toBe(NEAR)
    expect(middle).not.toBe(FAR)
  })

  it('clamps short journeys to the first colour anchor', () => {
    expect(rampColor(1)).toBe(NEAR)
    expect(rampColor(5)).toBe(NEAR)
    expect(rampColor(14)).toBe(NEAR)
  })

  it('uses perceptual colour lightness instead of a minute threshold', () => {
    expect(rampInkColor(15)).toBe('#fff')
    expect(rampInkColor(30)).toBe('#000')
    expect(rampInkColor(45)).toBe('#fff')
    expect(rampInkColor(47)).toBe('#fff')
    expect(rampInkColor(90)).toBe('#fff')
  })

  it('retains a minimum contrast floor throughout the supported range', () => {
    function channel(value: number): number {
      const normalized = value / 255
      return normalized <= 0.04045
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4
    }

    function luminance(hex: string): number {
      const channels = [
        Number.parseInt(hex.slice(1, 3), 16),
        Number.parseInt(hex.slice(3, 5), 16),
        Number.parseInt(hex.slice(5, 7), 16),
      ].map(channel)
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
    }

    for (let minutes = 1; minutes <= 90; minutes++) {
      const background = luminance(rampColor(minutes))
      const foreground = rampInkColor(minutes) === '#fff' ? 1 : 0
      const contrast =
        (Math.max(background, foreground) + 0.05) /
        (Math.min(background, foreground) + 0.05)
      expect(contrast).toBeGreaterThanOrEqual(3)
    }
  })

  it('returns every configured anchor exactly', () => {
    for (const stop of TIME_STOPS) expect(rampColor(stop.minutes)).toBe(stop.color)
  })
})

describe('rampGradientStops', () => {
  it('places every anchor under its slider tick', () => {
    const expected = TIME_STOPS.map(
      (stop, index) =>
        `${stop.color} ${((index / (TIME_STOPS.length - 1)) * 100).toFixed(0)}%`,
    ).join(', ')
    expect(rampGradientStops()).toBe(expected)
  })
})
