import { describe, expect, it } from 'vitest'
import { appReducer, INITIAL_APP_STATE, type AppState } from './appState'
import type { Start } from './starts'

function makeStart(cellId: number): Start {
  return {
    lat: 1.2 + cellId / 100,
    lng: 103.6 + cellId / 100,
    cellId,
    travelTimes: new Uint8Array([cellId, 15, 30, 255]),
  }
}

function stateWithStarts(...starts: Start[]): AppState {
  return {
    ...INITIAL_APP_STATE,
    starts,
    focusedIndex: starts.length - 1,
    status: starts.length === 0 ? 'idle' : 'ready',
  }
}

describe('appReducer bootstrap', () => {
  it('starts URL hydration with the requested time and view', () => {
    const state = appReducer(
      { ...INITIAL_APP_STATE, status: 'error', error: 'old error' },
      {
        type: 'bootstrapStarted',
        minutes: 60,
        view: 'heatmap',
        intervalMinutes: 15,
        scaleMaximumMinutes: 90,
        selectionMode: 'within',
        minimumMinutes: 15,
        showAreaPercentage: true,
      },
    )

    expect(state).toMatchObject({
      minutes: 60,
      view: 'heatmap',
      status: 'loading',
      error: '',
      advancedOptions: { showAreaPercentage: true },
    })
  })

  it('finishes with hydrated starts and keeps a valid single-start heatmap', () => {
    const start = makeStart(2)
    const state = appReducer(
      { ...INITIAL_APP_STATE, status: 'loading', view: 'heatmap' },
      { type: 'bootstrapSucceeded', starts: [start] },
    )

    expect(state).toMatchObject({
      starts: [start],
      focusedIndex: 0,
      placingIndex: null,
      loadingStartIndex: null,
      status: 'ready',
      view: 'heatmap',
    })
  })

  it('keeps heatmap view when multiple starts are hydrated', () => {
    const state = appReducer(
      { ...INITIAL_APP_STATE, status: 'loading', view: 'heatmap' },
      { type: 'bootstrapSucceeded', starts: [makeStart(1), makeStart(2)] },
    )

    expect(state.view).toBe('heatmap')
    expect(state.status).toBe('ready')
  })
})

describe('appReducer start loading', () => {
  it('replaces the targeted start after a successful load', () => {
    const original = makeStart(1)
    const replacement = makeStart(3)
    const loading = appReducer(stateWithStarts(original), {
      type: 'startLoadStarted',
      index: 0,
    })
    const loaded = appReducer(loading, {
      type: 'startLoadSucceeded',
      index: 0,
      start: replacement,
    })

    expect(loading.starts).toEqual([original])
    expect(loading).toMatchObject({ loadingStartIndex: 0, status: 'loading', error: '' })
    expect(loaded).toMatchObject({
      starts: [replacement],
      focusedIndex: 0,
      placingIndex: null,
      loadingStartIndex: null,
      status: 'ready',
    })
  })

  it('keeps existing starts when selection fails', () => {
    const original = makeStart(1)
    const loading = appReducer(stateWithStarts(original), {
      type: 'startLoadStarted',
      index: 0,
    })
    const failed = appReducer(loading, {
      type: 'selectionFailed',
      message: 'Try another point',
    })

    expect(failed.starts).toEqual([original])
    expect(failed).toMatchObject({
      placingIndex: null,
      loadingStartIndex: null,
      status: 'error',
      error: 'Try another point',
    })
  })

  it('appends a newly placed start and keeps heatmap mode', () => {
    const first = makeStart(1)
    const second = makeStart(2)
    const state = appReducer(
      { ...stateWithStarts(first), placingIndex: 1, view: 'heatmap' },
      { type: 'startLoadSucceeded', index: 1, start: second },
    )

    expect(state.starts).toEqual([first, second])
    expect(state.focusedIndex).toBe(1)
    expect(state.view).toBe('heatmap')
  })

  it('reports non-selection errors without discarding map state', () => {
    const original = makeStart(1)
    const state = appReducer(stateWithStarts(original), {
      type: 'reportError',
      message: 'Location unavailable',
    })

    expect(state.starts).toEqual([original])
    expect(state.status).toBe('error')
    expect(state.error).toBe('Location unavailable')
  })
})

