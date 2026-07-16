import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type TransitionEvent as ReactTransitionEvent,
} from 'react'

export type MobileSheetPhase =
  | 'closed'
  | 'dragging-open'
  | 'settling-open'
  | 'open'
  | 'dragging-closed'
  | 'settling-closed'

type DragDirection = 'opening' | 'closing'
type SettleTarget = 'open' | 'closed'

interface DragSample {
  y: number
  time: number
}

type DragSession =
  | { kind: 'pending'; pointerId: number; startX: number; startY: number }
  | {
      kind: 'active'
      direction: DragDirection
      pointerId: number
      startY: number
      samples: DragSample[]
    }
  | null

interface UseMobileSheetGestureOptions {
  dockRef: RefObject<HTMLElement | null>
  sheetRef: RefObject<HTMLElement | null>
}

const AXIS_CLAIM_PX = 10
const AXIS_DOMINANCE = 1.2
const COMMIT_FRACTION = 0.35
const FLICK_VELOCITY = 0.4
const VELOCITY_WINDOW_MS = 100
const CARD_PEEK_PX = 22
const INTERACTIVE_SELECTOR =
  'a[href], button, input, select, textarea, [contenteditable="true"], [role="button"], [role="slider"], [role="switch"]'

function useStableCallback<Arguments extends unknown[], Result>(
  callback: (...args: Arguments) => Result,
) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback
  return useCallback((...args: Arguments) => callbackRef.current(...args), [])
}

function clampProgress(value: number) {
  return Math.min(1, Math.max(0, value))
}

function capturePointer(element: HTMLElement, pointerId: number) {
  if (typeof element.setPointerCapture !== 'function') return

  try {
    element.setPointerCapture(pointerId)
  } catch {
    // The pointer can end before capture on interrupted system gestures.
  }
}

function isInteractiveTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false
  if (target.closest('[data-sheet-drag-handle]')) return false
  return target.closest(INTERACTIVE_SELECTOR) !== null
}

function pushSample(samples: DragSample[], y: number) {
  samples.push({ y, time: performance.now() })
  if (samples.length > 8) samples.shift()
}

function releaseVelocity(samples: DragSample[], endY: number) {
  const endTime = performance.now()
  const anchor =
    samples.find((sample) => endTime - sample.time <= VELOCITY_WINDOW_MS) ?? samples[0]
  if (!anchor || endTime <= anchor.time) return 0
  return (anchor.y - endY) / (endTime - anchor.time)
}

export function resolveDragTarget(
  direction: DragDirection,
  progress: number,
  upwardVelocity: number,
): SettleTarget {
  if (upwardVelocity >= FLICK_VELOCITY) return 'open'
  if (upwardVelocity <= -FLICK_VELOCITY) return 'closed'

  const openThreshold = direction === 'opening' ? COMMIT_FRACTION : 1 - COMMIT_FRACTION
  return progress >= openThreshold ? 'open' : 'closed'
}

