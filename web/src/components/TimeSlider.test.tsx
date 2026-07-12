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
        heatmap
        startsCount={2}
        onToggleHeatmap={onToggleHeatmap}
      />,
    )

    const toggle = screen.getByRole('button', { name: 'Heatmap' })
    expect(toggle.hasAttribute('disabled')).toBe(false)
    fireEvent.click(toggle)
    expect(onToggleHeatmap).toHaveBeenCalledOnce()

    expect(screen.getByText('Time needed for everyone')).toBeTruthy()
    expect(screen.getByText('90+')).toBeTruthy()
    expect(
      screen.getByRole('img', {
        name: 'Time needed for everyone, 15 to 90+ minutes',
      }),
    ).toBeTruthy()
  })

  it('keeps the ordinary travel-time slider unchanged', () => {
    render(
      <TimeSlider
        minutes={45}
        onChange={vi.fn()}
        heatmap={false}
        startsCount={2}
        onToggleHeatmap={vi.fn()}
      />,
    )

    expect(screen.getByText('Travel time')).toBeTruthy()
    expect(screen.getByText('90')).toBeTruthy()
    expect(screen.queryByText('90+')).toBeNull()
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('within 45 minutes')
  })
})
