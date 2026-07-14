import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  type AdvancedIntervalMinutes,
  type AdvancedOptionsValue,
  type AdvancedSelectionMode,
} from '../lib/advancedOptions'

interface AdvancedOptionsProps {
  value: AdvancedOptionsValue
  onChange: (value: AdvancedOptionsValue) => void
  /** The primary bottom control (the time slider). On mobile the whole dock
      around it doubles as the swipe-up surface for the options sheet. */
  children?: ReactNode
}

interface OptionsPanelProps {
  value: AdvancedOptionsValue
  onChange: (value: AdvancedOptionsValue) => void
  closeButtonRef: RefObject<HTMLButtonElement | null>
  idPrefix: string
  mobile?: boolean
  onClose: () => void
  panelRef?: RefObject<HTMLElement | null>
  onHeaderPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void
}

interface DragSample {
  y: number
  t: number
}

type DragState =
  | { kind: 'idle' }
  | { kind: 'pending'; pointerId: number; startX: number; startY: number }
  | {
      kind: 'opening' | 'closing'
      pointerId: number
      startY: number
      height: number
      samples: DragSample[]
    }
  | { kind: 'settling' }

const DESKTOP_QUERY = '(min-width: 64rem)'
const INTERVALS: readonly AdvancedIntervalMinutes[] = [1, 5, 15]
const SELECTION_MODES: readonly AdvancedSelectionMode[] = ['within', 'between']

/* Sheet drag tuning. The gesture claims a touch only once it is clearly
   vertical, so the slider always wins ambiguous (diagonal) drags. */
const AXIS_CLAIM_PX = 10
const AXIS_DOMINANCE = 1.2
const COMMIT_FRACTION = 0.35
const FLICK_VELOCITY = 0.4 // px per ms
const SETTLE_MS = 240
const VELOCITY_WINDOW_MS = 100

function readDesktopLayout() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(DESKTOP_QUERY).matches
}

function showDialog(dialog: HTMLDialogElement) {
  if (typeof dialog.showModal === 'function') {
    dialog.showModal()
    return
  }

  // jsdom does not provide the dialog methods. Keeping the open attribute in
  // sync preserves the same visible state for component tests.
  dialog.setAttribute('open', '')
}

function hideDialog(dialog: HTMLDialogElement) {
  if (typeof dialog.close === 'function') {
    dialog.close()
    return
  }

  dialog.removeAttribute('open')
  dialog.dispatchEvent(new Event('close'))
}

function capturePointer(element: HTMLElement, pointerId: number) {
  if (typeof element.setPointerCapture !== 'function') return

  try {
    element.setPointerCapture(pointerId)
  } catch {
    // The pointer may already have ended; the distance check still works.
  }
}

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

function pushSample(samples: DragSample[], y: number) {
  samples.push({ y, t: now() })
  if (samples.length > 8) samples.shift()
}

