import { useEffect, useRef, useState } from 'react'
import { MAX_STARTS } from '../lib/starts'
import { startShapePath } from '../lib/startShapes'

interface Props {
  count: number
  focusedIndex: number | null
  placingIndex: number | null
  onFocus: (index: number) => void
  onAdd: () => void
  onRemove: (index: number) => void
}

export function StartsRail({
  count,
  focusedIndex,
  placingIndex,
  onFocus,
  onAdd,
  onRemove,
}: Props) {
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(copiedTimer.current), [])

  if (count === 0) return null
  const showAdd = count < MAX_STARTS
  const removableIndex = placingIndex === null ? focusedIndex : null

  async function share() {
    /* useUrlSync has already written the current starts into the address bar,
       so the URL itself is the share payload. */
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        /* fall through to the clipboard */
      }
    }
    await navigator.clipboard.writeText(url)
    setCopied(true)
    clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <nav className="starts-rail" aria-label="Starts">
      <div className="starts-list plate" role="list">
        <span className="starts-label" aria-hidden="true">
          Starts
        </span>
        {Array.from({ length: count }, (_, index) => {
          const selected = focusedIndex === index && placingIndex === null
          return (
            <div
              key={index}
              className={selected ? 'start-pill selected' : 'start-pill'}
              role="listitem"
            >
              <button
                type="button"
                className="start-pill-main"
                aria-label={selected ? `Start ${index + 1}, selected` : `Start ${index + 1}`}
                aria-current={selected ? 'true' : undefined}
                onClick={() => onFocus(index)}
              >
                <svg className="start-glyph" viewBox="0 0 24 24" aria-hidden="true">
                  <path className="start-shape-keyline" d={startShapePath(index)} />
                  <path className="start-shape-body" d={startShapePath(index)} />
                </svg>
              </button>
            </div>
          )
        })}
        <div className="rail-actions">
          {showAdd && (
            <button
              type="button"
              className={placingIndex !== null ? 'start-add placing' : 'start-add'}
              aria-label="Add another start"
              onClick={onAdd}
            >
              +
            </button>
          )}
          <button
            type="button"
            className="start-remove"
            aria-label={
              removableIndex === null
                ? 'Remove focused start'
                : `Remove start ${removableIndex + 1}`
            }
            disabled={removableIndex === null}
            onClick={() => {
              if (removableIndex !== null) onRemove(removableIndex)
            }}
          >
            −
          </button>
          <span className="rail-divider" aria-hidden="true" />
          <button
            type="button"
            className="start-share"
            aria-label="Share this map"
            title={copied ? 'Link copied' : 'Share this map'}
            onClick={share}
          >
            {copied ? (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="m5 10.5 3.5 3.5L15 7"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="m11.5 3.75 5 4.75-5 4.75"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M16.5 8.5H11c-4.5 0-7.25 2.9-7.75 7.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
        <span className="sr-only" role="status">
          {copied ? 'Link copied' : ''}
        </span>
      </div>
    </nav>
  )
}
