// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TimeSlider } from './TimeSlider'

afterEach(cleanup)

describe('TimeSlider', () => {
  it('offers a clearly labelled heatmap for multiple starts', () => {
    const onToggleHeatmap = vi.fn()
    render(
      <TimeSlider
        minutes={45}
        onChange={vi.fn()}
        selectionMode="within"
        minimumMinutes={15}
        onMinimumChange={vi.fn()}
        heatmap
        startsCount={2}
        onToggleHeatmap={onToggleHeatmap}
      />,
    )

    const toggle = screen.getByRole('button', { name: 'Heatmap' })
    expect(toggle.hasAttribute('disabled')).toBe(false)
    fireEvent.click(toggle)
    expect(onToggleHeatmap).toHaveBeenCalledOnce()

    expect(screen.getByText('Longest travel time')).toBeTruthy()
    expect(screen.getByText('90+')).toBeTruthy()
    expect(
      screen.getByRole('img', {
        name: 'Longest travel time, 15 to 90+ minutes',
      }),
    ).toBeTruthy()
  })

  it('keeps the ordinary travel-time slider unchanged', () => {
    render(
      <TimeSlider
        minutes={45}
        onChange={vi.fn()}
        selectionMode="within"
        minimumMinutes={15}
        onMinimumChange={vi.fn()}
        heatmap={false}
        startsCount={2}
        onToggleHeatmap={vi.fn()}
      />,
    )

    expect(screen.getByText('Travel time')).toBeTruthy()
    expect(screen.getByText('90')).toBeTruthy()
    expect(screen.queryByText('90+')).toBeNull()
    expect(screen.getByRole('slider', { name: 'Travel time' }).getAttribute('aria-valuetext')).toBe(
      'within 45 minutes',
    )
    const dormantMinimum = document.querySelector<HTMLInputElement>('#time-range-minimum')
    expect(dormantMinimum?.disabled).toBe(true)
    expect(dormantMinimum?.getAttribute('aria-hidden')).toBe('true')
  })

  it('coordinates and reverses the Between-mode presentation transition', () => {
    const commonProps = {
      onChange: vi.fn(),
      onMinimumChange: vi.fn(),
      heatmap: false,
      startsCount: 1,
      onToggleHeatmap: vi.fn(),
    }
    const { container, rerender } = render(
      <TimeSlider
        {...commonProps}
        minutes={60}
        selectionMode="within"
        minimumMinutes={15}
      />,
    )

    rerender(
      <TimeSlider
        {...commonProps}
        minutes={60}
        selectionMode="between"
        minimumMinutes={15}
      />,
    )

    const activeMinimum = screen.getByRole<HTMLInputElement>('slider', {
      name: 'Minimum travel time',
    })
    const forwardValue = container.querySelector<HTMLOutputElement>('.time-value')
    expect(activeMinimum.disabled).toBe(false)
    expect(activeMinimum.getAttribute('aria-hidden')).toBe('false')
    expect(forwardValue?.dataset.motionDirection).toBe('forward')
    expect(container.querySelector('.time-value-copy.is-entering.is-forward')?.textContent).toBe(
      '15–60 min',
    )
    expect(container.querySelector('.time-value-copy.is-leaving.is-forward')?.textContent).toBe(
      '60 min',
    )

    rerender(
      <TimeSlider
        {...commonProps}
        minutes={60}
        selectionMode="within"
        minimumMinutes={15}
      />,
    )

    const dormantMinimum = document.querySelector<HTMLInputElement>('#time-range-minimum')
    const reverseValue = container.querySelector<HTMLOutputElement>('.time-value')
    expect(dormantMinimum?.disabled).toBe(true)
    expect(dormantMinimum?.getAttribute('aria-hidden')).toBe('true')
    expect(reverseValue?.dataset.motionDirection).toBe('reverse')
    expect(container.querySelector('.time-value-copy.is-entering.is-reverse')?.textContent).toBe(
      '60 min',
    )
    expect(container.querySelector('.time-value-copy.is-leaving.is-reverse')?.textContent).toBe(
      '15–60 min',
    )
  })

  it('keeps both Between handles on the same stop scale and labels their constraints', () => {
    const onChange = vi.fn()
    const onMinimumChange = vi.fn()
    render(
      <TimeSlider
        minutes={60}
        onChange={onChange}
        selectionMode="between"
        minimumMinutes={30}
        onMinimumChange={onMinimumChange}
        heatmap={false}
        startsCount={1}
        onToggleHeatmap={vi.fn()}
      />,
    )

    expect(screen.getByText('30–60 min')).toBeTruthy()
    const minimum = screen.getByRole('slider', { name: 'Minimum travel time' })
    const maximum = screen.getByRole('slider', { name: 'Maximum travel time' })
    expect(minimum.getAttribute('min')).toBe('0')
    expect(minimum.getAttribute('max')).toBe('5')
    expect(minimum.getAttribute('aria-valuemax')).toBe('2')
    expect(minimum.getAttribute('aria-valuetext')).toBe('more than 30 minutes')
    expect(maximum.getAttribute('min')).toBe('0')
    expect(maximum.getAttribute('max')).toBe('5')
    expect(maximum.getAttribute('aria-valuemin')).toBe('2')
    expect(maximum.getAttribute('aria-valuetext')).toBe('up to 60 minutes')

    fireEvent.change(minimum, { target: { value: '2' } })
    fireEvent.change(maximum, { target: { value: '4' } })

    expect(onMinimumChange).toHaveBeenCalledWith(45)
    expect(onChange).toHaveBeenCalledWith(75)
  })
})
