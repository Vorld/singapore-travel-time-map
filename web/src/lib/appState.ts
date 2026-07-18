import {
  advancedOptionsReducer,
  DEFAULT_ADVANCED_OPTIONS,
  type AdvancedOptionsAction,
  type AdvancedOptionsValue,
} from './advancedOptions'
import { MAX_STARTS, type Start } from './starts'
import {
  boundsForBetweenMode,
  clampBetweenMaximum,
  clampBetweenMinimum,
  normalizedMaximumMinutes,
  normalizedSelectionBounds,
  type TravelTimeIntervalMinutes,
  type TravelTimeScaleMaximum,
  type TravelTimeSelectionMode,
} from './timeSelection'
import type { UrlView } from './url'

export type Status = 'idle' | 'loading' | 'ready' | 'error'

export interface AppState {
  starts: Start[]
  focusedIndex: number
  placingIndex: number | null
  loadingStartIndex: number | null
  status: Status
  error: string
  minutes: number
  view: UrlView
  advancedOptions: AdvancedOptionsValue
}

export type AppAction =
  | {
      type: 'bootstrapStarted'
      minutes: number
      view: UrlView
      intervalMinutes: TravelTimeIntervalMinutes
      scaleMaximumMinutes: TravelTimeScaleMaximum
      selectionMode: TravelTimeSelectionMode
      minimumMinutes: number
      showAreaPercentage: boolean
    }
  | { type: 'bootstrapSucceeded'; starts: Start[] }
  | { type: 'startLoadStarted'; index: number }
  | { type: 'startLoadSucceeded'; index: number; start: Start }
  | { type: 'selectionFailed'; message: string }
  | { type: 'reportError'; message: string }
  | { type: 'addStart' }
  | { type: 'focusStart'; index: number }
  | { type: 'removeStart'; index: number }
  | { type: 'setMinutes'; minutes: number }
  | { type: 'toggleView' }
  | { type: 'advancedOptionsChanged'; action: AdvancedOptionsAction }

export const INITIAL_APP_STATE: AppState = {
  starts: [],
  focusedIndex: 0,
  placingIndex: null,
  loadingStartIndex: null,
  status: 'idle',
  error: '',
  minutes: 45,
  view: 'reach',
  advancedOptions: DEFAULT_ADVANCED_OPTIONS,
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'bootstrapStarted':
      return beginBootstrap(state, action)
    case 'bootstrapSucceeded':
      return finishBootstrap(state, action.starts)
    case 'startLoadStarted':
      return { ...state, loadingStartIndex: action.index, status: 'loading', error: '' }
    case 'startLoadSucceeded':
      return finishStartLoad(state, action.index, action.start)
    case 'selectionFailed':
      return {
        ...state,
        placingIndex: null,
        loadingStartIndex: null,
        status: 'error',
        error: action.message,
      }
    case 'reportError':
      return { ...state, status: 'error', error: action.message }
    case 'addStart':
      return beginAddingStart(state)
    case 'focusStart':
      return focusStart(state, action.index)
    case 'removeStart':
      return removeStart(state, action.index)
    case 'setMinutes':
      return setMaximumMinutes(state, action.minutes)
    case 'toggleView':
      return { ...state, view: state.view === 'heatmap' ? 'reach' : 'heatmap' }
    case 'advancedOptionsChanged':
      return applyAdvancedOptionsAction(state, action.action)
  }
}

function beginBootstrap(
  state: AppState,
  action: Extract<AppAction, { type: 'bootstrapStarted' }>,
): AppState {
  const bounds =
    action.selectionMode === 'between'
      ? boundsForBetweenMode(
          action.minimumMinutes,
          action.minutes,
          action.intervalMinutes,
          action.scaleMaximumMinutes,
        )
      : {
          minimumMinutes: normalizedMaximumMinutes(
            action.minimumMinutes,
            action.intervalMinutes,
            action.scaleMaximumMinutes,
          ),
          maximumMinutes: normalizedMaximumMinutes(
            action.minutes,
            action.intervalMinutes,
            action.scaleMaximumMinutes,
          ),
        }

  return {
    ...state,
    minutes: bounds.maximumMinutes,
    view: action.view,
    status: 'loading',
    error: '',
    advancedOptions: {
      ...state.advancedOptions,
      intervalMinutes: action.intervalMinutes,
      scaleMaximumMinutes: action.scaleMaximumMinutes,
      selectionMode: action.selectionMode,
      minimumMinutes: bounds.minimumMinutes,
      showAreaPercentage: action.showAreaPercentage,
    },
  }
}

