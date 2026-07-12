// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Place } from '../lib/onemap'
import { SearchBox } from './SearchBox'

const RAFFLES_PLACE: Place = {
  name: 'Raffles Place MRT',
  address: '5 Raffles Place',
  lat: 1.284,
  lng: 103.851,
}

const CITY_HALL: Place = {
  name: 'City Hall MRT',
  address: '150 North Bridge Road',
  lat: 1.293,
  lng: 103.852,
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('SearchBox', () => {
  it('debounces searches and selects the first current result with Enter', async () => {
    const search = vi.fn().mockResolvedValue([RAFFLES_PLACE])
    const onSelect = vi.fn()
    render(
      <SearchBox
        search={search}
        onSelect={onSelect}
        onLocate={vi.fn()}
        onOpenAbout={vi.fn()}
      />,
    )
    const input = screen.getByRole('searchbox') as HTMLInputElement

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'raf' } })
    await act(async () => {
      vi.advanceTimersByTime(299)
    })
    expect(search).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(1)
      await Promise.resolve()
    })
    expect(search).toHaveBeenCalledOnce()
    expect(search.mock.calls[0][0]).toBe('raf')
    expect(screen.getByText('Raffles Place MRT')).toBeTruthy()

    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith(RAFFLES_PLACE.lat, RAFFLES_PLACE.lng)
    expect(input.value).toBe('')
    expect(screen.queryByText('Raffles Place MRT')).toBeNull()
  })

  it('aborts an obsolete request and never shows its late result', async () => {
    const resolvers = new Map<string, (places: Place[]) => void>()
    const search = vi.fn(
      (query: string, _signal: AbortSignal) =>
        new Promise<Place[]>((resolve) => {
          resolvers.set(query, resolve)
        }),
    )
    render(
      <SearchBox
        search={search}
        onSelect={vi.fn()}
        onLocate={vi.fn()}
        onOpenAbout={vi.fn()}
      />,
    )
    const input = screen.getByRole('searchbox') as HTMLInputElement

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'raf' } })
    await act(async () => {
      vi.advanceTimersByTime(300)
    })
    const firstSignal = search.mock.calls[0][1] as AbortSignal

    fireEvent.change(input, { target: { value: 'city' } })
    expect(firstSignal.aborted).toBe(true)
    await act(async () => {
      vi.advanceTimersByTime(300)
      resolvers.get('city')?.([CITY_HALL])
      await Promise.resolve()
    })
    expect(screen.getByText('City Hall MRT')).toBeTruthy()

    await act(async () => {
      resolvers.get('raf')?.([RAFFLES_PLACE])
      await Promise.resolve()
    })
    expect(screen.queryByText('Raffles Place MRT')).toBeNull()
    expect(screen.getByText('City Hall MRT')).toBeTruthy()

    fireEvent.pointerDown(document.body)
    expect(screen.queryByText('City Hall MRT')).toBeNull()
    fireEvent.focus(input)
    expect(screen.getByText('City Hall MRT')).toBeTruthy()
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(input.value).toBe('')
    expect(screen.queryByText('City Hall MRT')).toBeNull()
  })

  it('uses a compact search hint and opens About without discarding the query', () => {
    const onOpenAbout = vi.fn()
    render(
      <SearchBox
        search={vi.fn()}
        onSelect={vi.fn()}
        onLocate={vi.fn()}
        onOpenAbout={onOpenAbout}
      />,
    )

    const input = screen.getByRole('searchbox') as HTMLInputElement
    expect(input.placeholder).toBe('Search address')
    expect(input.getAttribute('aria-label')).toBe('Search an address or postal code')

    fireEvent.change(input, { target: { value: 'Cantonment' } })
    const about = screen.getByRole('button', { name: 'About this map' })
    expect(about.getAttribute('aria-haspopup')).toBe('dialog')
    expect(about.getAttribute('aria-controls')).toBe('about-dialog')

    fireEvent.click(about)

    expect(input.value).toBe('Cantonment')
    expect(onOpenAbout).toHaveBeenCalledOnce()
  })
})
