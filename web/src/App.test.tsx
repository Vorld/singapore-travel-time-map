// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Meta } from './lib/data'

const { fetchMetaMock, fetchOriginMock, mapViewPropsMock, searchPlacesMock } = vi.hoisted(() => ({
  fetchMetaMock: vi.fn(),
  fetchOriginMock: vi.fn(),
  mapViewPropsMock: vi.fn(),
  searchPlacesMock: vi.fn(),
}))

vi.mock('./lib/data', () => ({
  UNREACHABLE: 255,
  fetchMeta: fetchMetaMock,
  fetchOrigin: fetchOriginMock,
}))

vi.mock('./lib/onemap', () => ({ searchPlaces: searchPlacesMock }))

vi.mock('./components/MapView', () => ({
  MapView: (props: {
    areaColor: string
    boundary: unknown
    heatmap: unknown
    frontier: unknown
    starts: unknown
    onMapClick: (lat: number, lng: number) => void
  }) => {
    mapViewPropsMock(props)
    return (
      <div data-testid="map-view" data-area-color={props.areaColor}>
        <button
          type="button"
          aria-label="Test map"
          onClick={() => props.onMapClick(1.25, 103.65)}
        >
          Map
        </button>
        <button
          type="button"
          aria-label="Test map east"
          onClick={() => props.onMapClick(1.25, 103.75)}
        >
          Map east
        </button>
      </div>
    )
  },
}))

import App from './App'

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

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((complete) => {
    resolve = complete
  })
  return { promise, resolve }
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  fetchMetaMock.mockReset()
  fetchOriginMock.mockReset()
  mapViewPropsMock.mockReset()
  searchPlacesMock.mockReset()
  fetchMetaMock.mockResolvedValue(META)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('App bootstrap', () => {
  it('shows the empty state without loading an origin when the URL has no map state', async () => {
    render(<App />)

    await screen.findByRole('button', { name: 'Test map' })
    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.getByText('How far can you go?')).toBeTruthy()
    expect(fetchMetaMock).toHaveBeenCalledOnce()
    expect(fetchOriginMock).not.toHaveBeenCalled()
    expect(window.location.search).toBe('')
  })

  it('shows a useful error when metadata cannot be loaded', async () => {
    fetchMetaMock.mockRejectedValueOnce(new Error('network down'))

    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(
      "We couldn't load the map just now. Check your connection and try again.",
    )
    expect(fetchOriginMock).not.toHaveBeenCalled()
  })

  it('hydrates a start, travel time, and heatmap view from the URL', async () => {
    window.history.replaceState(null, '', '/?s=1&t=60&view=heat')
    fetchOriginMock.mockResolvedValueOnce(new Uint8Array([15, 0, 30, 255]))

    render(<App />)

    await screen.findByRole('button', { name: 'Start 1, selected' })

    expect(fetchOriginMock).toHaveBeenCalledWith(1, 4)
    expect(screen.getByText('60')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Heatmap' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(window.location.search).toBe('?s=1&t=60&view=heat')
  })

  it('keeps a multi-start heatmap active without showing the boundary no-overlap notice', async () => {
    window.history.replaceState(null, '', '/?s=0,1&t=15&view=heat')
    fetchOriginMock
      .mockResolvedValueOnce(new Uint8Array([0, 30, 30, 255]))
      .mockResolvedValueOnce(new Uint8Array([30, 0, 30, 255]))

    render(<App />)

    await screen.findByRole('button', { name: 'Start 2' })

    const heatmapToggle = screen.getByRole('button', { name: 'Heatmap' })
    expect(heatmapToggle.getAttribute('aria-pressed')).toBe('true')
    expect(heatmapToggle.hasAttribute('disabled')).toBe(false)
    expect(screen.getByText('Longest travel time')).toBeTruthy()
    expect(screen.queryByText(/Nowhere is within/)).toBeNull()
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0%2C1&t=15&view=heat'),
    )
  })

  it('opens and closes About without changing the current map state', async () => {
    window.history.replaceState(null, '', '/?s=1&t=60&view=heat')
    fetchOriginMock.mockResolvedValueOnce(new Uint8Array([15, 0, 30, 255]))

    render(<App />)

    await screen.findByRole('button', { name: 'Start 1, selected' })
    const aboutTrigger = screen.getByRole('button', { name: 'About this map' })
    aboutTrigger.focus()
    fireEvent.click(aboutTrigger)

    const dialog = document.querySelector<HTMLDialogElement>('#about-dialog')
    if (!dialog) throw new Error('About dialog was not rendered')
    await waitFor(() => expect(dialog.open).toBe(true))
    expect(window.location.search).toBe('?s=1&t=60&view=heat')

    const close = dialog.querySelector<HTMLButtonElement>('.about-close')
    if (!close) throw new Error('About dialog close button was not rendered')
    fireEvent.click(close)
    await waitFor(() => {
      expect(dialog.open).toBe(false)
    })

    expect(screen.getByRole('button', { name: 'Start 1, selected' })).toBeTruthy()
    expect(screen.getByText('60')).toBeTruthy()
    expect(window.location.search).toBe('?s=1&t=60&view=heat')
    expect(document.activeElement).toBe(aboutTrigger)
  })
})

