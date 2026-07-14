export type AdvancedIntervalMinutes = 1|5|15 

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
