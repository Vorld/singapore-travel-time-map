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
