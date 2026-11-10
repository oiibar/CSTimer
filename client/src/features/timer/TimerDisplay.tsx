import { formatMs } from '@/lib/time'
import { INSPECTION_DNF_MS, INSPECTION_MS, type TimerState } from './timerMachine'

interface Props {
  state: TimerState
  elapsed: number | null
  inspectionElapsed: number | null
  hideWhileRunning: boolean
}

const effective = (r: NonNullable<TimerState['result']>) =>
  r.penalty === 'dnf'
    ? 'DNF'
    : formatMs(r.timeMs + (r.penalty === 'plus2' ? 2000 : 0)) + (r.penalty === 'plus2' ? '+' : '')

function inspectionLabel(ms: number) {
  if (ms > INSPECTION_DNF_MS) return 'DNF'
  if (ms > INSPECTION_MS) return '+2'
  return String(Math.ceil((INSPECTION_MS - ms) / 1000))
}

/** The big number. Colour signals the phase: red while holding, green when ready to start. */
export function TimerDisplay({ state, elapsed, inspectionElapsed, hideWhileRunning }: Props) {
  const { phase } = state
  let text: string
  if (phase === 'running') text = hideWhileRunning ? 'solving' : formatMs(elapsed ?? 0)
  else if (
    inspectionElapsed !== null &&
    (phase === 'inspecting' || phase === 'holding' || phase === 'ready')
  )
    text = inspectionLabel(inspectionElapsed)
  else if (state.result) text = effective(state.result)
  else text = '0.00'

  const color =
    phase === 'holding'
      ? 'text-danger'
      : phase === 'ready'
        ? 'text-ok'
        : phase === 'inspecting'
          ? 'text-warn'
          : 'text-fg'

  return (
    <div
      className={`tabular select-none font-mono text-[clamp(4rem,16vw,9rem)] font-semibold leading-none tracking-tight transition-colors ${color}`}
      aria-hidden="true"
      data-testid="timer-display"
      data-phase={phase}
    >
      {text}
    </div>
  )
}
