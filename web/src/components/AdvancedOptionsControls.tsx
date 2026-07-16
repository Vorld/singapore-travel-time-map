import { useId } from 'react'
import {
  type AdvancedIntervalMinutes,
  type AdvancedOptionsAction,
  type AdvancedOptionsValue,
  type AdvancedSelectionMode,
} from '../lib/advancedOptions'

interface AdvancedOptionsControlsProps {
  value: AdvancedOptionsValue
  onAction: (action: AdvancedOptionsAction) => void
}

const INTERVALS: readonly AdvancedIntervalMinutes[] = [1, 5, 15]
const SELECTION_MODES: readonly AdvancedSelectionMode[] = ['within', 'between']

export function AdvancedOptionsControls({ value, onAction }: AdvancedOptionsControlsProps) {
  const idPrefix = useId()

  return (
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
                onChange={() => onAction({ type: 'intervalChanged', intervalMinutes: interval })}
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
                onChange={() => onAction({ type: 'selectionModeChanged', selectionMode: mode })}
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
            <p className="advanced-options-description">Show how much of Singapore is reachable.</p>
          </div>
          <label className="advanced-options-switch">
            <span className="sr-only">Show area percentage</span>
            <input
              type="checkbox"
              role="switch"
              checked={value.showAreaPercentage}
              onChange={(event) =>
                onAction({
                  type: 'areaPercentageVisibilityChanged',
                  visible: event.currentTarget.checked,
                })
              }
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
  )
}
