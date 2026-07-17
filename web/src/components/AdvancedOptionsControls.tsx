import { useId } from 'react'
import {
  type AdvancedIntervalMinutes,
  type AdvancedOptionsAction,
  type AdvancedOptionsValue,
  type AdvancedScaleMaximum,
  type AdvancedSelectionMode,
} from '../lib/advancedOptions'

interface AdvancedOptionsControlsProps {
  value: AdvancedOptionsValue
  disabled: boolean
  onAction: (action: AdvancedOptionsAction) => void
}

const INTERVALS: readonly AdvancedIntervalMinutes[] = [1, 5, 15]
const SCALE_MAXIMUMS: readonly AdvancedScaleMaximum[] = [90, 150]
const SELECTION_MODES: readonly AdvancedSelectionMode[] = ['within', 'between']

export function AdvancedOptionsControls({
  value,
  disabled,
  onAction,
}: AdvancedOptionsControlsProps) {
  const idPrefix = useId()

  return (
    <div className={`advanced-options-body${disabled ? ' is-disabled' : ''}`}>
      {disabled && (
        <p className="advanced-options-mode-note" role="note">
          These options apply to Boundary Mode. Return to Boundary Mode to edit them.
        </p>
      )}

      <fieldset className="advanced-options-section" disabled={disabled}>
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
                disabled={disabled}
                checked={value.intervalMinutes === interval}
                onChange={() => onAction({ type: 'intervalChanged', intervalMinutes: interval })}
              />
              <span>{interval} min</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="advanced-options-section" disabled={disabled}>
        <legend>Travel-time range</legend>
        <p className="advanced-options-description">
          Choose how far the slider extends.
        </p>
        <div className="advanced-options-segments">
          {SCALE_MAXIMUMS.map((scaleMaximumMinutes) => (
            <label className="advanced-options-segment" key={scaleMaximumMinutes}>
              <input
                type="radio"
                name={`${idPrefix}-scale-maximum`}
                value={scaleMaximumMinutes}
                disabled={disabled}
                checked={value.scaleMaximumMinutes === scaleMaximumMinutes}
                onChange={() =>
                  onAction({
                    type: 'scaleMaximumChanged',
                    scaleMaximumMinutes,
                  })
                }
              />
              <span>{scaleMaximumMinutes} min</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="advanced-options-section" disabled={disabled}>
        <legend>Travel-time selection</legend>
        <p className="advanced-options-description">
          Between excludes the lower limit and includes the upper limit.
        </p>
        <div className="advanced-options-segments">
          {SELECTION_MODES.map((mode) => (
            <label className="advanced-options-segment" key={mode}>
              <input
                type="radio"
                name={`${idPrefix}-selection-mode`}
                value={mode}
                disabled={disabled}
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
            <p className="advanced-options-description">Show how much of Singapore is shaded.</p>
          </div>
          <label className="advanced-options-switch">
            <span className="sr-only">Show area percentage</span>
            <input
              type="checkbox"
              role="switch"
              disabled={disabled}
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
      </section>
    </div>
  )
}
