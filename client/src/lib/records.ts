import type { PuzzleStats, StatKey } from '@/api/types'
import { DNF, type StatValue } from './time'

export const STAT_KEYS: StatKey[] = ['single', 'mo3', 'ao5', 'ao12', 'ao50', 'ao100']

const improves = (next: StatValue, prev: StatValue) => {
  if (typeof next !== 'number') return false
  return prev === DNF || (typeof prev === 'number' && next < prev)
}

/**
 * Which personal bests improved between two snapshots of a puzzle's stats.
 * A first-ever value (nothing to beat yet) is not announced as a record.
 */
export function newRecords(before: PuzzleStats | undefined, after: PuzzleStats): StatKey[] {
  if (!before || before.count === 0) return []
  return STAT_KEYS.filter((k) => before.best[k] !== null && improves(after.best[k], before.best[k]))
}
