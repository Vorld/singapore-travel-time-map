import { describe, expect, it } from 'vitest'
import { advancedOptionsReducer, DEFAULT_ADVANCED_OPTIONS } from './advancedOptions'

describe('advancedOptionsReducer', () => {
  it('updates each preview setting independently', () => {
    const interval = advancedOptionsReducer(DEFAULT_ADVANCED_OPTIONS, {
      type: 'intervalChanged',
      intervalMinutes: 5,
    })
    const selection = advancedOptionsReducer(interval, {
      type: 'selectionModeChanged',
      selectionMode: 'between',
    })
    const scale = advancedOptionsReducer(selection, {
      type: 'scaleMaximumChanged',
      scaleMaximumMinutes: 150,
    })
    const percentage = advancedOptionsReducer(scale, {
      type: 'areaPercentageVisibilityChanged',
      visible: true,
    })

    expect(percentage).toEqual({
      intervalMinutes: 5,
      scaleMaximumMinutes: 150,
      selectionMode: 'between',
      minimumMinutes: 15,
      showAreaPercentage: true,
    })
  })

  it('remembers the lower range bound independently', () => {
    const next = advancedOptionsReducer(DEFAULT_ADVANCED_OPTIONS, {
      type: 'minimumMinutesChanged',
      minimumMinutes: 30,
    })

    expect(next.minimumMinutes).toBe(30)
    expect(next.selectionMode).toBe('within')
  })

  it('does not mutate the previous value', () => {
    const next = advancedOptionsReducer(DEFAULT_ADVANCED_OPTIONS, {
      type: 'intervalChanged',
      intervalMinutes: 1,
    })

    expect(next).not.toBe(DEFAULT_ADVANCED_OPTIONS)
    expect(DEFAULT_ADVANCED_OPTIONS.intervalMinutes).toBe(15)
  })
})
