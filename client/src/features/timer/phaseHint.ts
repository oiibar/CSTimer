import type { TimerState } from './timerMachine'

export function phaseHint(phase: TimerState['phase'], inspection: boolean): string {
  switch (phase) {
    case 'holding':
      return 'Keep holding…'
    case 'ready':
      return 'Release to start'
    case 'running':
      return 'Press any key or tap to stop'
    case 'inspecting':
      return 'Inspecting: hold space or touch to get ready'
    default:
      return inspection
        ? 'Press space or tap to start inspection · Esc cancels'
        : 'Hold space or touch and hold, then release to start · Esc cancels'
  }
}
