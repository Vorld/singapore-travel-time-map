import {
  useEffect,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PropsWithChildren,
} from 'react'

interface Props {
  open: boolean
  onClose: () => void
}

interface ExternalLinkProps extends PropsWithChildren {
  href: string
  allowWrap?: boolean
}

function ExternalLink({ href, allowWrap = false, children }: ExternalLinkProps) {
  return (
    <a
      className={allowWrap ? 'external-link external-link-wrap' : 'external-link'}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
      <svg
        className="external-link-icon"
        width="10"
        height="10"
        viewBox="0 0 10 10"
        fill="none"
        aria-hidden="true"
      >
        <path d="M3 1h6v6M9 1 1 9" stroke="currentColor" strokeLinecap="round" />
      </svg>
    </a>
  )
}

function CoffeeIcon() {
  return (
    <svg
      className="coffee-icon"
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 6.25h7.75v3.5A2.25 2.25 0 0 1 8.5 12H5.25A2.25 2.25 0 0 1 3 9.75v-3.5Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M10.75 7.25h1a1.5 1.5 0 0 1 0 3h-1M5.25 4.5c-.75-.75.75-1.25 0-2M8.25 4.5c-.75-.75.75-1.25 0-2"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  )
}

function showDialog(dialog: HTMLDialogElement) {
  if (typeof dialog.showModal === 'function') {
    dialog.showModal()
    return
  }
  // jsdom does not implement the dialog methods; retaining the open attribute
  // keeps component tests faithful to the browser-visible state.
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

export function AboutDialog({ open, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      showDialog(dialog)
      closeButtonRef.current?.focus()
    } else if (!open && dialog.open) {
      hideDialog(dialog)
    }
  }, [open])

  function restoreFocus() {
    const returnFocus = returnFocusRef.current
    returnFocusRef.current = null
    if (returnFocus?.isConnected) returnFocus.focus()
  }

  function dismissFromBackdrop(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      id="about-dialog"
      className="about-dialog"
      aria-labelledby="about-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={() => {
        onClose()
        restoreFocus()
      }}
      onClick={dismissFromBackdrop}
    >
      <article className="about-panel plate">
        <header className="about-header">
          <h2 id="about-title">About this map</h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="about-close"
            aria-label="Close About"
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path
                d="m3.5 3.5 11 11m0-11-11 11"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        <div className="about-body">
          <div className="about-introduction">
            <p>
              Singapore may be small, but distance only tells part of the story. A place that looks
              far away can be surprisingly convenient by public transport, while somewhere nearby
              can be annoyingly awkward to reach.
            </p>
            <p>
              I first came across Anthony Castrio’s{' '}
              <ExternalLink href="https://castrio.me/nyc/" allowWrap>
                <cite>Transit Time Cartogram for the New York City Subway</cite>
              </ExternalLink>{' '}
              and loved how it visualised travel times by public transport. I went looking for
              something similar for Singapore. When I couldn't find one, I decided to make it
              myself.
            </p>
            <p>
              This map is built around answering one question for the average commuter—and
              answering it well:
            </p>
            <p className="about-question">
              Where can I get to in Singapore within this amount of time?
            </p>
            <p>
              Start with one place to understand how well connected it really is, or add more
              starting points to find places everyone can reach.
            </p>
          </div>

          <section className="about-section" aria-labelledby="about-how">
            <h3 id="about-how">How it works</h3>
            <p>
              Behind the map, I precomputed door-to-door travel times from a grid of points across
              Singapore using{' '}
              <ExternalLink href="https://github.com/conveyal/r5">RAPTOR</ExternalLink>, a
              public-transport routing algorithm. When you place a pin, the app fetches a tiny file
              containing those results and draws the reachable area in your browser.
            </p>
            <p>
              The app and transit feed are both open source. You can explore the{' '}
              <ExternalLink href="https://github.com/Vorld/singapore-travel-time-map">
                source code
              </ExternalLink>{' '}
              or dig into the{' '}
              <ExternalLink href="https://github.com/Vorld/singapore-gtfs">
                transit data and methods
              </ExternalLink>.
            </p>
            <p>
              The results are modelled estimates for a typical weekday rather than live journey
              times. This is an independent project and is not affiliated with LTA or any transport
              operator.
            </p>
          </section>

          <section className="about-section" aria-labelledby="about-maker">
            <h3 id="about-maker">About me</h3>
            <p>
              Hi, I’m Kulkarni Venugopal—Venu for short.
            </p>
            <p>
              I grew up in a wee little corner of Bukit Batok, riding the North-South Line and taking
              bus 106. When the Downtown Line arrived, the island suddenly felt smaller and my world
              got bigger. Public transport has been one of the most important parts of my life, and
              I’m fascinated by how it shapes the way we move, live, and interact with our cities.
            </p>
            <p>
              It's no wonder, then, that I’m rarely more than one question away from launching into
              a tedious ramble about public transport and urban development. This map was a fun way
              to channel all that energy into something tangible.
            </p>
            <p>
              These days, I study Computer Science at NUS and spend the rest of my time messing
              around with code, writing, photography, and music. You can see what else I’m up to at{' '}
              <ExternalLink href="https://venugopal.net">venugopal.net</ExternalLink>, connect with
              me on{' '}
              <ExternalLink href="https://linkedin.com/in/KulkarniVenugopal">
                LinkedIn
              </ExternalLink>, or tell me your story in an{' '}
              <a href="mailto:KulkarniVenugopal@outlook.com">email</a>.
            </p>
          </section>

          <section className="about-section" aria-labelledby="about-feedback">
            <h3 id="about-feedback">
              Feedback <span className="about-ampersand">&amp;</span> support
            </h3>
            <p>
              If something is broken, a travel time looks wrong, or you have an idea, please{' '}
              <ExternalLink href="https://github.com/Vorld/singapore-travel-time-map/issues/new/choose">
                open a GitHub issue
              </ExternalLink>{' '}
              or <a href="mailto:KulkarniVenugopal@outlook.com">email me</a>. Do include the map
              URL—it captures your starting points and travel time, which makes the report much
              easier to investigate.
            </p>
            <p>
              If this map has been useful and you’d like to support it, you can{' '}
              <ExternalLink href="https://www.buymeacoffee.com/venugopal">
                <CoffeeIcon />
                buy me a coffee
              </ExternalLink>.
            </p>
          </section>

          <section className="about-section" aria-labelledby="about-credits">
            <h3 id="about-credits">
              Data <span className="about-ampersand">&amp;</span> credits
            </h3>
            <ul className="about-credits">
              <li>
                Map &amp; address search:{' '}
                <ExternalLink href="https://www.onemap.gov.sg/">OneMap</ExternalLink> ©{' '}
                <ExternalLink href="https://www.sla.gov.sg/">
                  Singapore Land Authority
                </ExternalLink>
              </li>
              <li>
                Transit schedules:{' '}
                <ExternalLink href="https://datamall.lta.gov.sg">LTA DataMall</ExternalLink>,
                operator sources, and community contributions, assembled in{' '}
                <ExternalLink href="https://github.com/Vorld/singapore-gtfs">
                  Singapore GTFS
                </ExternalLink>
              </li>
              <li>
                Walking network:{' '}
                <ExternalLink href="https://www.openstreetmap.org/copyright">
                  OpenStreetMap contributors
                </ExternalLink>
              </li>
              <li>
                Typography: LTA Identity via{' '}
                <ExternalLink href="https://github.com/jglim/IdentityFont">
                  IdentityFont
                </ExternalLink>, and{' '}
                <ExternalLink href="https://befonts.com/stroudley-font-family.html">
                  Stroudley
                </ExternalLink>
              </li>
            </ul>
          </section>
        </div>
      </article>
    </dialog>
  )
}
