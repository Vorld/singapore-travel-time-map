// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Meta } from '../lib/data'
import type { Start } from '../lib/starts'

const { reachableAreaMock } = vi.hoisted(() => ({
  reachableAreaMock: vi.fn(
    (_grid: unknown, _travelTimes: unknown, threshold: number) => ({ threshold }),
  ),
}))

vi.mock('../lib/contour', () => ({ reachableArea: reachableAreaMock }))

import { useTravelGeometry } from './useTravelGeometry'

const META: Meta = {
  version: 1,
  generatedAt: '2026-01-01T00:00:00Z',
  grid: {
    minLat: 1.2,
    minLng: 103.6,
    maxLat: 1.4,
    maxLng: 103.8,
    rows: 2,
    cols: 2,
    cellSizeMeters: 1000,
  },
  validCells: new Uint8Array([0xf0]),
  params: {},
}

const START: Start = {
  lat: 1.25,
  lng: 103.65,
  cellId: 0,
  travelTimes: new Uint8Array([0, 15, 30, 255]),
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('animates a newly loaded field from zero to the selected minutes', () => {
  let nextFrame: FrameRequestCallback | undefined
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      nextFrame = callback
      return 1
    }),
  )
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.spyOn(performance, 'now').mockReturnValue(100)

  const { result } = renderHook(() => useTravelGeometry(META, [START], 60, 'reach'))

  expect(result.current.boundary).toEqual({ threshold: 0 })
  expect(nextFrame).toBeTypeOf('function')

  act(() => nextFrame?.(450))

  expect(result.current.boundary).toEqual({ threshold: 60 })
})