describe('appReducer start controls', () => {
  it('opens an empty slot for the next start', () => {
    const state = appReducer(
      { ...stateWithStarts(makeStart(1), makeStart(2)), view: 'heatmap' },
      { type: 'addStart' },
    )

    expect(state).toMatchObject({
      focusedIndex: 2,
      placingIndex: 2,
      loadingStartIndex: null,
      status: 'ready',
      view: 'heatmap',
    })
  })

  it('does not open a fifth start slot', () => {
    const state = stateWithStarts(makeStart(1), makeStart(2), makeStart(3), makeStart(4))

    expect(appReducer(state, { type: 'addStart' })).toBe(state)
  })

  it('focuses an existing start and ignores invalid indices', () => {
    const original = stateWithStarts(makeStart(1), makeStart(2))
    const focused = appReducer(original, { type: 'focusStart', index: 0 })

    expect(focused).toMatchObject({ focusedIndex: 0, placingIndex: null, status: 'ready' })
    expect(appReducer(focused, { type: 'focusStart', index: 5 })).toBe(focused)
  })

  it('removes a start and focuses the next surviving position', () => {
    const first = makeStart(1)
    const second = makeStart(2)
    const third = makeStart(3)
    const state = appReducer(
      { ...stateWithStarts(first, second, third), view: 'heatmap' },
      { type: 'removeStart', index: 1 },
    )

    expect(state.starts).toEqual([first, third])
    expect(state.focusedIndex).toBe(1)
    expect(state.status).toBe('ready')
    expect(state.view).toBe('heatmap')
  })

  it('returns to the empty idle state after removing the final start', () => {
    const state = appReducer(stateWithStarts(makeStart(1)), {
      type: 'removeStart',
      index: 0,
    })

    expect(state).toMatchObject({ starts: [], focusedIndex: 0, status: 'idle' })
  })
})

