import { useEffect, useState } from 'react'

const MAX_STARTS = 4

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
  const [removeOpenIndex, setRemoveOpenIndex] = useState<number | null>(null)

  useEffect(() => {
    setRemoveOpenIndex(null)
  }, [count, focusedIndex, placingIndex])

  if (count === 0) return null
  const showAdd = count < MAX_STARTS

  function selectStart(index: number, selected: boolean) {
    if (selected) {
      setRemoveOpenIndex((current) => (current === index ? null : index))
      return
    }
    setRemoveOpenIndex(null)
    onFocus(index)
  }

  function removeStart(index: number) {
    setRemoveOpenIndex(null)
    onRemove(index)
  }

  return (
    <nav className="starts-rail" aria-label="Starts">
      <div className="starts-list plate" role="list">
        {Array.from({ length: count }, (_, index) => {
          const selected = focusedIndex === index && placingIndex === null
          const solo = count === 1
          return (
            <div
              key={index}
              className={[
                'start-pill',
                selected ? 'selected' : '',
                removeOpenIndex === index ? 'remove-open' : '',
                solo ? 'solo' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              role="listitem"
            >
              <button
                type="button"
                className="start-pill-main"
                aria-label={selected ? `Start ${index + 1}, selected` : `Start ${index + 1}`}
                aria-current={selected ? 'true' : undefined}
                aria-expanded={selected ? removeOpenIndex === index : undefined}
                onClick={() => selectStart(index, selected)}
              >
                {solo ? <span className="start-solo-dot" aria-hidden="true" /> : index + 1}
              </button>
              {selected && removeOpenIndex === index && (
                <button
                  type="button"
                  className="start-remove"
                  aria-label={`Remove start ${index + 1}`}
                  onClick={() => removeStart(index)}
                />
              )}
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
      </div>
    </nav>
  )
}
