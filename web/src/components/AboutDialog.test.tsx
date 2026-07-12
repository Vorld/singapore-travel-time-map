// @vitest-environment jsdom

import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AboutDialog } from './AboutDialog'

function Harness() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open About
      </button>
      <AboutDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

afterEach(cleanup)

async function openAbout() {
  const trigger = screen.getByRole('button', { name: 'Open About' })
  trigger.focus()
  fireEvent.click(trigger)
  const dialog = document.querySelector<HTMLDialogElement>('#about-dialog')
  if (!dialog) throw new Error('About dialog was not rendered')
  await waitFor(() => expect(dialog.open).toBe(true))
  return { dialog, trigger }
}

describe('AboutDialog', () => {
  it('closes from its control and restores focus to the trigger', async () => {
    render(<Harness />)
    const { dialog, trigger } = await openAbout()

    const close = dialog.querySelector<HTMLButtonElement>('.about-close')
    if (!close) throw new Error('About dialog close button was not rendered')
    expect(document.activeElement).toBe(close)
    fireEvent.click(close)

    await waitFor(() => {
      expect(dialog.open).toBe(false)
    })
    expect(document.activeElement).toBe(trigger)
  })

  it('closes on cancel and backdrop click', async () => {
    render(<Harness />)
    let { dialog } = await openAbout()

    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }))
    await waitFor(() => {
      expect(dialog.open).toBe(false)
    })

    const reopened = await openAbout()
    dialog = reopened.dialog
    fireEvent.click(dialog)
    await waitFor(() => {
      expect(dialog.open).toBe(false)
    })
  })
})
