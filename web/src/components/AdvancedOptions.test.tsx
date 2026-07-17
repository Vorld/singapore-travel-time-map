// @vitest-environment jsdom

import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  advancedOptionsReducer,
  DEFAULT_ADVANCED_OPTIONS,
  type AdvancedOptionsValue,
} from '../lib/advancedOptions'
import { AdvancedOptions } from './AdvancedOptions'

const DESKTOP_QUERY = '(min-width: 64rem)'

type MediaQueryListener = (event: MediaQueryListEvent) => void

function installMatchMedia(initialDesktop: boolean, reducedMotion = true) {
  let desktop = initialDesktop
  const listeners = new Set<MediaQueryListener>()
  const desktopQuery = {
    get matches() {
      return desktop
    },
    media: DESKTOP_QUERY,
    onchange: null,
    addEventListener: vi.fn((type: string, listener: MediaQueryListener) => {
      if (type === 'change') listeners.add(listener)
    }),
    removeEventListener: vi.fn((type: string, listener: MediaQueryListener) => {
      if (type === 'change') listeners.delete(listener)
    }),
    addListener: vi.fn((listener: MediaQueryListener) => listeners.add(listener)),
    removeListener: vi.fn((listener: MediaQueryListener) => listeners.delete(listener)),
    dispatchEvent: vi.fn(() => true),
  } as unknown as MediaQueryList

  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => {
      if (query === DESKTOP_QUERY) return desktopQuery
      return {
        matches: query === '(prefers-reduced-motion: reduce)' && reducedMotion,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
      } as unknown as MediaQueryList
    }),
  )

  return {
    setDesktop(nextDesktop: boolean) {
      desktop = nextDesktop
      const event = { matches: desktop, media: DESKTOP_QUERY } as MediaQueryListEvent
      act(() => listeners.forEach((listener) => listener(event)))
    },
  }
}

function Harness({
  onOutsideAction,
  disabled = false,
}: {
  onOutsideAction?: () => void
  disabled?: boolean
}) {
  const [value, setValue] = useState<AdvancedOptionsValue>(DEFAULT_ADVANCED_OPTIONS)

  return (
    <>
      <button type="button" onClick={onOutsideAction}>
        Map action
      </button>
      <AdvancedOptions
        value={value}
        disabled={disabled}
        onAction={(action) => setValue((current) => advancedOptionsReducer(current, action))}
      >
        <input type="range" aria-label="Test time slider" data-testid="time-track" />
      </AdvancedOptions>
    </>
  )
}

function getSliderDock() {
  const dock = document.querySelector<HTMLElement>('.slider-dock')
  if (!dock) throw new Error('Slider dock was not rendered')
  return dock
}

function getMobileCard() {
  const card = document.querySelector<HTMLElement>('.advanced-options-mobile-card')
  if (!card) throw new Error('Advanced options card was not rendered')
  return card
}

async function openMobile() {
  const trigger = screen.getByRole('button', { name: 'Open advanced options' })
  trigger.focus()
  fireEvent.click(trigger)
  const card = getMobileCard()
  await waitFor(() => {
    expect(card.getAttribute('aria-hidden')).toBe('false')
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close advanced options' }),
    )
  })
  return { card, trigger }
}

function dragHandleOpen(handle: HTMLElement, pointerId: number) {
  fireEvent.pointerDown(handle, {
    pointerId,
    isPrimary: true,
    clientX: 20,
    clientY: 300,
  })
  fireEvent.pointerMove(handle, { pointerId, clientX: 22, clientY: 240 })
  fireEvent.pointerMove(handle, { pointerId, clientX: 22, clientY: 180 })
  fireEvent.pointerUp(handle, { pointerId, clientX: 22, clientY: 180 })
}

