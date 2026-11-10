/**
 * The timer as a pure state machine, so its rules can be unit tested without
 * a DOM and the React hook only translates input events into machine events.
 *
 * Without inspection: idle -press-> holding -(hold time)-> ready -release-> running -press-> stopped
 * With inspection:    idle -press, release-> inspecting -press-> holding -> ready -release-> running
 *
 * Releasing before the hold time elapses goes back (a false start is
 * ignored). Inspection follows WCA rules: starting after 15 s adds +2, after
 * 17 s the solve is a DNF.
 */
export type Penalty = 'none' | 'plus2' | 'dnf'
export type Phase = 'idle' | 'inspecting' | 'holding' | 'ready' | 'running' | 'stopped'

export interface TimerState {
  phase: Phase
  /** True between a press and its release; filters key repeat and the stopping press. */
  pressed: boolean
  /** A press in idle/stopped with inspection on; its release starts inspection. */
  armed: boolean
  pressAt: number | null
  inspectionStart: number | null
  startAt: number | null
  /** Penalty earned during inspection, applied to the solve when it ends. */
  inspectionPenalty: Penalty
  /** Last finished solve (raw time in ms). */
  result: { timeMs: number; penalty: Penalty } | null
}

export interface TimerOptions {
  inspection: boolean
  holdMs: number
}

export type TimerEvent =
  | { type: 'press'; at: number }
  | { type: 'release'; at: number }
  | { type: 'tick'; at: number }
  | { type: 'cancel' }

export const INSPECTION_MS = 15_000
export const INSPECTION_DNF_MS = 17_000
export const DEFAULT_HOLD_MS = 300

export const initialTimerState: TimerState = {
  phase: 'idle',
  pressed: false,
  armed: false,
  pressAt: null,
  inspectionStart: null,
  startAt: null,
  inspectionPenalty: 'none',
  result: null,
}

export function inspectionPenalty(elapsedMs: number): Penalty {
  if (elapsedMs > INSPECTION_DNF_MS) return 'dnf'
  if (elapsedMs > INSPECTION_MS) return 'plus2'
  return 'none'
}

/** Phase to return to when a hold is abandoned. */
const restingPhase = (s: TimerState): Phase =>
  s.inspectionStart !== null ? 'inspecting' : s.result ? 'stopped' : 'idle'

export function timerReducer(state: TimerState, event: TimerEvent, opts: TimerOptions): TimerState {
  switch (event.type) {
    case 'cancel':
      // Escape abandons the current attempt; a running solve is discarded.
      return { ...initialTimerState, result: state.phase === 'running' ? null : state.result }

    case 'press': {
      if (state.pressed) return state // key repeat
      const pressed = { ...state, pressed: true }
      switch (state.phase) {
        case 'running': {
          const timeMs = Math.max(1, Math.round(event.at - (state.startAt ?? event.at)))
          return {
            ...pressed,
            phase: 'stopped',
            startAt: null,
            result: { timeMs, penalty: state.inspectionPenalty },
            inspectionPenalty: 'none',
          }
        }
        case 'idle':
        case 'stopped':
          // With inspection the press only arms it; inspection starts on release.
          return opts.inspection
            ? { ...pressed, armed: true }
            : { ...pressed, phase: 'holding', pressAt: event.at }
        case 'inspecting':
          return { ...pressed, phase: 'holding', pressAt: event.at }
        default:
          return pressed
      }
    }

    case 'release': {
      if (!state.pressed) return state
      const released = { ...state, pressed: false, armed: false, pressAt: null }
      switch (state.phase) {
        case 'ready': {
          const penalty =
            state.inspectionStart !== null
              ? inspectionPenalty(event.at - state.inspectionStart)
              : 'none'
          return {
            ...released,
            phase: 'running',
            startAt: event.at,
            inspectionStart: null,
            inspectionPenalty: penalty,
          }
        }
        case 'holding':
          return { ...released, phase: restingPhase(state) }
        case 'idle':
        case 'stopped':
          // Only an arming press starts inspection; the release of the press
          // that stopped the timer never starts anything.
          return state.armed && opts.inspection
            ? { ...released, phase: 'inspecting', inspectionStart: event.at }
            : released
        default:
          return released
      }
    }

    case 'tick':
      if (
        state.phase === 'holding' &&
        state.pressAt !== null &&
        event.at - state.pressAt >= opts.holdMs
      ) {
        return { ...state, phase: 'ready' }
      }
      return state
  }
}
