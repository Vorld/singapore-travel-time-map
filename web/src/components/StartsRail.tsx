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
  if (count === 0) return null
  const showAdd = count < MAX_STARTS

  return (
    <nav className="starts-rail plate" aria-label="Starts">
      <div className="starts-list" role="list">
        {Array.from({ length: count }, (_, index) => {
          const selected = focusedIndex === index && placingIndex === null
          const solo = count === 1
          return (
            <div
              key={index}
              className={[
                'start-pill',
                selected ? 'selected' : '',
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
                onClick={() => onFocus(index)}
              >
                {solo ? <span className="start-solo-dot" aria-hidden="true" /> : index + 1}
              </button>
              {selected && (
                <button
                  type="button"
                  className="start-remove"
                  aria-label={`Remove start ${index + 1}`}
                  onClick={() => onRemove(index)}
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
