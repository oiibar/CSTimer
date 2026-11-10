import { type PayloadAction, createSlice } from '@reduxjs/toolkit'
import { type Puzzle, isPuzzle } from '@/lib/puzzles'

/**
 * Per-device preferences. These are conveniences, not data: they live in
 * localStorage and the app works the same when storage is unavailable.
 */
export interface Preferences {
  puzzle: Puzzle
  inspection: boolean
  /** Show only "solving" while the timer runs (some cubers find the count distracting). */
  hideTimeWhileRunning: boolean
}

const STORAGE_KEY = 'cstimer:preferences'
export const defaultPreferences: Preferences = {
  puzzle: '333',
  inspection: false,
  hideTimeWhileRunning: false,
}

export function loadPreferences(): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Preferences>
    return {
      puzzle: isPuzzle(raw.puzzle) ? raw.puzzle : defaultPreferences.puzzle,
      inspection: typeof raw.inspection === 'boolean' ? raw.inspection : false,
      hideTimeWhileRunning:
        typeof raw.hideTimeWhileRunning === 'boolean' ? raw.hideTimeWhileRunning : false,
    }
  } catch {
    return defaultPreferences
  }
}

export function savePreferences(prefs: Preferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Private mode or blocked storage: preferences just won't persist.
  }
}

const preferencesSlice = createSlice({
  name: 'preferences',
  initialState: defaultPreferences,
  reducers: {
    setPuzzle: (state, action: PayloadAction<Puzzle>) => {
      state.puzzle = action.payload
    },
    setInspection: (state, action: PayloadAction<boolean>) => {
      state.inspection = action.payload
    },
    setHideTimeWhileRunning: (state, action: PayloadAction<boolean>) => {
      state.hideTimeWhileRunning = action.payload
    },
  },
})

export const { setPuzzle, setInspection, setHideTimeWhileRunning } = preferencesSlice.actions
export const preferencesReducer = preferencesSlice.reducer
