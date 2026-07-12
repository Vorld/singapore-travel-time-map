// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StartsRail } from './StartsRail'

afterEach(cleanup)

function renderRail({
  count = 2,
  focusedIndex = 0 as number | null,
  placingIndex = null as number | null,
} = {}) {
  const onFocus = vi.fn()
  const onAdd = vi.fn()
  const onRemove = vi.fn()

  render(
    <StartsRail
      count={count}
      focusedIndex={focusedIndex}
      placingIndex={placingIndex}
      onFocus={onFocus}
      onAdd={onAdd}
      onRemove={onRemove}
    />,
  )

  return { onFocus, onAdd, onRemove }
}

describe('StartsRail', () => {
  it('removes the focused start from a minus button at the end of the row', () => {
    const { onFocus, onRemove } = renderRail({ focusedIndex: 1 })
    const buttons = within(screen.getByRole('navigation', { name: 'Starts' })).getAllByRole(
      'button',
    )

    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Start 1',
      'Start 2, selected',
      'Add another start',
      'Remove start 2',
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Remove start 2' }))
    expect(onRemove).toHaveBeenCalledOnce()
    expect(onRemove).toHaveBeenCalledWith(1)

    fireEvent.click(screen.getByRole('button', { name: 'Start 2, selected' }))
    expect(onFocus).toHaveBeenCalledWith(1)
    expect(screen.queryAllByRole('button', { name: 'Remove start 2' })).toHaveLength(1)
  })

  it('disables removal when a new start is being placed', () => {
    const { onRemove } = renderRail({ focusedIndex: 1, placingIndex: 2 })
    const remove = screen.getByRole('button', { name: 'Remove focused start' })

    expect((remove as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(remove)
    expect(onRemove).not.toHaveBeenCalled()
  })

  it('keeps the minus button when the maximum number of starts hides the plus button', () => {
    renderRail({ count: 4, focusedIndex: 3 })

    expect(screen.queryByRole('button', { name: 'Add another start' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove start 4' })).toBeTruthy()
  })
})
