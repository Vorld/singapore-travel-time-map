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
      intervalMinutes: 15,
      scaleMaximumMinutes: 90,
      selectionMode: 'within',
      minimumMinutes: 15,
      showAreaPercentage: false,
      view: 'heatmap',
    })
  })

  it('keeps old lat/lng/t links readable', () => {
    expect(parseUrlState('?lat=1.3&lng=103.8&t=30')).toEqual({
      cellIds: [],
      point: { lat: 1.3, lng: 103.8 },
      minutes: 30,
      intervalMinutes: 15,
      scaleMaximumMinutes: 90,
      selectionMode: 'within',
      minimumMinutes: 15,
      showAreaPercentage: false,
      view: 'reach',
    })
  })

  it('falls back to the default time for missing, empty, or invalid minutes', () => {
    expect(parseUrlState('?s=9&t=22')?.minutes).toBe(45)
    expect(parseUrlState('?s=9&step=1')?.minutes).toBe(45)
    expect(parseUrlState('?s=9&t=&step=5')?.minutes).toBe(45)
  })

  it('parses fine-grained intervals with true-zero minimums', () => {
    expect(parseUrlState('?s=9&t=47&step=1')).toMatchObject({
      minutes: 47,
      intervalMinutes: 1,
      minimumMinutes: 0,
      selectionMode: 'within',
    })
    expect(parseUrlState('?s=9&t=0&step=5')).toMatchObject({
      minutes: 0,
      intervalMinutes: 5,
      minimumMinutes: 0,
    })
  })

  it('parses the extended scale before validating its bounds', () => {
    expect(parseUrlState('?s=9&t=150&range=150')).toMatchObject({
      minutes: 150,
      intervalMinutes: 15,
      scaleMaximumMinutes: 150,
      minimumMinutes: 15,
    })
    expect(
      parseUrlState('?s=9&t=150&from=120&step=5&range=150&view=heat'),
    ).toMatchObject({
      minutes: 150,
      intervalMinutes: 5,
      scaleMaximumMinutes: 150,
      selectionMode: 'between',
      minimumMinutes: 120,
      view: 'heatmap',
    })
    expect(parseUrlState('?s=9&t=150')?.minutes).toBe(45)
    expect(parseUrlState('?s=9&t=150&range=120')).toMatchObject({
      minutes: 45,
      scaleMaximumMinutes: 90,
    })
  })

  it('uses the legacy grid for invalid intervals and rejects off-grid bounds', () => {
    expect(parseUrlState('?s=9&t=47&step=3')).toMatchObject({
      minutes: 45,
      intervalMinutes: 15,
    })
    expect(parseUrlState('?s=9&t=47&from=7&step=5')).toMatchObject({
      minutes: 45,
      selectionMode: 'within',
      minimumMinutes: 0,
    })
  })

  it('restores Between mode only from a valid lower bound', () => {
    expect(parseUrlState('?s=9&t=75&from=30')).toMatchObject({
      minutes: 75,
      selectionMode: 'between',
      minimumMinutes: 30,
    })
    expect(parseUrlState('?s=9&t=30&from=30')).toMatchObject({
      selectionMode: 'within',
      minimumMinutes: 15,
    })
    expect(parseUrlState('?s=9&t=30&from=22')).toMatchObject({
      selectionMode: 'within',
      minimumMinutes: 15,
    })
    expect(parseUrlState('?s=9&t=5&from=0&step=5')).toMatchObject({
      minutes: 5,
      selectionMode: 'between',
      minimumMinutes: 0,
    })
    expect(parseUrlState('?s=9&t=5&from=&step=5')).toMatchObject({
      selectionMode: 'within',
      minimumMinutes: 0,
    })
  })

  it('caps starts at four', () => {
    expect(parseUrlState('?s=1,2,3,4,5')?.cellIds).toEqual([1, 2, 3, 4])
  })

  it('restores only the canonical area-percentage flag', () => {
    expect(parseUrlState('?s=9&t=45&area=1')?.showAreaPercentage).toBe(true)
    expect(parseUrlState('?s=9&t=45&area=true')?.showAreaPercentage).toBe(false)
  })
})

describe('serializeUrlState', () => {
  const within = (maximumMinutes: number) => ({
    mode: 'within' as const,
    minimumMinutes: 15,
    maximumMinutes,
  })

  it('omits URL state before any start exists', () => {
    expect(serializeUrlState([], within(45), 15, 90, false, 'reach')).toBe('')
  })

  it('serializes starts in numbering order', () => {
    expect(
      serializeUrlState(
        [{ cellId: 7 }, { cellId: 3 }],
        within(75),
        15,
        90,
        false,
        'reach',
      ),
    ).toBe('s=7%2C3&t=75')
  })

  it('preserves single-start heatmap view', () => {
    expect(serializeUrlState([{ cellId: 7 }], within(45), 15, 90, false, 'heatmap')).toBe(
      's=7&t=45&view=heat',
    )
  })

  it('preserves multi-start heatmap view', () => {
    expect(
      serializeUrlState(
        [{ cellId: 7 }, { cellId: 8 }],
        within(45),
        15,
        90,
        false,
        'heatmap',
      ),
    ).toBe('s=7%2C8&t=45&view=heat')
  })

  it('serializes the lower bound in Between mode, including Heatmap links', () => {
    expect(
      serializeUrlState(
        [{ cellId: 7 }],
        { mode: 'between', minimumMinutes: 30, maximumMinutes: 75 },
        15,
        90,
        false,
        'heatmap',
      ),
    ).toBe('s=7&t=75&from=30&view=heat')
  })

  it('serializes non-default intervals in Boundary and Heatmap modes', () => {
    expect(serializeUrlState([{ cellId: 7 }], within(47), 1, 90, false, 'reach')).toBe(
      's=7&t=47&step=1',
    )
    expect(
      serializeUrlState(
        [{ cellId: 7 }],
        { mode: 'between', minimumMinutes: 5, maximumMinutes: 50 },
        5,
        90,
        false,
        'heatmap',
      ),
    ).toBe('s=7&t=50&from=5&step=5&view=heat')
  })

  it('serializes true-zero fine selections', () => {
    expect(serializeUrlState([{ cellId: 7 }], within(0), 1, 90, false, 'reach')).toBe(
      's=7&t=0&step=1',
    )
    expect(
      serializeUrlState(
        [{ cellId: 7 }],
        { mode: 'between', minimumMinutes: 0, maximumMinutes: 5 },
        5,
        90,
        false,
        'reach',
      ),
    ).toBe('s=7&t=5&from=0&step=5')
  })

  it('serializes area-percentage visibility in Boundary and Heatmap modes', () => {
    expect(serializeUrlState([{ cellId: 7 }], within(45), 15, 90, true, 'reach')).toBe(
      's=7&t=45&area=1',
    )
    expect(serializeUrlState([{ cellId: 7 }], within(45), 15, 90, true, 'heatmap')).toBe(
      's=7&t=45&area=1&view=heat',
    )
  })

  it('serializes the extended scale in Boundary and Heatmap modes', () => {
    expect(
      serializeUrlState([{ cellId: 7 }], within(150), 15, 150, false, 'reach'),
    ).toBe('s=7&t=150&range=150')
    expect(
      serializeUrlState(
        [{ cellId: 7 }],
        { mode: 'between', minimumMinutes: 120, maximumMinutes: 150 },
        5,
        150,
        true,
        'heatmap',
      ),
    ).toBe('s=7&t=150&from=120&step=5&range=150&area=1&view=heat')
  })
})
