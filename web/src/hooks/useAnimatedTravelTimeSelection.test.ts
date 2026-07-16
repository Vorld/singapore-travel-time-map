// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TravelTimeSelection } from '../lib/timeSelection'
import { useAnimatedTravelTimeSelection } from './useAnimatedTravelTimeSelection'

const FIELD = new Uint8Array([0, 15, 30, 45])

function within(maximumMinutes: number): TravelTimeSelection {
  return { mode: 'within', minimumMinutes: 15, maximumMinutes }
}

function installAnimationFrame() {
  let now = 100
  let nextId = 1
  const callbacks = new Map<number, FrameRequestCallback>()
  const request = vi.fn((callback: FrameRequestCallback) => {
    const id = nextId++
    callbacks.set(id, callback)
    return id
  })
  const cancel = vi.fn((id: number) => callbacks.delete(id))

  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  vi.spyOn(performance, 'now').mockImplementation(() => now)

  function step(elapsed = 16) {
    now += elapsed
    const pending = Array.from(callbacks.values())
    callbacks.clear()
    act(() => {
      for (const callback of pending) callback(now)
    })
  }

  function settle() {
    for (let frame = 0; callbacks.size > 0 && frame < 100; frame++) step()
    expect(callbacks.size).toBe(0)
  }

  return { cancel, pending: () => callbacks.size, request, settle, step }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useAnimatedTravelTimeSelection', () => {
  it('retains the empty-to-result entrance for a newly loaded field', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    const frames = installAnimationFrame()

    const { result } = renderHook(() =>
      useAnimatedTravelTimeSelection(FIELD, within(60)),
    )

    expect(result.current.maximumMinutes).toBe(0)
    expect(frames.pending()).toBe(1)

    frames.step(80)
    expect(result.current.maximumMinutes).toBeGreaterThan(0)
    expect(result.current.maximumMinutes).toBeLessThan(60)

    frames.settle()
    expect(result.current).toEqual(within(60))
  })

  it('retargets one running animation during rapid fine-grained changes', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    const frames = installAnimationFrame()
    const { result, rerender } = renderHook(
      ({ selection }) => useAnimatedTravelTimeSelection(FIELD, selection),
      { initialProps: { selection: within(45) } },
    )
    frames.settle()
    const requestsBeforeDrag = frames.request.mock.calls.length

    rerender({ selection: within(46) })
    rerender({ selection: within(47) })
    rerender({ selection: within(48) })

    expect(frames.pending()).toBe(1)
    expect(frames.request).toHaveBeenCalledTimes(requestsBeforeDrag + 1)
    expect(frames.cancel).not.toHaveBeenCalled()

    const shownValues: number[] = []
    for (let frame = 0; frame < 3; frame++) {
      frames.step()
      shownValues.push(result.current.maximumMinutes)
    }
    rerender({ selection: within(49) })
    frames.settle()
    shownValues.push(result.current.maximumMinutes)

    expect(shownValues).toEqual([...shownValues].sort((a, b) => a - b))
    expect(Math.max(...shownValues)).toBe(49)
    expect(result.current).toEqual(within(49))
    expect(frames.cancel).not.toHaveBeenCalled()
  })

  it('keeps a 15-minute slider change animated', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    const frames = installAnimationFrame()
    const { result, rerender } = renderHook(
      ({ selection }) => useAnimatedTravelTimeSelection(FIELD, selection),
      { initialProps: { selection: within(45) } },
    )
    frames.settle()

    rerender({ selection: within(60) })

    expect(result.current.maximumMinutes).toBe(45)
    expect(frames.pending()).toBe(1)
    frames.step(80)
    expect(result.current.maximumMinutes).toBeGreaterThan(45)
    expect(result.current.maximumMinutes).toBeLessThan(60)

    frames.settle()
    expect(result.current.maximumMinutes).toBe(60)
  })

  it('commits immediately for reduced motion and mode changes', () => {
    const reducedMotion = { matches: true }
    vi.stubGlobal('matchMedia', vi.fn(() => reducedMotion))
    const frames = installAnimationFrame()
    const { result, rerender } = renderHook(
      ({ selection }) => useAnimatedTravelTimeSelection(FIELD, selection),
      { initialProps: { selection: within(47) as TravelTimeSelection } },
    )

    expect(result.current).toEqual(within(47))
    expect(frames.pending()).toBe(0)

    reducedMotion.matches = false
    rerender({
      selection: {
        mode: 'between',
        minimumMinutes: 7,
        maximumMinutes: 47,
      },
    })

    expect(result.current).toEqual({
      mode: 'between',
      minimumMinutes: 7,
      maximumMinutes: 47,
    })
    expect(frames.pending()).toBe(0)
  })
})
