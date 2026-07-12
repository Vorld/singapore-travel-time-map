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
  if (count === 0) return null
  const showAdd = count < MAX_STARTS
  const removableIndex = placingIndex === null ? focusedIndex : null

  return (
    <nav className="starts-rail" aria-label="Starts">
      <div className="starts-list plate" role="list">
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
            removableIndex === null ? 'Remove focused start' : `Remove start ${removableIndex + 1}`
          }
          disabled={removableIndex === null}
          onClick={() => {
            if (removableIndex !== null) onRemove(removableIndex)
          }}
        >
          −
        </button>
      </div>
    </nav>
  )
}
