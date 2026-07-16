export type AdvancedIntervalMinutes = 1 | 5 | 15

export type AdvancedSelectionMode = 'within' | 'between'

export interface AdvancedOptionsValue {
  intervalMinutes: AdvancedIntervalMinutes
  selectionMode: AdvancedSelectionMode
  showAreaPercentage: boolean
}

export const DEFAULT_ADVANCED_OPTIONS: AdvancedOptionsValue = {
  intervalMinutes: 15,
  selectionMode: 'within',
  showAreaPercentage: false,
}

export type AdvancedOptionsAction =
  | { type: 'intervalChanged'; intervalMinutes: AdvancedIntervalMinutes }
  | { type: 'selectionModeChanged'; selectionMode: AdvancedSelectionMode }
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
    case 'areaPercentageVisibilityChanged':
      return { ...state, showAreaPercentage: action.visible }
  }
}