function dragHeaderClosed(header: HTMLElement, pointerId: number) {
  fireEvent.pointerDown(header, {
    pointerId,
    isPrimary: true,
    clientX: 20,
    clientY: 60,
  })
  fireEvent.pointerMove(header, { pointerId, clientX: 24, clientY: 140 })
  fireEvent.pointerUp(header, { pointerId, clientX: 24, clientY: 140 })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AdvancedOptions', () => {
  it('opens the mobile card by tap and restores trigger focus after closing', async () => {
    installMatchMedia(false)
    render(<Harness />)

    const card = getMobileCard()
    const trigger = screen.getByRole('button', { name: 'Open advanced options' })
    expect(card.parentElement?.classList.contains('advanced-card-stage')).toBe(true)
    expect(document.querySelector('.advanced-card-peek')).toBeNull()
    expect(card.getAttribute('aria-hidden')).toBe('true')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    trigger.focus()
    fireEvent.click(trigger)
    const close = await screen.findByRole('button', { name: 'Close advanced options' })
    await waitFor(() => {
      expect(card.getAttribute('aria-hidden')).toBe('false')
      expect(document.activeElement).toBe(close)
    })

    fireEvent.click(close)
    await waitFor(() => {
      expect(card.getAttribute('aria-hidden')).toBe('true')
      expect(document.activeElement).toBe(trigger)
    })
  })

  it('settles mobile semantics when the transform transition finishes', async () => {
    installMatchMedia(false, false)
    render(<Harness />)

    const card = getMobileCard()
    const trigger = screen.getByRole('button', { name: 'Open advanced options' })
    fireEvent.click(trigger)

    expect(getSliderDock().getAttribute('data-sheet-phase')).toBe('settling-open')
    expect(card.getAttribute('aria-hidden')).toBe('true')
    fireEvent.transitionEnd(card, { propertyName: 'transform' })
    await waitFor(() => expect(card.getAttribute('aria-hidden')).toBe('false'))

    fireEvent.click(screen.getByRole('button', { name: 'Close advanced options' }))
    expect(getSliderDock().getAttribute('data-sheet-phase')).toBe('settling-closed')
    expect(card.getAttribute('aria-hidden')).toBe('false')
    fireEvent.transitionEnd(card, { propertyName: 'transform' })
    await waitFor(() => expect(card.getAttribute('aria-hidden')).toBe('true'))
  })

  it('tracks vertical drags while opening and closing the mobile card', async () => {
    installMatchMedia(false, false)
    render(<Harness />)

    const card = getMobileCard()
    const trigger = screen.getByRole('button', { name: 'Open advanced options' })
    const dock = getSliderDock()
    dragHandleOpen(trigger, 1)
    expect(dock.style.getPropertyValue('--stack-progress')).not.toBe('0')
    const close = await screen.findByRole('button', { name: 'Close advanced options' })
    await waitFor(() => expect(document.activeElement).toBe(close))

    const header = card.querySelector<HTMLElement>('.advanced-options-swipe-header')
    if (!header) throw new Error('Mobile swipe header was not rendered')
    dragHeaderClosed(header, 2)
    await waitFor(() => {
      expect(card.getAttribute('aria-hidden')).toBe('true')
      expect(document.activeElement).toBe(trigger)
    })

    dragHandleOpen(trigger, 3)
    await waitFor(() => {
      expect(card.getAttribute('aria-hidden')).toBe('false')
      expect(document.activeElement).toBe(close)
    })

    dragHeaderClosed(header, 4)
    await waitFor(() => {
      expect(card.getAttribute('aria-hidden')).toBe('true')
      expect(document.activeElement).toBe(trigger)
    })
  })

  it('keeps the planted slider available while the mobile card is open', async () => {
    installMatchMedia(false)
    render(<Harness />)

    const { trigger } = await openMobile()
    const sliderCard = document.querySelector<HTMLElement>('.slider-front-card')
    expect(sliderCard?.hasAttribute('inert')).toBe(false)
    expect(sliderCard?.getAttribute('aria-hidden')).not.toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Close advanced options' }))
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('leaves horizontal and interactive-control drags on the dock to the slider', () => {
    installMatchMedia(false)
    render(<Harness />)

    const card = getMobileCard()
    const dock = getSliderDock()

    fireEvent.pointerDown(dock, {
      pointerId: 1,
      isPrimary: true,
      clientX: 100,
      clientY: 300,
    })
    fireEvent.pointerMove(dock, { pointerId: 2, clientX: 100, clientY: 200 })
    expect(dock.style.getPropertyValue('--stack-progress')).toBe('')
    fireEvent.pointerCancel(dock, { pointerId: 1 })

    // Horizontal intent: the axis lock stands down and never opens the sheet.
    fireEvent.pointerDown(dock, {
      pointerId: 3,
      isPrimary: true,
      clientX: 100,
      clientY: 300,
    })
    fireEvent.pointerMove(dock, { pointerId: 3, clientX: 180, clientY: 296 })
    fireEvent.pointerMove(dock, { pointerId: 3, clientX: 180, clientY: 200 })
    fireEvent.pointerUp(dock, { pointerId: 3, clientX: 180, clientY: 200 })
    expect(card.getAttribute('aria-hidden')).toBe('true')

    // Touches starting on an interactive control belong to that control outright.
    const track = screen.getByTestId('time-track')
    fireEvent.pointerDown(track, {
      pointerId: 4,
      isPrimary: true,
      clientX: 100,
      clientY: 300,
    })
    fireEvent.pointerMove(dock, { pointerId: 4, clientX: 100, clientY: 180 })
    fireEvent.pointerUp(dock, { pointerId: 4, clientX: 100, clientY: 180 })
    expect(card.getAttribute('aria-hidden')).toBe('true')
  })

  it('keeps the mobile card non-modal and closes it with Escape', async () => {
    installMatchMedia(false)
    const onOutsideAction = vi.fn()
    render(<Harness onOutsideAction={onOutsideAction} />)

    const { card } = await openMobile()
    expect(card.getAttribute('aria-modal')).toBe('false')

    fireEvent.click(screen.getByRole('button', { name: 'Map action' }))
    expect(onOutsideAction).toHaveBeenCalledOnce()
    expect(card.getAttribute('aria-hidden')).toBe('false')

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(card.getAttribute('aria-hidden')).toBe('true'))
  })

  it('keeps the desktop drawer non-modal and closes it with Escape', async () => {
    installMatchMedia(true)
    const onOutsideAction = vi.fn()
    render(<Harness onOutsideAction={onOutsideAction} />)

    const trigger = screen.getByRole('button', { name: 'Advanced' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('dialog', { name: 'Advanced options' })).toBeNull()

    trigger.focus()
    fireEvent.click(trigger)
    const drawer = screen.getByRole('dialog', { name: 'Advanced options' })
    expect(drawer.getAttribute('aria-modal')).toBe('false')
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close advanced options' }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Map action' }))
    expect(onOutsideAction).toHaveBeenCalledOnce()
    expect(screen.getByRole('dialog', { name: 'Advanced options' })).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Advanced options' })).toBeNull()
    })
    expect(document.activeElement).toBe(trigger)
  })

  it('updates controlled options and preserves them across close and reopen', () => {
    installMatchMedia(true)
    render(<Harness />)

    const trigger = screen.getByRole('button', { name: 'Advanced' })
    fireEvent.click(trigger)

    expect(screen.getByRole<HTMLInputElement>('radio', { name: '15 min' }).checked).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '90 min' }).checked).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Within' }).checked).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('switch', { name: 'Show area percentage' }).checked).toBe(
      false,
    )
    expect(screen.getByText('Show how much of Singapore is shaded.')).toBeTruthy()
    expect(
      screen.queryByLabelText('Reachable area percentage unavailable'),
    ).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: '5 min' }))
    fireEvent.click(screen.getByRole('radio', { name: '150 min' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Between' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Show area percentage' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close advanced options' }))
    fireEvent.click(trigger)

    expect(screen.getByRole<HTMLInputElement>('radio', { name: '5 min' }).checked).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '150 min' }).checked).toBe(
      true,
    )
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Between' }).checked).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('switch', { name: 'Show area percentage' }).checked).toBe(
      true,
    )
  })

  it('explains and disables boundary controls in Heatmap mode', () => {
    installMatchMedia(true)
    render(<Harness disabled />)

    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }))

    expect(
      screen.getByText(
        'These options apply to Boundary Mode. Return to Boundary Mode to edit them.',
      ),
    ).toBeTruthy()
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Between' }).disabled).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '150 min' }).disabled).toBe(true)
    expect(
      screen.getByRole<HTMLInputElement>('switch', { name: 'Show area percentage' }).disabled,
    ).toBe(true)
  })

  it('closes at the responsive breakpoint and preserves selections', async () => {
    const media = installMatchMedia(false)
    render(<Harness />)

    const { card } = await openMobile()
    fireEvent.click(screen.getByRole('radio', { name: '1 min' }))
    media.setDesktop(true)

    await waitFor(() => expect(document.body.contains(card)).toBe(false))
    const desktopTrigger = screen.getByRole('button', { name: 'Advanced' })
    expect(desktopTrigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(desktopTrigger)

    fireEvent.click(desktopTrigger)
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '1 min' }).checked).toBe(true)
  })
})
