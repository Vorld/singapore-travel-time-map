// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TimeSlider } from './TimeSlider'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('TimeSlider', () => {
  it('offers a clearly labelled heatmap for multiple starts', () => {
    const onToggleHeatmap = vi.fn()
    render(
      <TimeSlider
        minutes={45}
        onChange={vi.fn()}
        intervalMinutes={1}
        scaleMaximumMinutes={90}
        selectionMode="within"
        minimumMinutes={15}
        areaPercentage={50}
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
    expect(screen.queryByText('50%')).toBeNull()
    expect(screen.getByText('90+')).toBeTruthy()
    expect(
      screen.getByRole('img', {
        name: 'Longest travel time, 15 to 90+ minutes',
      }),
    ).toBeTruthy()
  })

  it('keeps the ordinary travel-time slider unchanged', () => {
    const { container } = render(
      <TimeSlider
        minutes={45}
        onChange={vi.fn()}
        intervalMinutes={15}
        scaleMaximumMinutes={90}
        selectionMode="within"
        minimumMinutes={15}
        areaPercentage={null}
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
    expect(container.querySelectorAll('.time-tick')).toHaveLength(6)
    expect(container.querySelector('.time-minor-ticks')).toBeNull()
  })

  it('coordinates and reverses the Between-mode presentation transition', () => {
    const commonProps = {
      onChange: vi.fn(),
      intervalMinutes: 15 as const,
      scaleMaximumMinutes: 90 as const,
      areaPercentage: null,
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
        intervalMinutes={15}
        scaleMaximumMinutes={90}
        selectionMode="between"
        minimumMinutes={30}
        areaPercentage={null}
        onMinimumChange={onMinimumChange}
        heatmap={false}
        startsCount={1}
        onToggleHeatmap={vi.fn()}
      />,
    )

    expect(screen.getByText('30–60 min')).toBeTruthy()
    const minimum = screen.getByRole('slider', { name: 'Minimum travel time' })
    const maximum = screen.getByRole('slider', { name: 'Maximum travel time' })
    expect(minimum.getAttribute('min')).toBe('15')
    expect(minimum.getAttribute('max')).toBe('90')
    expect(minimum.getAttribute('step')).toBe('15')
    expect(minimum.getAttribute('aria-valuemax')).toBe('45')
    expect(minimum.getAttribute('aria-valuetext')).toBe('more than 30 minutes')
    expect(maximum.getAttribute('min')).toBe('15')
    expect(maximum.getAttribute('max')).toBe('90')
    expect(maximum.getAttribute('step')).toBe('15')
    expect(maximum.getAttribute('aria-valuemin')).toBe('45')
    expect(maximum.getAttribute('aria-valuetext')).toBe('up to 60 minutes')

    fireEvent.change(minimum, { target: { value: '45' } })
    fireEvent.change(maximum, { target: { value: '75' } })

    expect(onMinimumChange).toHaveBeenCalledWith(45)
    expect(onChange).toHaveBeenCalledWith(75)
  })

  it('uses true-zero fine ranges with restrained interval subdivisions', () => {
    const commonProps = {
      onChange: vi.fn(),
      scaleMaximumMinutes: 90 as const,
      selectionMode: 'within' as const,
      minimumMinutes: 15,
      areaPercentage: null,
      onMinimumChange: vi.fn(),
      heatmap: false,
      startsCount: 1,
      onToggleHeatmap: vi.fn(),
    }
    const { container, rerender } = render(
      <TimeSlider {...commonProps} minutes={47} intervalMinutes={1} />,
    )

    const oneMinuteSlider = screen.getByRole('slider', { name: 'Travel time' })
    expect(oneMinuteSlider.getAttribute('min')).toBe('0')
    expect(oneMinuteSlider.getAttribute('max')).toBe('90')
    expect(oneMinuteSlider.getAttribute('step')).toBe('1')
    expect(oneMinuteSlider.getAttribute('aria-valuetext')).toBe('within 47 minutes')
    expect(
      Array.from(container.querySelectorAll('.time-labels span'), (label) => label.textContent),
    ).toEqual(['0', '15', '30', '45', '60', '75', '90'])
    expect(container.querySelector('.time-minor-ticks')?.getAttribute('aria-hidden')).toBe(
      'true',
    )
    expect(container.querySelectorAll('.time-tick')).toHaveLength(7)
    expect(container.querySelectorAll('.time-minor-tick')).toHaveLength(12)

    rerender(<TimeSlider {...commonProps} minutes={50} intervalMinutes={5} />)

    const fiveMinuteSlider = screen.getByRole('slider', { name: 'Travel time' })
    expect(fiveMinuteSlider.getAttribute('min')).toBe('0')
    expect(fiveMinuteSlider.getAttribute('step')).toBe('5')
    expect(
      Array.from(container.querySelectorAll('.time-labels span'), (label) => label.textContent),
    ).toEqual(['0', '15', '30', '45', '60', '75', '90'])
    expect(container.querySelectorAll('.time-minor-tick')).toHaveLength(12)
  })

  it('extends the existing landmark and tick grammar through 150 minutes', () => {
    const commonProps = {
      onChange: vi.fn(),
      selectionMode: 'within' as const,
      minimumMinutes: 15,
      areaPercentage: null,
      onMinimumChange: vi.fn(),
      heatmap: false,
      startsCount: 1,
      onToggleHeatmap: vi.fn(),
      scaleMaximumMinutes: 150 as const,
    }
    const { container, rerender } = render(
      <TimeSlider {...commonProps} minutes={150} intervalMinutes={15} />,
    )

    const fifteenMinuteSlider = screen.getByRole('slider', { name: 'Travel time' })
    expect(fifteenMinuteSlider.getAttribute('min')).toBe('15')
    expect(fifteenMinuteSlider.getAttribute('max')).toBe('150')
    expect(
      Array.from(container.querySelectorAll('.time-labels span'), (label) => label.textContent),
    ).toEqual(['15', '30', '45', '60', '75', '90', '105', '120', '135', '150'])
    expect(container.querySelectorAll('.time-tick')).toHaveLength(10)
    expect(container.querySelector('.time-minor-ticks')).toBeNull()

    rerender(<TimeSlider {...commonProps} minutes={149} intervalMinutes={1} />)

    const oneMinuteSlider = screen.getByRole('slider', { name: 'Travel time' })
    expect(oneMinuteSlider.getAttribute('min')).toBe('0')
    expect(oneMinuteSlider.getAttribute('max')).toBe('150')
    expect(oneMinuteSlider.getAttribute('step')).toBe('1')
    expect(
      Array.from(container.querySelectorAll('.time-labels span'), (label) => label.textContent),
    ).toEqual(['0', '15', '30', '45', '60', '75', '90', '105', '120', '135', '150'])
    expect(container.querySelectorAll('.time-tick')).toHaveLength(11)
    expect(container.querySelectorAll('.time-minor-tick')).toHaveLength(20)

    rerender(<TimeSlider {...commonProps} minutes={145} intervalMinutes={5} />)
    expect(container.querySelectorAll('.time-minor-tick')).toHaveLength(20)
  })

  it('applies a fine interval to both Between handles', () => {
    render(
      <TimeSlider
        minutes={47}
        onChange={vi.fn()}
        intervalMinutes={1}
        scaleMaximumMinutes={90}
        selectionMode="between"
        minimumMinutes={7}
        areaPercentage={null}
        onMinimumChange={vi.fn()}
        heatmap={false}
        startsCount={1}
        onToggleHeatmap={vi.fn()}
      />,
    )

    const minimum = screen.getByRole('slider', { name: 'Minimum travel time' })
    const maximum = screen.getByRole('slider', { name: 'Maximum travel time' })
    expect(screen.getByText('7–47 min')).toBeTruthy()
    expect(minimum.getAttribute('min')).toBe('0')
    expect(minimum.getAttribute('step')).toBe('1')
    expect(minimum.getAttribute('aria-valuemax')).toBe('46')
    expect(maximum.getAttribute('aria-valuemin')).toBe('8')
  })

  it('keeps only the latest value after rapid fine-grained changes', () => {
    vi.useFakeTimers()
    const commonProps = {
      onChange: vi.fn(),
      intervalMinutes: 1 as const,
      scaleMaximumMinutes: 90 as const,
      selectionMode: 'within' as const,
      minimumMinutes: 15,
      areaPercentage: null,
      onMinimumChange: vi.fn(),
      heatmap: false,
      startsCount: 1,
      onToggleHeatmap: vi.fn(),
    }
    const { container, rerender } = render(
      <TimeSlider {...commonProps} minutes={45} />,
    )

    rerender(<TimeSlider {...commonProps} minutes={46} />)
    rerender(<TimeSlider {...commonProps} minutes={47} />)

    expect(container.querySelector('.time-value')?.getAttribute('aria-label')).toBe(
      '47 min',
    )
    expect(container.querySelector('.time-value-copy.is-entering')?.textContent).toBe(
      '47 min',
    )

    act(() => vi.advanceTimersByTime(240))

    expect(container.querySelector('.time-value-copy.is-leaving')).toBeNull()
    expect(container.querySelector('.time-value-copy')?.textContent).toBe('47 min')
  })

  it('shows a quiet area pill before the fixed time pill', () => {
    const commonProps = {
      minutes: 45,
      onChange: vi.fn(),
      intervalMinutes: 15 as const,
      scaleMaximumMinutes: 90 as const,
      selectionMode: 'within' as const,
      minimumMinutes: 15,
      onMinimumChange: vi.fn(),
      heatmap: false,
      startsCount: 1,
      onToggleHeatmap: vi.fn(),
    }
    const { container, rerender } = render(
      <TimeSlider {...commonProps} areaPercentage={11.229} />,
    )

    const values = container.querySelector('.time-values')
    expect(values?.children[0].classList.contains('time-area-value')).toBe(true)
    expect(values?.children[0].textContent).toBe('11.2%')
    expect(values?.children[1].classList.contains('time-value')).toBe(true)
    expect(
      screen
        .getByLabelText('Estimated shaded area: 11.2 percent of Singapore')
        .getAttribute('aria-live'),
    ).toBe('off')

    rerender(<TimeSlider {...commonProps} areaPercentage={0.034} />)
    expect(screen.getByText('<0.1%')).toBeTruthy()

    rerender(<TimeSlider {...commonProps} areaPercentage={0} />)
    expect(screen.getByText('0%')).toBeTruthy()

    rerender(<TimeSlider {...commonProps} areaPercentage={null} />)
    expect(container.querySelector('.time-area-value')).toBeNull()
    expect(container.querySelector('.time-value')).toBeTruthy()
  })
})