function setMaximumMinutes(state: AppState, minutes: number): AppState {
  const intervalMinutes = state.advancedOptions.intervalMinutes
  const scaleMaximumMinutes = state.advancedOptions.scaleMaximumMinutes
  const normalizedMinutes = normalizedMaximumMinutes(
    minutes,
    intervalMinutes,
    scaleMaximumMinutes,
  )
  return {
    ...state,
    minutes:
      state.advancedOptions.selectionMode === 'between'
        ? clampBetweenMaximum(
            normalizedMinutes,
            state.advancedOptions.minimumMinutes,
            intervalMinutes,
            scaleMaximumMinutes,
          )
        : normalizedMinutes,
  }
}

function applyAdvancedOptionsAction(
  state: AppState,
  action: AdvancedOptionsAction,
): AppState {
  if (action.type === 'intervalChanged') {
    const bounds = normalizedSelectionBounds(
      {
        mode: state.advancedOptions.selectionMode,
        minimumMinutes: state.advancedOptions.minimumMinutes,
        maximumMinutes: state.minutes,
      },
      action.intervalMinutes,
      state.advancedOptions.scaleMaximumMinutes,
    )
    return {
      ...state,
      minutes: bounds.maximumMinutes,
      advancedOptions: {
        ...advancedOptionsReducer(state.advancedOptions, action),
        minimumMinutes: bounds.minimumMinutes,
      },
    }
  }

  if (action.type === 'scaleMaximumChanged') {
    const bounds = normalizedSelectionBounds(
      {
        mode: state.advancedOptions.selectionMode,
        minimumMinutes: state.advancedOptions.minimumMinutes,
        maximumMinutes: state.minutes,
      },
      state.advancedOptions.intervalMinutes,
      action.scaleMaximumMinutes,
    )
    return {
      ...state,
      minutes: bounds.maximumMinutes,
      advancedOptions: {
        ...advancedOptionsReducer(state.advancedOptions, action),
        minimumMinutes: bounds.minimumMinutes,
      },
    }
  }

  if (action.type === 'selectionModeChanged' && action.selectionMode === 'between') {
    const bounds = boundsForBetweenMode(
      state.advancedOptions.minimumMinutes,
      state.minutes,
      state.advancedOptions.intervalMinutes,
      state.advancedOptions.scaleMaximumMinutes,
    )
    return {
      ...state,
      minutes: bounds.maximumMinutes,
      advancedOptions: {
        ...advancedOptionsReducer(state.advancedOptions, action),
        minimumMinutes: bounds.minimumMinutes,
      },
    }
  }

  if (
    action.type === 'minimumMinutesChanged' &&
    state.advancedOptions.selectionMode === 'between'
  ) {
    return {
      ...state,
      advancedOptions: advancedOptionsReducer(state.advancedOptions, {
        ...action,
        minimumMinutes: clampBetweenMinimum(
          action.minimumMinutes,
          state.minutes,
          state.advancedOptions.intervalMinutes,
          state.advancedOptions.scaleMaximumMinutes,
        ),
      }),
    }
  }

  return {
    ...state,
    advancedOptions: advancedOptionsReducer(state.advancedOptions, action),
  }
}

function finishBootstrap(state: AppState, starts: Start[]): AppState {
  return {
    ...state,
    starts,
    focusedIndex: 0,
    placingIndex: null,
    loadingStartIndex: null,
    status: starts.length === 0 ? 'idle' : 'ready',
    error: '',
  }
}

function finishStartLoad(state: AppState, index: number, start: Start): AppState {
  const starts = state.starts.slice()
  if (index >= starts.length) starts.push(start)
  else starts[index] = start
  return {
    ...state,
    starts,
    focusedIndex: index,
    placingIndex: null,
    loadingStartIndex: null,
    status: 'ready',
    error: '',
  }
}

function beginAddingStart(state: AppState): AppState {
  if (state.starts.length >= MAX_STARTS) return state
  const index = state.starts.length
  return {
    ...state,
    focusedIndex: index,
    placingIndex: index,
    loadingStartIndex: null,
    status: index === 0 ? 'idle' : 'ready',
    error: '',
  }
}

function focusStart(state: AppState, index: number): AppState {
  if (index < 0 || index >= state.starts.length) return state
  return {
    ...state,
    focusedIndex: index,
    placingIndex: null,
    loadingStartIndex: null,
    status: 'ready',
    error: '',
  }
}

function removeStart(state: AppState, index: number): AppState {
  if (index < 0 || index >= state.starts.length) return state
  const starts = state.starts.filter((_, candidateIndex) => candidateIndex !== index)
  return {
    ...state,
    starts,
    focusedIndex: starts.length === 0 ? 0 : Math.min(index, starts.length - 1),
    placingIndex: null,
    loadingStartIndex: null,
    status: starts.length === 0 ? 'idle' : 'ready',
    error: '',
  }
}