describe('App selection', () => {
  it('extends only the slider maximum and preserves it through Heatmap', async () => {
    window.history.replaceState(null, '', '/?s=0&t=90')
    fetchOriginMock.mockResolvedValueOnce(new Uint8Array([0, 90, 120, 150]))

    render(<App />)

    await screen.findByRole('button', { name: 'Start 1, selected' })
    const initialSlider = screen.getByRole<HTMLInputElement>('slider', {
      name: 'Travel time',
    })
    expect(initialSlider.min).toBe('15')
    expect(initialSlider.max).toBe('90')

    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }))
    fireEvent.click(screen.getByRole('radio', { name: '150 min' }))

    const extendedSlider = screen.getByRole<HTMLInputElement>('slider', {
      name: 'Travel time',
    })
    expect(extendedSlider.min).toBe('15')
    expect(extendedSlider.max).toBe('150')
    expect(extendedSlider.value).toBe('90')
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=90&range=150'),
    )

    fireEvent.change(extendedSlider, { target: { value: '150' } })
    expect(
      screen.getByRole('slider', { name: 'Travel time' }).getAttribute('aria-valuetext'),
    ).toBe('within 150 minutes')
    expect(screen.getByTestId('map-view').getAttribute('data-area-color')).toBe(
      '#9d5b25',
    )
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=150&range=150'),
    )

    const heatmapToggle = screen.getByRole('button', { name: 'Heatmap' })
    fireEvent.click(heatmapToggle)
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '150 min' }).disabled).toBe(
      true,
    )
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=150&range=150&view=heat'),
    )

    fireEvent.click(heatmapToggle)
    expect(
      screen.getByRole<HTMLInputElement>('slider', { name: 'Travel time' }).max,
    ).toBe('150')
    fireEvent.click(screen.getByRole('radio', { name: '90 min' }))

    const restoredSlider = screen.getByRole<HTMLInputElement>('slider', {
      name: 'Travel time',
    })
    expect(restoredSlider.max).toBe('90')
    expect(restoredSlider.value).toBe('90')
    await waitFor(() => expect(window.location.search).toBe('?s=0&t=90'))
  })

  it('wires fine intervals through Within and Between without refetching', async () => {
    window.history.replaceState(null, '', '/?s=0&t=60')
    fetchOriginMock.mockResolvedValueOnce(new Uint8Array([0, 15, 30, 255]))

    render(<App />)

    await screen.findByRole('button', { name: 'Start 1, selected' })
    // Let the travel-time settle effect (useAnimatedSelection) commit before
    // snapshotting, so the identity checks compare post-settle geometry.
    await act(async () => {})
    const initialMapProps = mapViewPropsMock.mock.calls.at(-1)![0]
    expect(
      screen.getByRole('slider', { name: 'Travel time' }).getAttribute('aria-valuetext'),
    ).toBe('within 60 minutes')
    expect(window.location.search).toBe('?s=0&t=60')

    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }))
    fireEvent.click(screen.getByRole('radio', { name: '1 min' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Show area percentage' }))

    const previewMapProps = mapViewPropsMock.mock.calls.at(-1)![0]
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=60&step=1&area=1'),
    )
    expect(screen.getByText('75%')).toBeTruthy()
    expect(fetchOriginMock).toHaveBeenCalledOnce()
    expect(previewMapProps.starts).toBe(initialMapProps.starts)
    expect(previewMapProps.boundary).toBe(initialMapProps.boundary)
    expect(previewMapProps.heatmap).toBe(initialMapProps.heatmap)
    expect(previewMapProps.frontier).toBe(initialMapProps.frontier)
    expect(previewMapProps.areaColor).toBe(initialMapProps.areaColor)

    const fineSlider = screen.getByRole('slider', { name: 'Travel time' })
    expect(fineSlider.getAttribute('min')).toBe('0')
    expect(fineSlider.getAttribute('step')).toBe('1')
    fireEvent.change(fineSlider, { target: { value: '0' } })

    expect(screen.getByText('0 min')).toBeTruthy()
    expect(screen.getByText('25%')).toBeTruthy()
    expect(fineSlider.getAttribute('aria-valuetext')).toBe('within 0 minutes')
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=0&step=1&area=1'),
    )

    fireEvent.change(fineSlider, { target: { value: '47' } })

    expect(screen.getByText('47 min')).toBeTruthy()
    expect(
      screen.getByRole('slider', { name: 'Travel time' }).getAttribute('aria-valuetext'),
    ).toBe('within 47 minutes')
    expect(mapViewPropsMock.mock.calls.at(-1)![0].areaColor).not.toBe(
      initialMapProps.areaColor,
    )
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=47&step=1&area=1'),
    )

    fireEvent.click(screen.getByRole('radio', { name: 'Between' }))

    expect(screen.getAllByRole('slider')).toHaveLength(2)
    expect(screen.getByText('15–47 min')).toBeTruthy()
    expect(
      screen.getByRole('slider', { name: 'Minimum travel time' }).getAttribute('aria-valuetext'),
    ).toBe('more than 15 minutes')
    await waitFor(() =>
      expect(window.location.search).toBe(
        '?s=0&t=47&from=15&step=1&area=1',
      ),
    )

    fireEvent.change(screen.getByRole('slider', { name: 'Minimum travel time' }), {
      target: { value: '30' },
    })

    expect(screen.getByText('30–47 min')).toBeTruthy()
    expect(screen.getByText('0%')).toBeTruthy()
    expect(
      screen.getByText(
        'No places are more than 30 min and within 47 min of this start. Try widening the range.',
      ),
    ).toBeTruthy()
    await waitFor(() =>
      expect(window.location.search).toBe(
        '?s=0&t=47&from=30&step=1&area=1',
      ),
    )

    fireEvent.click(screen.getByRole('radio', { name: 'Within' }))
    expect(screen.getAllByRole('slider')).toHaveLength(1)
    expect(screen.queryByText(/No places are more than/)).toBeNull()
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=47&step=1&area=1'),
    )

    fireEvent.click(screen.getByRole('radio', { name: 'Between' }))
    expect(screen.getByText('30–47 min')).toBeTruthy()
    await waitFor(() =>
      expect(window.location.search).toBe(
        '?s=0&t=47&from=30&step=1&area=1',
      ),
    )

    fireEvent.click(screen.getByRole('switch', { name: 'Show area percentage' }))
    expect(
      screen.queryByLabelText(/Estimated shaded area:/),
    ).toBeNull()
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=47&from=30&step=1'),
    )
  })

  it('uses the heatmap accent without losing the selected travel time', async () => {
    window.history.replaceState(null, '', '/?s=0&t=60&area=1')
    fetchOriginMock.mockResolvedValueOnce(new Uint8Array([0, 15, 30, 255]))

    const { container } = render(<App />)

    await screen.findByRole('button', { name: 'Start 1, selected' })
    const app = container.querySelector<HTMLElement>('.app')
    const map = screen.getByTestId('map-view')
    const heatmapToggle = screen.getByRole('button', { name: 'Heatmap' })

    expect(app?.style.getPropertyValue('--accent')).toBe('#005ec4')
    expect(map.getAttribute('data-area-color')).toBe('#005ec4')
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('within 60 minutes')
    expect(screen.getByText('75%')).toBeTruthy()

    fireEvent.click(heatmapToggle)

    expect(app?.classList.contains('heatmap')).toBe(true)
    expect(app?.style.getPropertyValue('--accent')).toBe('var(--heatmap-accent)')
    expect(map.getAttribute('data-area-color')).toBe('#005ec4')
    expect(screen.getByText('60')).toBeTruthy()
    expect(screen.queryByText('75%')).toBeNull()
    await waitFor(() =>
      expect(window.location.search).toBe('?s=0&t=60&area=1&view=heat'),
    )

    fireEvent.click(heatmapToggle)

    expect(app?.classList.contains('heatmap')).toBe(false)
    expect(app?.style.getPropertyValue('--accent')).toBe('#005ec4')
    expect(map.getAttribute('data-area-color')).toBe('#005ec4')
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('within 60 minutes')
    expect(screen.getByText('75%')).toBeTruthy()
    await waitFor(() => expect(window.location.search).toBe('?s=0&t=60&area=1'))
  })

  it('loads a map selection and writes the resulting cell to the URL', async () => {
    fetchOriginMock.mockResolvedValueOnce(new Uint8Array([0, 15, 30, 255]))
    render(<App />)

    await waitFor(() => expect(fetchMetaMock).toHaveBeenCalledOnce())
    await act(async () => {
      await Promise.resolve()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Test map' }))

    await screen.findByRole('button', { name: 'Start 1, selected' })
    expect(fetchOriginMock).toHaveBeenCalledWith(0, 4)
    expect(window.location.search).toBe('?s=0&t=45')
  })

  it('keeps the newest selection when an earlier request finishes last', async () => {
    const firstLoad = deferred<Uint8Array>()
    const secondLoad = deferred<Uint8Array>()
    fetchOriginMock
      .mockImplementationOnce(() => firstLoad.promise)
      .mockImplementationOnce(() => secondLoad.promise)
    render(<App />)

    await waitFor(() => expect(fetchMetaMock).toHaveBeenCalledOnce())
    await act(async () => {
      await Promise.resolve()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Test map' }))
    fireEvent.click(screen.getByRole('button', { name: 'Test map east' }))

    await act(async () => {
      secondLoad.resolve(new Uint8Array([15, 0, 30, 255]))
      await secondLoad.promise
    })
    await screen.findByRole('button', { name: 'Start 1, selected' })
    expect(window.location.search).toBe('?s=1&t=45')

    await act(async () => {
      firstLoad.resolve(new Uint8Array([0, 15, 30, 255]))
      await firstLoad.promise
    })
    expect(window.location.search).toBe('?s=1&t=45')
    expect(fetchOriginMock).toHaveBeenNthCalledWith(1, 0, 4)
    expect(fetchOriginMock).toHaveBeenNthCalledWith(2, 1, 4)
  })

  it('recomputes the shared percentage after removing a start', async () => {
    window.history.replaceState(null, '', '/?s=0,1&t=30&area=1')
    fetchOriginMock
      .mockResolvedValueOnce(new Uint8Array([0, 15, 30, 255]))
      .mockResolvedValueOnce(new Uint8Array([45, 0, 30, 255]))
    render(<App />)

    await screen.findByRole('button', { name: 'Start 1, selected' })
    expect(screen.getByText('50%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start 2' }))
    expect(screen.getByText('50%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove start 2' }))

    expect(screen.getByText('75%')).toBeTruthy()
    await waitFor(() => expect(window.location.search).toBe('?s=0&t=30&area=1'))
    expect(screen.getByRole('button', { name: 'Start 1, selected' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Start 2' })).toBeNull()
  })
})