/** Signed vertical velocity in px/ms; positive means the finger moves up. */
function releaseVelocity(samples: DragSample[], endY: number) {
  const endT = now()
  const anchor = samples.find((sample) => endT - sample.t <= VELOCITY_WINDOW_MS) ?? samples[0]
  if (!anchor || endT - anchor.t <= 0) return 0
  return (anchor.y - endY) / (endT - anchor.t)
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="m3.5 3.5 11 11m0-11-11 11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function HandleChevrons() {
  return (
    <svg
      className="advanced-sheet-handle-chevrons"
      width="9"
      height="5"
      viewBox="0 0 9 5"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m1 4 3.5-3 3.5 3"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function OptionsPanel({
  value,
  onChange,
  closeButtonRef,
  idPrefix,
  mobile = false,
  onClose,
  panelRef,
  onHeaderPointerDown,
}: OptionsPanelProps) {
  return (
    <article className="advanced-options-panel plate" ref={panelRef}>
      <header
        className={`advanced-options-header${mobile ? ' advanced-options-swipe-header' : ''}`}
        onPointerDown={onHeaderPointerDown}
      >
        {mobile && <span className="advanced-options-sheet-grabber" aria-hidden="true" />}
        <div className="advanced-options-heading">
          <h2 id={`${idPrefix}-title`}>Advanced options</h2>
          <p>Fine-tune how travel times are explored.</p>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          className="advanced-options-close"
          aria-label="Close advanced options"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </header>

      <div className="advanced-options-body">
        <p className="advanced-options-preview-notice" role="note">
          Preview only — these options do not affect the map yet.
        </p>

        <fieldset className="advanced-options-section">
          <legend>Slider interval</legend>
          <p className="advanced-options-description">
            Choose the step size for travel-time selection.
          </p>
          <div className="advanced-options-segments">
            {INTERVALS.map((interval) => (
              <label className="advanced-options-segment" key={interval}>
                <input
                  type="radio"
                  name={`${idPrefix}-interval`}
                  value={interval}
                  checked={value.intervalMinutes === interval}
                  onChange={() => {
                    onChange({ ...value, intervalMinutes: interval })
                  }}
                />
                <span>{interval} min</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="advanced-options-section">
          <legend>Travel-time selection</legend>
          <p className="advanced-options-description">
            Choose whether to show destinations within a time or between two times.
          </p>
          <div className="advanced-options-segments">
            {SELECTION_MODES.map((mode) => (
              <label className="advanced-options-segment" key={mode}>
                <input
                  type="radio"
                  name={`${idPrefix}-selection-mode`}
                  value={mode}
                  checked={value.selectionMode === mode}
                  onChange={() => {
                    onChange({ ...value, selectionMode: mode })
                  }}
                />
                <span>{mode === 'within' ? 'Within' : 'Between'}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <section className="advanced-options-section" aria-labelledby={`${idPrefix}-area-title`}>
          <div className="advanced-options-switch-row">
            <div>
              <h3 id={`${idPrefix}-area-title`}>Area percentage</h3>
              <p className="advanced-options-description">
                Show how much of Singapore is reachable.
              </p>
            </div>
            <label className="advanced-options-switch">
              <span className="sr-only">Show area percentage</span>
              <input
                type="checkbox"
                role="switch"
                checked={value.showAreaPercentage}
                onChange={(event) => {
                  onChange({ ...value, showAreaPercentage: event.currentTarget.checked })
                }}
              />
              <span className="advanced-options-switch-track" aria-hidden="true" />
            </label>
          </div>
          <div className="advanced-options-placeholder" aria-live="polite">
            <span>Reachable area</span>
            <output aria-label="Reachable area percentage unavailable">—</output>
          </div>
        </section>
      </div>
    </article>
  )
}

export function AdvancedOptions({ value, onChange, children }: AdvancedOptionsProps) {
  const instanceId = useId()
  const [isDesktop, setIsDesktop] = useState(readDesktopLayout)
  const [isOpen, setIsOpen] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const desktopTriggerRef = useRef<HTMLButtonElement>(null)
  const mobileCloseRef = useRef<HTMLButtonElement>(null)
  const desktopCloseRef = useRef<HTMLButtonElement>(null)
  const wasOpenRef = useRef(false)
  const dragRef = useRef<DragState>({ kind: 'idle' })
  const settleTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return

    const mediaQuery = window.matchMedia(DESKTOP_QUERY)
    setIsDesktop(mediaQuery.matches)

    function handleBreakpointChange(event: MediaQueryListEvent) {
      setIsOpen(false)
      setIsDesktop(event.matches)
    }

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleBreakpointChange)
      return () => mediaQuery.removeEventListener?.('change', handleBreakpointChange)
    }

    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleBreakpointChange)
      return () => mediaQuery.removeListener?.(handleBreakpointChange)
    }
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    // A drag owns the dialog's visibility until it settles.
    if (dragRef.current.kind !== 'idle') return

    if (isOpen && !isDesktop && !dialog.open) {
      showDialog(dialog)
    } else if ((!isOpen || isDesktop) && dialog.open) {
      hideDialog(dialog)
    }
  }, [isDesktop, isOpen])

  useEffect(() => {
    if (!isOpen || !isDesktop) return

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setIsOpen(false)
    }

    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [isDesktop, isOpen])

  useEffect(() => {
    if (isOpen) {
      if (isDesktop) desktopCloseRef.current?.focus()
      else mobileCloseRef.current?.focus()
    } else if (wasOpenRef.current) {
      if (isDesktop) desktopTriggerRef.current?.focus()
      else mobileTriggerRef.current?.focus()
    }

    wasOpenRef.current = isOpen
  }, [isDesktop, isOpen])

  useEffect(() => () => clearTimeout(settleTimerRef.current), [])

  function applyDragFrame(progress: number) {
    const dialog = dialogRef.current
    const panel = panelRef.current
    if (!dialog || !panel) return

    panel.style.transform = `translateY(${(1 - progress) * 100}%)`
    dialog.style.setProperty('--sheet-progress', String(progress))
  }

  /** Snap the sheet to fully open or fully closed after the finger lifts. */
  function settleDrag(target: 'open' | 'closed') {
    const dialog = dialogRef.current
    if (!dialog) return

    dragRef.current = { kind: 'settling' }
    dialog.classList.add('is-settling')
    applyDragFrame(target === 'open' ? 1 : 0)

    settleTimerRef.current = setTimeout(() => {
      dialog.classList.remove('is-settling')
      dragRef.current = { kind: 'idle' }
      if (target === 'open') {
        setIsOpen(true)
      } else if (dialog.open) {
        hideDialog(dialog)
      }
    }, SETTLE_MS)
  }

  /** Drop every drag artefact immediately (breakpoint flip, Escape, close). */
  function resetDragArtifacts() {
    const dialog = dialogRef.current
    const panel = panelRef.current
    clearTimeout(settleTimerRef.current)
    dragRef.current = { kind: 'idle' }
    if (panel) panel.style.transform = ''
    if (dialog) {
      dialog.classList.remove('is-dragging', 'is-settling')
      dialog.style.removeProperty('--sheet-progress')
    }
  }

  function beginOpeningDrag(event: ReactPointerEvent<HTMLElement>, startY: number) {
    const dialog = dialogRef.current
    const panel = panelRef.current
    if (!dialog || !panel || dialog.open) return

    /* Style the first frame before showModal so the sheet never flashes
       fully open, then hand pointer capture to the dialog: once the modal
       opens, everything outside it (the dock included) turns inert. */
    dialog.classList.add('is-dragging')
    panel.style.transform = 'translateY(100%)'
    dialog.style.setProperty('--sheet-progress', '0')
    showDialog(dialog)
    capturePointer(dialog, event.pointerId)

    const height = Math.max(1, panel.offsetHeight || dialog.clientHeight)
    const samples: DragSample[] = []
    pushSample(samples, event.clientY)
    dragRef.current = { kind: 'opening', pointerId: event.pointerId, startY, height, samples }
    applyDragFrame(clamp01((startY - event.clientY) / height))
  }

  function handleDockPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (isDesktop || isOpen || event.isPrimary === false) return
    if (dragRef.current.kind !== 'idle') return
    // Touches on the range track always belong to the time slider.
    if ((event.target as Element).closest('.time-track')) return

    dragRef.current = {
      kind: 'pending',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    }
  }

  function handleSheetHeaderPointerDown(event: ReactPointerEvent<HTMLElement>) {
    const dialog = dialogRef.current
    const panel = panelRef.current
    if (isDesktop || event.isPrimary === false) return
    if (dragRef.current.kind !== 'idle' || !dialog?.open || !panel) return
    // Let the close button take its own tap; capture would swallow the click.
    if ((event.target as Element).closest('.advanced-options-close')) return

    capturePointer(event.currentTarget, event.pointerId)
    dialog.classList.add('is-dragging')

    const height = Math.max(1, panel.offsetHeight || dialog.clientHeight)
    const samples: DragSample[] = []
    pushSample(samples, event.clientY)
    dragRef.current = {
      kind: 'closing',
      pointerId: event.pointerId,
      startY: event.clientY,
      height,
      samples,
    }
  }

  function dragProgress(drag: Extract<DragState, { kind: 'opening' | 'closing' }>, y: number) {
    return drag.kind === 'opening'
      ? clamp01((drag.startY - y) / drag.height)
      : clamp01(1 - (y - drag.startY) / drag.height)
  }

  function handleDragMove(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current

    if (drag.kind === 'pending') {
      if (event.pointerId !== drag.pointerId) return
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY

      if (Math.abs(dx) >= AXIS_CLAIM_PX && Math.abs(dx) > Math.abs(dy) * AXIS_DOMINANCE) {
        // Clearly horizontal: this is the slider's gesture, stand down.
        dragRef.current = { kind: 'idle' }
        return
      }
      if (dy <= -AXIS_CLAIM_PX && Math.abs(dy) > Math.abs(dx) * AXIS_DOMINANCE) {
        beginOpeningDrag(event, drag.startY)
      }
      return
    }

    if (drag.kind !== 'opening' && drag.kind !== 'closing') return
    if (event.pointerId !== drag.pointerId) return

    pushSample(drag.samples, event.clientY)
    applyDragFrame(dragProgress(drag, event.clientY))
  }

  function handleDragEnd(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (drag.kind === 'pending') {
      if (event.pointerId === drag.pointerId) dragRef.current = { kind: 'idle' }
      return
    }
    if (drag.kind !== 'opening' && drag.kind !== 'closing') return
    if (event.pointerId !== drag.pointerId) return

    const progress = dragProgress(drag, event.clientY)
    const upwardVelocity = releaseVelocity(drag.samples, event.clientY)

    let open: boolean
    if (upwardVelocity >= FLICK_VELOCITY) open = true
    else if (upwardVelocity <= -FLICK_VELOCITY) open = false
    else open = progress >= (drag.kind === 'opening' ? COMMIT_FRACTION : 1 - COMMIT_FRACTION)

    settleDrag(open ? 'open' : 'closed')
  }

  function handleDragCancel(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (drag.kind === 'pending') {
      dragRef.current = { kind: 'idle' }
      return
    }
    if (drag.kind !== 'opening' && drag.kind !== 'closing') return
    if (event.pointerId !== drag.pointerId) return

    // The system took the pointer: return the sheet where it came from.
    settleDrag(drag.kind === 'opening' ? 'closed' : 'open')
  }

  const mobileIdPrefix = `${instanceId}-advanced-options-mobile`
  const desktopIdPrefix = `${instanceId}-advanced-options-desktop`

  return (
    <>
      <div
        className={isDesktop ? 'slider-dock' : 'slider-dock has-sheet-handle'}
        onPointerDown={handleDockPointerDown}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragCancel}
      >
        {!isDesktop && (
          <button
            ref={mobileTriggerRef}
            type="button"
            className="advanced-sheet-handle"
            aria-label="Open advanced options"
            aria-controls={`${mobileIdPrefix}-dialog`}
            aria-expanded={isOpen}
            onClick={() => setIsOpen(true)}
          >
            <HandleChevrons />
          </button>
        )}
        {children}
      </div>

      <dialog
        ref={dialogRef}
        id={`${mobileIdPrefix}-dialog`}
        className="advanced-options-dialog"
        aria-labelledby={`${mobileIdPrefix}-title`}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragCancel}
        onCancel={(event) => {
          event.preventDefault()
          const wasDragging = dragRef.current.kind !== 'idle'
          resetDragArtifacts()
          if (wasDragging && !isOpen && dialogRef.current?.open) hideDialog(dialogRef.current)
          setIsOpen(false)
        }}
        onClose={() => {
          resetDragArtifacts()
          setIsOpen(false)
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setIsOpen(false)
        }}
      >
        {!isDesktop && (
          <OptionsPanel
            value={value}
            onChange={onChange}
            closeButtonRef={mobileCloseRef}
            idPrefix={mobileIdPrefix}
            mobile
            onClose={() => setIsOpen(false)}
            panelRef={panelRef}
            onHeaderPointerDown={handleSheetHeaderPointerDown}
          />
        )}
      </dialog>

      {isDesktop && (
        <div className={`advanced-options-desktop${isOpen ? ' is-open' : ''}`}>
          <button
            ref={desktopTriggerRef}
            type="button"
            className="advanced-options-desktop-trigger"
            aria-controls={`${desktopIdPrefix}-drawer`}
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
          >
            Advanced
          </button>

          {isOpen && (
            <aside
              id={`${desktopIdPrefix}-drawer`}
              className="advanced-options-drawer"
              role="dialog"
              aria-modal="false"
              aria-labelledby={`${desktopIdPrefix}-title`}
            >
              <OptionsPanel
                value={value}
                onChange={onChange}
                closeButtonRef={desktopCloseRef}
                idPrefix={desktopIdPrefix}
                onClose={() => setIsOpen(false)}
              />
            </aside>
          )}
        </div>
      )}
    </>
  )
}
