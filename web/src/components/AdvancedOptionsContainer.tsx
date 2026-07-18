import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEventHandler,
  type ReactNode,
  type RefObject,
} from 'react'
import { useMobileSheetGesture } from '../hooks/useMobileSheetGesture'

interface AdvancedOptionsContainerProps {
  controls: ReactNode
  children: ReactNode
}

interface AdvancedOptionsPanelProps {
  titleId: string
  closeButtonRef: RefObject<HTMLButtonElement | null>
  mobile?: boolean
  onClose: () => void
  onHeaderPointerDown?: PointerEventHandler<HTMLElement>
  children: ReactNode
}

const DESKTOP_QUERY = '(min-width: 64rem)'

function readDesktopLayout() {
  return window.matchMedia(DESKTOP_QUERY).matches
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

function AdvancedOptionsPanel({
  titleId,
  closeButtonRef,
  mobile = false,
  onClose,
  onHeaderPointerDown,
  children,
}: AdvancedOptionsPanelProps) {
  return (
    <article className="advanced-options-panel plate">
      <header
        className={`advanced-options-header${mobile ? ' advanced-options-swipe-header' : ''}`}
        onPointerDown={onHeaderPointerDown}
      >
        {mobile && <span className="advanced-options-sheet-grabber" aria-hidden="true" />}
        <h2 id={titleId}>Advanced options</h2>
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
      {children}
    </article>
  )
}

export function AdvancedOptionsContainer({
  controls,
  children,
}: AdvancedOptionsContainerProps) {
  const instanceId = useId()
  const [isDesktop, setIsDesktop] = useState(readDesktopLayout)
  const [desktopOpen, setDesktopOpen] = useState(false)
  const dockRef = useRef<HTMLDivElement>(null)
  const mobileSheetRef = useRef<HTMLElement>(null)
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const desktopTriggerRef = useRef<HTMLButtonElement>(null)
  const mobileCloseRef = useRef<HTMLButtonElement>(null)
  const desktopCloseRef = useRef<HTMLButtonElement>(null)
  const wasOpenRef = useRef(false)
  const {
    phase: mobilePhase,
    isOpen: mobileOpen,
    canOpen: canOpenMobile,
    openFromTrigger: openMobile,
    close: closeMobile,
    reset: resetMobile,
    handleTransitionEnd: handleMobileTransitionEnd,
    dockPointerHandlers,
    headerPointerHandlers,
  } = useMobileSheetGesture({ dockRef, sheetRef: mobileSheetRef })
  const isOpen = isDesktop ? desktopOpen : mobileOpen

  useEffect(() => {
    const mediaQuery = window.matchMedia(DESKTOP_QUERY)

    function handleBreakpointChange(event: MediaQueryListEvent) {
      resetMobile()
      setDesktopOpen(false)
      setIsDesktop(event.matches)
    }

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleBreakpointChange)
      return () => mediaQuery.removeEventListener('change', handleBreakpointChange)
    }

    mediaQuery.addListener?.(handleBreakpointChange)
    return () => mediaQuery.removeListener?.(handleBreakpointChange)
  }, [resetMobile])

  useEffect(() => {
    if (!isOpen) return

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (isDesktop) setDesktopOpen(false)
      else closeMobile()
    }

    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [closeMobile, isDesktop, isOpen])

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

  const mobileIdPrefix = `${instanceId}-advanced-options-mobile`
  const desktopIdPrefix = `${instanceId}-advanced-options-desktop`

  return (
    <>
      <div
        ref={dockRef}
        className={isDesktop ? 'slider-dock' : 'slider-dock advanced-card-stack'}
        data-sheet-phase={isDesktop ? undefined : mobilePhase}
        {...(!isDesktop ? dockPointerHandlers : {})}
      >
        {!isDesktop && (
          <div className="advanced-card-stage">
            <section
              ref={mobileSheetRef}
              id={`${mobileIdPrefix}-card`}
              className="advanced-options-mobile-card"
              role="dialog"
              aria-modal="false"
              aria-labelledby={`${mobileIdPrefix}-title`}
              aria-hidden={!mobileOpen}
              inert={!mobileOpen ? true : undefined}
              onTransitionEnd={handleMobileTransitionEnd}
            >
              <AdvancedOptionsPanel
                titleId={`${mobileIdPrefix}-title`}
                closeButtonRef={mobileCloseRef}
                mobile
                onClose={closeMobile}
                onHeaderPointerDown={headerPointerHandlers.onPointerDown}
              >
                {controls}
              </AdvancedOptionsPanel>
            </section>
          </div>
        )}
        <div className="slider-front-card">
          {!isDesktop && (
            <button
              ref={mobileTriggerRef}
              type="button"
              className="advanced-card-open-hitbox"
              data-sheet-drag-handle
              aria-label="Open advanced options"
              aria-controls={`${mobileIdPrefix}-card`}
              aria-expanded={mobileOpen}
              aria-hidden={mobileOpen}
              tabIndex={canOpenMobile ? 0 : -1}
              onClick={openMobile}
            />
          )}
          {children}
        </div>
      </div>

      {isDesktop && (
        <div className={`advanced-options-desktop${desktopOpen ? ' is-open' : ''}`}>
          <button
            ref={desktopTriggerRef}
            type="button"
            className="advanced-options-desktop-trigger"
            aria-controls={`${desktopIdPrefix}-drawer`}
            aria-expanded={desktopOpen}
            onClick={() => setDesktopOpen((open) => !open)}
          >
            Advanced
          </button>

          {desktopOpen && (
            <aside
              id={`${desktopIdPrefix}-drawer`}
              className="advanced-options-drawer"
              role="dialog"
              aria-modal="false"
              aria-labelledby={`${desktopIdPrefix}-title`}
            >
              <AdvancedOptionsPanel
                titleId={`${desktopIdPrefix}-title`}
                closeButtonRef={desktopCloseRef}
                onClose={() => setDesktopOpen(false)}
              >
                {controls}
              </AdvancedOptionsPanel>
            </aside>
          )}
        </div>
      )}
    </>
  )
}
