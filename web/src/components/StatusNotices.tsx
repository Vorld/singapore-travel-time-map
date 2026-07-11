import type { Status } from '../lib/appState'
import { ErrorState } from './ErrorState'

interface Props {
  status: Status
  error: string
  loadingStartIndex: number | null
  placingIndex: number | null
  startsCount: number
  minutes: number
  noSharedArea: boolean
}

export function StatusNotices({
  status,
  error,
  loadingStartIndex,
  placingIndex,
  startsCount,
  minutes,
  noSharedArea,
}: Props) {
  const showPlacement = placingIndex !== null && status !== 'loading' && status !== 'error'

  return (
    <>
      {status === 'loading' && (
        <div className="notice plate" role="status">
          {loadingStartIndex !== null && loadingStartIndex > 0
            ? 'Mapping the new start…'
            : 'Mapping where you can get to…'}
          <span className="loading-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </div>
      )}
      {status === 'error' && <ErrorState message={error} />}
      {showPlacement && (
        <div className="notice plate" role="status">
          {placingIndex === 1 ? (
            <>
              <strong>Find common ground</strong>
              <p>
                Pin where a friend is starting from. The map shades only what you can both reach
                within the selected time — handy for finding somewhere to meet. You can add up to 4
                pins.
              </p>
            </>
          ) : (
            'Tap the map to pin another start.'
          )}
        </div>
      )}
      {startsCount >= 2 && noSharedArea && (
        <div className="notice plate" role="status">
          {`Nowhere is within ${minutes} min of every start. Try a longer travel time.`}
        </div>
      )}
    </>
  )
}