export function useMobileSheetGesture({
  dockRef,
  sheetRef,
}: UseMobileSheetGestureOptions) {
  const [phase, setPhaseState] = useState<MobileSheetPhase>('closed')
  const phaseRef = useRef<MobileSheetPhase>('closed')
  const dragRef = useRef<DragSession>(null)
  const progressRef = useRef(0)
  const travelRef = useRef(1)
  const suppressOpenClickRef = useRef(false)
  const suppressClickTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(
    () => () => {
      clearTimeout(suppressClickTimerRef.current)
    },
    [],
  )

  function setPhase(nextPhase: MobileSheetPhase) {
    phaseRef.current = nextPhase
    setPhaseState(nextPhase)
  }

  function setProgress(progress: number) {
    const nextProgress = clampProgress(progress)
    progressRef.current = nextProgress
    dockRef.current?.style.setProperty('--stack-progress', String(nextProgress))
  }

  function measureTravel() {
    const sheet = sheetRef.current
    if (!sheet) return 1
    const height = sheet.getBoundingClientRect().height || sheet.offsetHeight
    return Math.max(1, height - CARD_PEEK_PX)
  }

  function dragProgress(session: Extract<DragSession, { kind: 'active' }>, y: number) {
    return session.direction === 'opening'
      ? clampProgress((session.startY - y) / travelRef.current)
      : clampProgress(1 - (y - session.startY) / travelRef.current)
  }

  function finishSettling(target: SettleTarget) {
    setProgress(target === 'open' ? 1 : 0)
    setPhase(target)
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  function settle(target: SettleTarget) {
    const targetProgress = target === 'open' ? 1 : 0
    const alreadyAtTarget = progressRef.current === targetProgress
    dragRef.current = null
    setProgress(targetProgress)
    if (alreadyAtTarget || prefersReducedMotion()) {
      finishSettling(target)
      return
    }

    setPhase(target === 'open' ? 'settling-open' : 'settling-closed')
  }

  function openFromTrigger() {
    if (suppressOpenClickRef.current) return
    if (phaseRef.current === 'closed') settle('open')
  }

  function close() {
    if (phaseRef.current === 'open') settle('closed')
  }

  function reset() {
    clearTimeout(suppressClickTimerRef.current)
    suppressOpenClickRef.current = false
    dragRef.current = null
    setProgress(0)
    setPhase('closed')
  }

  function beginOpeningDrag(event: ReactPointerEvent<HTMLElement>, startY: number) {
    if (!sheetRef.current || phaseRef.current !== 'closed') return

    travelRef.current = measureTravel()
    capturePointer(event.currentTarget, event.pointerId)
    suppressOpenClickRef.current = true

    const samples: DragSample[] = []
    pushSample(samples, event.clientY)
    dragRef.current = {
      kind: 'active',
      direction: 'opening',
      pointerId: event.pointerId,
      startY,
      samples,
    }
    setPhase('dragging-open')
    setProgress((startY - event.clientY) / travelRef.current)
  }

  function handleDockPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (phaseRef.current !== 'closed' || event.isPrimary === false || dragRef.current) return
    if (isInteractiveTarget(event.target)) return

    dragRef.current = {
      kind: 'pending',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    }
  }

  function handleHeaderPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (phaseRef.current !== 'open' || event.isPrimary === false || dragRef.current) return
    if (isInteractiveTarget(event.target)) return

    capturePointer(event.currentTarget, event.pointerId)
    travelRef.current = measureTravel()
    const samples: DragSample[] = []
    pushSample(samples, event.clientY)
    dragRef.current = {
      kind: 'active',
      direction: 'closing',
      pointerId: event.pointerId,
      startY: event.clientY,
      samples,
    }
    setPhase('dragging-closed')
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return

    if (drag.kind === 'pending') {
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY

      if (Math.abs(dx) >= AXIS_CLAIM_PX && Math.abs(dx) > Math.abs(dy) * AXIS_DOMINANCE) {
        dragRef.current = null
      } else if (dy <= -AXIS_CLAIM_PX && Math.abs(dy) > Math.abs(dx) * AXIS_DOMINANCE) {
        beginOpeningDrag(event, drag.startY)
      }
      return
    }

    pushSample(drag.samples, event.clientY)
    setProgress(dragProgress(drag, event.clientY))
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return

    if (drag.kind === 'pending') {
      dragRef.current = null
      return
    }

    const progress = dragProgress(drag, event.clientY)
    const target = resolveDragTarget(
      drag.direction,
      progress,
      releaseVelocity(drag.samples, event.clientY),
    )
    settle(target)

    if (drag.direction === 'opening') {
      clearTimeout(suppressClickTimerRef.current)
      suppressClickTimerRef.current = setTimeout(() => {
        suppressOpenClickRef.current = false
      }, 0)
    }
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return

    if (drag.kind === 'pending') {
      dragRef.current = null
      return
    }

    suppressOpenClickRef.current = false
    settle(drag.direction === 'opening' ? 'closed' : 'open')
  }

  function handleTransitionEnd(event: ReactTransitionEvent<HTMLElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform') return
    if (phaseRef.current === 'settling-open') finishSettling('open')
    if (phaseRef.current === 'settling-closed') finishSettling('closed')
  }

  const isOpen =
    phase === 'open' || phase === 'dragging-closed' || phase === 'settling-closed'
  const stableClose = useStableCallback(close)
  const stableReset = useStableCallback(reset)

  return {
    phase,
    isOpen,
    canOpen: phase === 'closed',
    openFromTrigger,
    close: stableClose,
    reset: stableReset,
    handleTransitionEnd,
    dockPointerHandlers: {
      onPointerDown: handleDockPointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel,
    },
    headerPointerHandlers: {
      onPointerDown: handleHeaderPointerDown,
    },
  }
}
