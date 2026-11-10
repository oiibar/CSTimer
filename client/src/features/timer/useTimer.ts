import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import {
  DEFAULT_HOLD_MS,
  type TimerEvent,
  type TimerOptions,
  type TimerState,
  initialTimerState,
  timerReducer,
} from './timerMachine'

export interface UseTimerOptions {
  inspection: boolean
  holdMs?: number
  /** When false (e.g. while saving is blocked) input is ignored. */
  enabled?: boolean
  onFinish: (result: NonNullable<TimerState['result']>) => void
}

const ACTIVE = new Set(['holding', 'ready', 'running', 'inspecting'])

/** Keys typed into a form control or used to activate a control are never timer input. */
function isInteractive(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.closest('[data-timer-surface]')) return false
  return Boolean(
    target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="button"]'),
  )
}

const dialogOpen = () => Boolean(document.querySelector('dialog[open]'))

/**
 * Wires keyboard (space to hold/start, any key to stop, Escape to cancel) and
 * pointer/touch input to the timer state machine. Times are read with
 * performance.now() inside the event handler (monotonic, sub-millisecond),
 * not Event.timeStamp, whose clock differs between engines, so the measured
 * time never depends on render timing.
 */
export function useTimer({
  inspection,
  holdMs = DEFAULT_HOLD_MS,
  enabled = true,
  onFinish,
}: UseTimerOptions) {
  const opts = useRef<TimerOptions>({ inspection, holdMs })
  opts.current = { inspection, holdMs }

  const [state, dispatch] = useReducer(
    (s: TimerState, e: TimerEvent) => timerReducer(s, e, opts.current),
    initialTimerState,
  )
  const stateRef = useRef(state)
  stateRef.current = state

  const [now, setNow] = useState(() => performance.now())

  // Animation loop: drives the display and the hold-to-ready transition.
  useEffect(() => {
    if (!ACTIVE.has(state.phase)) return
    let frame = requestAnimationFrame(function loop() {
      const t = performance.now()
      setNow(t)
      dispatch({ type: 'tick', at: t })
      frame = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(frame)
  }, [state.phase])

  // Report each finished solve exactly once.
  const finish = useRef(onFinish)
  finish.current = onFinish
  const reported = useRef<TimerState['result']>(null)
  useEffect(() => {
    if (state.phase === 'stopped' && state.result && state.result !== reported.current) {
      reported.current = state.result
      finish.current(state.result)
    }
  }, [state.phase, state.result])

  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (dialogOpen()) return
      const { phase } = stateRef.current
      if (e.key === 'Escape' && phase !== 'idle' && phase !== 'stopped') {
        dispatch({ type: 'cancel' })
        return
      }
      if (phase === 'running') {
        if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return
        e.preventDefault()
        dispatch({ type: 'press', at: performance.now() })
        return
      }
      if (e.code !== 'Space' || isInteractive(e.target)) return
      e.preventDefault()
      if (!e.repeat) dispatch({ type: 'press', at: performance.now() })
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (!stateRef.current.pressed) return
      if (e.code === 'Space') e.preventDefault()
      dispatch({ type: 'release', at: performance.now() })
    }
    // Losing focus mid-hold (alt-tab) must not leave the timer "pressed".
    const onBlur = () => {
      if (stateRef.current.pressed) dispatch({ type: 'release', at: performance.now() })
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [enabled])

  const surfaceHandlers = {
    onPointerDown: useCallback(
      (e: React.PointerEvent) => {
        if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return
        e.currentTarget.setPointerCapture?.(e.pointerId)
        dispatch({ type: 'press', at: performance.now() })
      },
      [enabled],
    ),
    onPointerUp: useCallback(() => {
      dispatch({ type: 'release', at: performance.now() })
    }, []),
    onPointerCancel: useCallback(() => {
      dispatch({ type: 'release', at: performance.now() })
    }, []),
  }

  const elapsed =
    state.phase === 'running' && state.startAt !== null ? Math.max(0, now - state.startAt) : null
  const inspectionElapsed =
    state.inspectionStart !== null ? Math.max(0, now - state.inspectionStart) : null

  return {
    state,
    elapsed,
    inspectionElapsed,
    surfaceHandlers,
    cancel: () => dispatch({ type: 'cancel' }),
  }
}
