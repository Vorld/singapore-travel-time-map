import {
  DEFAULT_MINIMUM_MINUTES,
  type TravelTimeSelectionMode,
} from './timeSelection'

export type AdvancedIntervalMinutes = 1 | 5 | 15

export type AdvancedSelectionMode = TravelTimeSelectionMode

export interface AdvancedOptionsValue {
  intervalMinutes: AdvancedIntervalMinutes
  selectionMode: AdvancedSelectionMode
  minimumMinutes: number
  showAreaPercentage: boolean
}

export const DEFAULT_ADVANCED_OPTIONS: AdvancedOptionsValue = {
  intervalMinutes: 15,
  selectionMode: 'within',
  minimumMinutes: DEFAULT_MINIMUM_MINUTES,
  showAreaPercentage: false,
}

export type AdvancedOptionsAction =
  | { type: 'intervalChanged'; intervalMinutes: AdvancedIntervalMinutes }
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
    case 'selectionModeChanged':
      return { ...state, selectionMode: action.selectionMode }
    case 'minimumMinutesChanged':
      return { ...state, minimumMinutes: action.minimumMinutes }
    case 'areaPercentageVisibilityChanged':
      return { ...state, showAreaPercentage: action.visible }
  }
}
