import { describe, expect, it } from 'vitest'
import { parseUrlState, serializeUrlState } from './url'

describe('parseUrlState', () => {
  it('returns null when the URL has no map state', () => {
    expect(parseUrlState('')).toBeNull()
    expect(parseUrlState('?foo=bar')).toBeNull()
  })

  it('parses ordered start cell ids', () => {
    expect(parseUrlState('?s=12,34,56&t=60&view=heatmap')).toEqual({
      cellIds: [12, 34, 56],
      point: null,
      minutes: 60,
      view: 'heatmap',
    })
  })

  it('keeps old lat/lng/t links readable', () => {
    expect(parseUrlState('?lat=1.3&lng=103.8&t=30')).toEqual({
      cellIds: [],
      point: { lat: 1.3, lng: 103.8 },
      minutes: 30,
      view: 'reach',
    })
  })

  it('falls back to the default time for invalid minutes', () => {
    expect(parseUrlState('?s=9&t=22')?.minutes).toBe(45)
  })

  it('caps starts at four', () => {
    expect(parseUrlState('?s=1,2,3,4,5')?.cellIds).toEqual([1, 2, 3, 4])
  })
})

describe('serializeUrlState', () => {
  it('omits URL state before any start exists', () => {
    expect(serializeUrlState([], 45, 'reach')).toBe('')
  })

  it('serializes starts in numbering order', () => {
    expect(serializeUrlState([{ cellId: 7 }, { cellId: 3 }], 75, 'reach')).toBe('s=7%2C3&t=75')
  })

  it('preserves single-start heatmap view', () => {
    expect(serializeUrlState([{ cellId: 7 }], 45, 'heatmap')).toBe('s=7&t=45&view=heat')
  })

  it('preserves multi-start heatmap view', () => {
    expect(serializeUrlState([{ cellId: 7 }, { cellId: 8 }], 45, 'heatmap')).toBe(
      's=7%2C8&t=45&view=heat',
    )
  })
})
