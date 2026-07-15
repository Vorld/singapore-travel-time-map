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
  /** The primary bottom control (the time slider). On mobile it is the front
      card in the advanced-options stack. */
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
  | { kind: 'opening' | 'closing'; pointerId: number; startY: number; samples: DragSample[] }
  | { kind: 'settling'; target: 'open' | 'closed' }

const DESKTOP_QUERY = '(min-width: 64rem)'
const INTERVALS: readonly AdvancedIntervalMinutes[] = [1, 5, 15]
const SELECTION_MODES: readonly AdvancedSelectionMode[] = ['within', 'between']

/* Card-stack drag tuning. The gesture claims a touch only once it is clearly
   vertical, so the slider always wins ambiguous (diagonal) drags. */
const AXIS_CLAIM_PX = 10
const AXIS_DOMINANCE = 1.2
const COMMIT_FRACTION = 0.35
const FLICK_VELOCITY = 0.4 // px per ms
const VELOCITY_WINDOW_MS = 100
const CARD_PEEK_PX = 22
const SETTLE_MS = 240

function readDesktopLayout() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(DESKTOP_QUERY).matches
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
  const [visualProgress, setVisualProgress] = useState(0)
  const [settlingTarget, setSettlingTarget] = useState<'open' | 'closed' | null>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const mobileCardRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const desktopTriggerRef = useRef<HTMLButtonElement>(null)
  const mobileCloseRef = useRef<HTMLButtonElement>(null)
  const desktopCloseRef = useRef<HTMLButtonElement>(null)
  const wasOpenRef = useRef(false)
  const dragRef = useRef<DragState>({ kind: 'idle' })
  const settleTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const suppressOpenClickRef = useRef(false)
  const suppressClickTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  /* Distance from fully tucked behind the slider to the open resting point. */
  const travelRef = useRef(1)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return

    const mediaQuery = window.matchMedia(DESKTOP_QUERY)
    setIsDesktop(mediaQuery.matches)

    function handleBreakpointChange(event: MediaQueryListEvent) {
      resetMobileStack()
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
    if (!isOpen) return

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (isDesktop) setIsOpen(false)
      else settleDrag('closed')
    }

    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [isDesktop, isOpen])

  useEffect(() => {
    const card = mobileCardRef.current
    if (isDesktop || !card) return
    const cardElement = card

    function measure() {
      const cardHeight = cardElement.offsetHeight
      travelRef.current = Math.max(1, cardHeight - CARD_PEEK_PX)
      dockRef.current?.style.setProperty('--stack-travel', `${travelRef.current}px`)
    }

    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(cardElement)
    return () => observer.disconnect()
  }, [isDesktop])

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

  useEffect(
    () => () => {
      clearTimeout(settleTimerRef.current)
      clearTimeout(suppressClickTimerRef.current)
    },
    [],
  )

  function measureCardTravel() {
    const panel = panelRef.current
    if (!panel) return 1
    return Math.max(1, panel.offsetHeight - CARD_PEEK_PX)
  }

  function applyDragFrame(progress: number) {
    const cardProgress = clamp01(progress)
    dockRef.current?.style.setProperty('--stack-progress', String(cardProgress))
  }

  function settleDuration() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return SETTLE_MS
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SETTLE_MS
  }

  /** Snap the two cards, then update semantics and focus at the resting point. */
  function settleDrag(target: 'open' | 'closed') {
    clearTimeout(settleTimerRef.current)
    dragRef.current = { kind: 'settling', target }
    dockRef.current?.classList.remove('is-dragging')
    setSettlingTarget(target)
    setVisualProgress(target === 'open' ? 1 : 0)

    settleTimerRef.current = setTimeout(() => {
      dragRef.current = { kind: 'idle' }
      setIsOpen(target === 'open')
      setSettlingTarget(null)
    }, settleDuration())
  }

  function resetMobileStack() {
    clearTimeout(settleTimerRef.current)
    clearTimeout(suppressClickTimerRef.current)
    suppressOpenClickRef.current = false
    dragRef.current = { kind: 'idle' }
    dockRef.current?.classList.remove('is-dragging')
    setVisualProgress(0)
    setSettlingTarget(null)
    setIsOpen(false)
  }

  function beginOpeningDrag(event: ReactPointerEvent<HTMLElement>, startY: number) {
    const panel = panelRef.current
    if (!panel || isOpen) return

    dockRef.current?.classList.add('is-dragging')
    travelRef.current = measureCardTravel()
    dockRef.current?.style.setProperty('--stack-travel', `${travelRef.current}px`)
    capturePointer(event.currentTarget, event.pointerId)
    suppressOpenClickRef.current = true

    const samples: DragSample[] = []
    pushSample(samples, event.clientY)
    dragRef.current = { kind: 'opening', pointerId: event.pointerId, startY, samples }
    applyDragFrame(clamp01((startY - event.clientY) / travelRef.current))
  }

  function handleDockPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (isDesktop || isOpen || event.isPrimary === false) return
    if (dragRef.current.kind !== 'idle') return
    // Interactive slider controls always keep their native gesture/click.
    const target = event.target as Element
    if (target.closest('.time-track, .heatmap-toggle')) return

    dragRef.current = {
      kind: 'pending',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    }
  }

  function handleSheetHeaderPointerDown(event: ReactPointerEvent<HTMLElement>) {
    const panel = panelRef.current
    if (isDesktop || event.isPrimary === false) return
    if (dragRef.current.kind !== 'idle' || !isOpen || !panel) return
    // Let the close button take its own tap; capture would swallow the click.
    if ((event.target as Element).closest('.advanced-options-close')) return

    capturePointer(event.currentTarget, event.pointerId)
    travelRef.current = measureCardTravel()
    dockRef.current?.style.setProperty('--stack-travel', `${travelRef.current}px`)
    dockRef.current?.classList.add('is-dragging')

    const samples: DragSample[] = []
    pushSample(samples, event.clientY)
    dragRef.current = {
      kind: 'closing',
      pointerId: event.pointerId,
      startY: event.clientY,
      samples,
    }
  }

  function dragProgress(drag: Extract<DragState, { kind: 'opening' | 'closing' }>, y: number) {
    return drag.kind === 'opening'
      ? clamp01((drag.startY - y) / travelRef.current)
      : clamp01(1 - (y - drag.startY) / travelRef.current)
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
    if (drag.kind === 'opening') {
      clearTimeout(suppressClickTimerRef.current)
      suppressClickTimerRef.current = setTimeout(() => {
        suppressOpenClickRef.current = false
      }, 0)
    }
  }

  function handleDragCancel(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (drag.kind === 'pending') {
      dragRef.current = { kind: 'idle' }
      return
    }
    if (drag.kind !== 'opening' && drag.kind !== 'closing') return
    if (event.pointerId !== drag.pointerId) return

    // The system took the pointer: return the cards where they came from.
    settleDrag(drag.kind === 'opening' ? 'closed' : 'open')
    suppressOpenClickRef.current = false
  }

  const mobileIdPrefix = `${instanceId}-advanced-options-mobile`
  const desktopIdPrefix = `${instanceId}-advanced-options-desktop`
  const mobileOpenerInteractive = !isOpen && settlingTarget === null

  return (
    <>
      <div
        ref={dockRef}
        className={
          isDesktop
            ? 'slider-dock'
            : `slider-dock advanced-card-stack${isOpen ? ' is-open' : ''}${
                settlingTarget ? ' is-settling' : ''
              }`
        }
        style={
          {
            '--stack-progress': visualProgress,
          } as React.CSSProperties
        }
        onPointerDown={handleDockPointerDown}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragCancel}
      >
        {!isDesktop && (
          <>
            <div className="advanced-card-stage">
              <section
                ref={mobileCardRef}
                id={`${mobileIdPrefix}-card`}
                className="advanced-options-mobile-card"
                role="dialog"
                aria-modal="false"
                aria-labelledby={`${mobileIdPrefix}-title`}
                aria-hidden={!isOpen}
                inert={!isOpen ? true : undefined}
              >
                <OptionsPanel
                  value={value}
                  onChange={onChange}
                  closeButtonRef={mobileCloseRef}
                  idPrefix={mobileIdPrefix}
                  mobile
                  onClose={() => settleDrag('closed')}
                  panelRef={panelRef}
                  onHeaderPointerDown={handleSheetHeaderPointerDown}
                />
              </section>
            </div>
            <button
              ref={mobileTriggerRef}
              type="button"
              className="advanced-card-open-hitbox"
              aria-label="Open advanced options"
              aria-controls={`${mobileIdPrefix}-card`}
              aria-expanded={isOpen}
              aria-hidden={isOpen}
              tabIndex={mobileOpenerInteractive ? 0 : -1}
              onClick={() => {
                if (suppressOpenClickRef.current) return
                settleDrag('open')
              }}
            />
          </>
        )}
        <div
          className="slider-front-card"
        >
          {children}
        </div>
      </div>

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
