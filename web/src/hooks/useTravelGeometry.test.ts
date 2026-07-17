// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Meta } from '../lib/data'
import type { Start } from '../lib/starts'

const { heatmapBandsMock, reachableAreaMock, selectionAreaResultMock } = vi.hoisted(() => ({
  heatmapBandsMock: vi.fn((_grid: unknown, travelTimes: Uint8Array) => ({
    type: 'FeatureCollection' as const,
    features: [],
    travelTimes,
  })),
  reachableAreaMock: vi.fn(
    (_grid: unknown, travelTimes: Uint8Array, threshold: number) => ({
      threshold,
      travelTimes,
    }),
  ),
  selectionAreaResultMock: vi.fn(
    (
      _grid: unknown,
      fields: readonly Uint8Array[],
      selection: { maximumMinutes: number },
    ) => ({
      boundary: { fields, selection },
      matchingCellCount: Math.min(4, Math.floor(selection.maximumMinutes / 15)),
    }),
  ),
}))

vi.mock('../lib/contour', () => ({ reachableArea: reachableAreaMock }))
vi.mock('../lib/heatmap', () => ({ heatmapBands: heatmapBandsMock }))
vi.mock('../lib/timeSelection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/timeSelection')>()),
  travelTimeSelectionAreaResult: selectionAreaResultMock,
}))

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
  vi.clearAllMocks()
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

  const selection = { mode: 'within' as const, minimumMinutes: 15, maximumMinutes: 60 }
  const { result } = renderHook(() =>
    useTravelGeometry(META, [START], selection, 'reach'),
  )

  expect(result.current.boundary).toMatchObject({
    selection: { mode: 'within', maximumMinutes: 0 },
  })
  expect(result.current.areaPercentage).toBe(0)
  expect(nextFrame).toBeTypeOf('function')

  act(() => nextFrame?.(500))

  expect(result.current.boundary).toMatchObject({
    selection: { mode: 'within', maximumMinutes: 60 },
  })
  expect(result.current.areaPercentage).toBe(100)
})

it('builds a multi-start heatmap and frontier from the slowest travel times', () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  const secondStart: Start = {
    lat: 1.35,
    lng: 103.75,
    cellId: 3,
    travelTimes: new Uint8Array([10, 5, 40, 20]),
  }

  const { result } = renderHook(() =>
    useTravelGeometry(
      META,
      [START, secondStart],
      { mode: 'between', minimumMinutes: 15, maximumMinutes: 60 },
      'heatmap',
    ),
  )

  expect(result.current.heatmapRequested).toBe(true)
  expect(Array.from(heatmapBandsMock.mock.calls.at(-1)![1])).toEqual([10, 15, 40, 255])

  const frontierCall = reachableAreaMock.mock.calls.find((call) => call[2] === 254)
  expect(frontierCall).toBeDefined()
  expect(Array.from(frontierCall![1])).toEqual([10, 15, 40, 255])
  expect(result.current.frontier).toMatchObject({ threshold: 254 })

  expect(result.current.selectionHasMatches).toBe(true)
  expect(selectionAreaResultMock.mock.calls.at(-1)?.[1]).toEqual([
    START.travelTimes,
    secondStart.travelTimes,
  ])
  expect(result.current.areaPercentage).toBe(100)
})

it('returns no boundary percentage before a start is available', () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))

  const { result } = renderHook(() =>
    useTravelGeometry(
      META,
      [],
      { mode: 'within', minimumMinutes: 15, maximumMinutes: 45 },
      'reach',
    ),
  )

  expect(result.current.boundary).toBeNull()
  expect(result.current.areaPercentage).toBeNull()
})
