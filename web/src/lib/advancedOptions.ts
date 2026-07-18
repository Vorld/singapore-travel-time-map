import {
  DEFAULT_INTERVAL_MINUTES,
  DEFAULT_MINIMUM_MINUTES,
  DEFAULT_SCALE_MAXIMUM_MINUTES,
  type TravelTimeIntervalMinutes,
  type TravelTimeScaleMaximum,
  type TravelTimeSelectionMode,
} from './timeSelection'

export type AdvancedIntervalMinutes = TravelTimeIntervalMinutes

export type AdvancedSelectionMode = TravelTimeSelectionMode

export type AdvancedScaleMaximum = TravelTimeScaleMaximum

export interface AdvancedOptionsValue {
  intervalMinutes: AdvancedIntervalMinutes
  scaleMaximumMinutes: AdvancedScaleMaximum
  selectionMode: AdvancedSelectionMode
  minimumMinutes: number
  showAreaPercentage: boolean
}

export const DEFAULT_ADVANCED_OPTIONS: AdvancedOptionsValue = {
  intervalMinutes: DEFAULT_INTERVAL_MINUTES,
  scaleMaximumMinutes: DEFAULT_SCALE_MAXIMUM_MINUTES,
  selectionMode: 'within',
  minimumMinutes: DEFAULT_MINIMUM_MINUTES,
  showAreaPercentage: false,
}

export type AdvancedOptionsAction =
  | { type: 'intervalChanged'; intervalMinutes: AdvancedIntervalMinutes }
  | { type: 'scaleMaximumChanged'; scaleMaximumMinutes: AdvancedScaleMaximum }
  | { type: 'selectionModeChanged'; selectionMode: AdvancedSelectionMode }
  | { type: 'minimumMinutesChanged'; minimumMinutes: number }
  | { type: 'areaPercentageVisibilityChanged'; visible: boolean }

export function advancedOptionsReducer(
  state: AdvancedOptionsValue,
  action: AdvancedOptionsAction,
): AdvancedOptionsValue {
  switch (action.type) {
    case 'intervalChanged':
      return { ...state, intervalMinutes: action.intervalMinutes }
    case 'scaleMaximumChanged':
      return { ...state, scaleMaximumMinutes: action.scaleMaximumMinutes }
    case 'selectionModeChanged':
      return { ...state, selectionMode: action.selectionMode }
    case 'minimumMinutesChanged':
      return { ...state, minimumMinutes: action.minimumMinutes }
    case 'areaPercentageVisibilityChanged':
      return { ...state, showAreaPercentage: action.visible }
  }
}