describe('appReducer view controls', () => {
  it('toggles heatmap with multiple starts', () => {
    const heatmap = appReducer(stateWithStarts(makeStart(1), makeStart(2)), {
      type: 'toggleView',
    })
    const reach = appReducer(heatmap, { type: 'toggleView' })

    expect(heatmap.view).toBe('heatmap')
    expect(reach.view).toBe('reach')
  })

  it('applies an interval change without changing starts or view', () => {
    const original = stateWithStarts(makeStart(1))
    const state = appReducer(original, {
      type: 'advancedOptionsChanged',
      action: { type: 'intervalChanged', intervalMinutes: 5 },
    })

    expect(state.advancedOptions).toEqual({
      ...original.advancedOptions,
      intervalMinutes: 5,
    })
    expect(state.starts).toBe(original.starts)
    expect(state.minutes).toBe(original.minutes)
    expect(state.view).toBe(original.view)
  })

  it('extends the slider maximum without changing valid bounds', () => {
    const state = appReducer(INITIAL_APP_STATE, {
      type: 'advancedOptionsChanged',
      action: { type: 'scaleMaximumChanged', scaleMaximumMinutes: 150 },
    })

    expect(state).toMatchObject({
      minutes: 45,
      advancedOptions: {
        intervalMinutes: 15,
        scaleMaximumMinutes: 150,
        minimumMinutes: 15,
      },
    })
  })

  it('clamps an extended Between range when returning to 90 minutes', () => {
    const state = appReducer(
      {
        ...INITIAL_APP_STATE,
        minutes: 150,
        advancedOptions: {
          ...INITIAL_APP_STATE.advancedOptions,
          scaleMaximumMinutes: 150,
          selectionMode: 'between',
          minimumMinutes: 120,
        },
      },
      {
        type: 'advancedOptionsChanged',
        action: { type: 'scaleMaximumChanged', scaleMaximumMinutes: 90 },
      },
    )

    expect(state).toMatchObject({
      minutes: 90,
      advancedOptions: {
        scaleMaximumMinutes: 90,
        selectionMode: 'between',
        minimumMinutes: 75,
      },
    })
  })

  it('allows the selected time to reach the active extended maximum', () => {
    const extended = {
      ...INITIAL_APP_STATE,
      advancedOptions: {
        ...INITIAL_APP_STATE.advancedOptions,
        scaleMaximumMinutes: 150 as const,
      },
    }

    expect(appReducer(extended, { type: 'setMinutes', minutes: 150 }).minutes).toBe(
      150,
    )
  })

  it('preserves valid bounds on a finer interval and clamps to a higher minimum', () => {
    const finer = appReducer(INITIAL_APP_STATE, {
      type: 'advancedOptionsChanged',
      action: { type: 'intervalChanged', intervalMinutes: 1 },
    })
    const clamped = appReducer(
      {
        ...finer,
        minutes: 0,
        advancedOptions: { ...finer.advancedOptions, minimumMinutes: 0 },
      },
      {
        type: 'advancedOptionsChanged',
        action: { type: 'intervalChanged', intervalMinutes: 15 },
      },
    )

    expect(finer).toMatchObject({
      minutes: 45,
      advancedOptions: { intervalMinutes: 1, minimumMinutes: 15 },
    })
    expect(clamped).toMatchObject({
      minutes: 15,
      advancedOptions: { intervalMinutes: 15, minimumMinutes: 15 },
    })
  })

  it('repairs a Between range that collapses on a coarser interval', () => {
    const state = appReducer(
      {
        ...INITIAL_APP_STATE,
        minutes: 7,
        advancedOptions: {
          ...INITIAL_APP_STATE.advancedOptions,
          intervalMinutes: 1,
          selectionMode: 'between',
          minimumMinutes: 6,
        },
      },
      {
        type: 'advancedOptionsChanged',
        action: { type: 'intervalChanged', intervalMinutes: 5 },
      },
    )

    expect(state).toMatchObject({
      minutes: 10,
      advancedOptions: {
        intervalMinutes: 5,
        selectionMode: 'between',
        minimumMinutes: 5,
      },
    })
  })

  it('creates a valid range when Between is selected at the first time stop', () => {
    const state = appReducer(
      { ...INITIAL_APP_STATE, minutes: 15 },
      {
        type: 'advancedOptionsChanged',
        action: { type: 'selectionModeChanged', selectionMode: 'between' },
      },
    )

    expect(state.minutes).toBe(30)
    expect(state.advancedOptions).toMatchObject({
      selectionMode: 'between',
      minimumMinutes: 15,
    })
  })

  it('creates a fine-grained Between range from true zero', () => {
    const state = appReducer(
      {
        ...INITIAL_APP_STATE,
        minutes: 0,
        advancedOptions: {
          ...INITIAL_APP_STATE.advancedOptions,
          intervalMinutes: 5,
          minimumMinutes: 0,
        },
      },
      {
        type: 'advancedOptionsChanged',
        action: { type: 'selectionModeChanged', selectionMode: 'between' },
      },
    )

    expect(state).toMatchObject({
      minutes: 5,
      advancedOptions: {
        intervalMinutes: 5,
        selectionMode: 'between',
        minimumMinutes: 0,
      },
    })
  })

  it('clamps the active range handle and remembers the lower bound in Within mode', () => {
    const between = {
      ...INITIAL_APP_STATE,
      minutes: 60,
      advancedOptions: {
        ...INITIAL_APP_STATE.advancedOptions,
        selectionMode: 'between' as const,
        minimumMinutes: 30,
      },
    }
    const lowerClamped = appReducer(between, {
      type: 'advancedOptionsChanged',
      action: { type: 'minimumMinutesChanged', minimumMinutes: 75 },
    })
    const upperClamped = appReducer(between, { type: 'setMinutes', minutes: 15 })
    const within = appReducer(between, {
      type: 'advancedOptionsChanged',
      action: { type: 'selectionModeChanged', selectionMode: 'within' },
    })
    const restored = appReducer(within, {
      type: 'advancedOptionsChanged',
      action: { type: 'selectionModeChanged', selectionMode: 'between' },
    })

    expect(lowerClamped.advancedOptions.minimumMinutes).toBe(45)
    expect(lowerClamped.minutes).toBe(60)
    expect(upperClamped.advancedOptions.minimumMinutes).toBe(30)
    expect(upperClamped.minutes).toBe(45)
    expect(within).toMatchObject({
      minutes: 60,
      advancedOptions: { selectionMode: 'within', minimumMinutes: 30 },
    })
    expect(restored).toMatchObject({
      minutes: 60,
      advancedOptions: { selectionMode: 'between', minimumMinutes: 30 },
    })
  })

  it('hydrates valid Between-mode bounds', () => {
    const state = appReducer(INITIAL_APP_STATE, {
      type: 'bootstrapStarted',
      minutes: 75,
      view: 'reach',
      intervalMinutes: 15,
      scaleMaximumMinutes: 90,
      selectionMode: 'between',
      minimumMinutes: 30,
      showAreaPercentage: false,
    })

    expect(state).toMatchObject({
      minutes: 75,
      advancedOptions: { selectionMode: 'between', minimumMinutes: 30 },
    })
  })

  it('hydrates fine-grained bounds and interval state', () => {
    const state = appReducer(INITIAL_APP_STATE, {
      type: 'bootstrapStarted',
      minutes: 47,
      view: 'heatmap',
      intervalMinutes: 1,
      scaleMaximumMinutes: 90,
      selectionMode: 'between',
      minimumMinutes: 7,
      showAreaPercentage: false,
    })

    expect(state).toMatchObject({
      minutes: 47,
      view: 'heatmap',
      advancedOptions: {
        intervalMinutes: 1,
        selectionMode: 'between',
        minimumMinutes: 7,
      },
    })
  })

  it('hydrates a shared fine-grained range starting at zero', () => {
    const state = appReducer(INITIAL_APP_STATE, {
      type: 'bootstrapStarted',
      minutes: 5,
      view: 'reach',
      intervalMinutes: 5,
      scaleMaximumMinutes: 90,
      selectionMode: 'between',
      minimumMinutes: 0,
      showAreaPercentage: true,
    })

    expect(state).toMatchObject({
      minutes: 5,
      advancedOptions: {
        intervalMinutes: 5,
        selectionMode: 'between',
        minimumMinutes: 0,
        showAreaPercentage: true,
      },
    })
  })
})
