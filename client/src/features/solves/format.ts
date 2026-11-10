import type { Penalty, Solve } from '@/api/types'
import { formatMs } from '@/lib/time'

/** "12.34", "14.34+" (with +2) or "DNF(12.34)" (keeps the raw time visible). */
export function solveLabel(solve: Pick<Solve, 'timeMs' | 'penalty'>): string {
  if (solve.penalty === 'dnf') return `DNF(${formatMs(solve.timeMs)})`
  if (solve.penalty === 'plus2') return `${formatMs(solve.timeMs + 2000)}+`
  return formatMs(solve.timeMs)
}

export const PENALTY_LABELS: Record<Penalty, string> = {
  none: 'OK',
  plus2: '+2',
  dnf: 'DNF',
}

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  )
