import { Penalty } from './entities/solve.entity';

/**
 * Statistics follow the WCA Regulations (article 9) and the conventions of
 * established timers:
 *
 * - A +2 adds two seconds to the raw time. A DNF has no time and ranks worse
 *   than any finished solve.
 * - "Mean of 3" (mo3) is a plain mean; any DNF makes it a DNF.
 * - "Average of N" (aoN, N >= 5) drops the best and worst ceil(5% of N)
 *   results (1 for ao5 and ao12, 3 for ao50, 5 for ao100) and takes the mean
 *   of the rest. A DNF counts as the worst result, so more DNFs than the
 *   trimmed count make the whole average a DNF.
 *
 * All values are integer milliseconds; averages are rounded to the nearest
 * millisecond. `null` means "not enough solves yet".
 */

export const DNF = 'DNF' as const;
export type Result = number | typeof DNF;
export type StatValue = Result | null;

export interface SolveLike {
  timeMs: number;
  penalty: Penalty;
}

export const AVERAGE_SIZES = [5, 12, 50, 100] as const;

export interface StatSet {
  single: StatValue;
  mo3: StatValue;
  ao5: StatValue;
  ao12: StatValue;
  ao50: StatValue;
  ao100: StatValue;
}

export interface PuzzleStats {
  count: number;
  dnfCount: number;
  /** Mean of all finished solves (DNFs excluded); null with no finished solve. */
  mean: number | null;
  current: StatSet;
  best: StatSet;
}

export function effectiveResult(solve: SolveLike): Result {
  switch (solve.penalty) {
    case Penalty.Dnf:
      return DNF;
    case Penalty.PlusTwo:
      return solve.timeMs + 2000;
    default:
      return solve.timeMs;
  }
}

/** Orders results best first; DNF ranks after every finished time. */
export function compareResults(a: Result, b: Result): number {
  if (a === b) return 0;
  if (a === DNF) return 1;
  if (b === DNF) return -1;
  return Math.sign(a - b);
}

export const trimCount = (size: number) => Math.ceil(size * 0.05);

export function meanOf(results: Result[]): Result {
  if (results.some((r) => r === DNF)) return DNF;
  const sum = (results as number[]).reduce((acc, r) => acc + r, 0);
  return Math.round(sum / results.length);
}

export function averageOf(results: Result[]): Result {
  const trim = trimCount(results.length);
  const dnfs = results.filter((r) => r === DNF).length;
  if (dnfs > trim) return DNF;
  const sorted = [...results].sort(compareResults);
  return meanOf(sorted.slice(trim, sorted.length - trim));
}

/** mo3 for size 3, trimmed average otherwise. */
export function aggregate(results: Result[]): Result {
  return results.length === 3 ? meanOf(results) : averageOf(results);
}

function better(a: StatValue, b: Result): StatValue {
  if (a === null) return b;
  return compareResults(b, a) < 0 ? b : a;
}

/** Index of the first element in ascending `sorted` that is >= `value`. */
function lowerBound(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Aggregate of `size` ending at each index (chronological input); entries
 * before the first full window are null.
 *
 * Averages keep the window sorted incrementally (binary-search insert and
 * remove) instead of re-sorting every window, so the best ao100 over n solves
 * costs O(n * size) rather than O(n * size log size). DNF is stored as
 * Infinity, which sorts last, matching compareResults.
 */
export function rolling(results: Result[], size: number): StatValue[] {
  const out: StatValue[] = new Array<StatValue>(results.length).fill(null);
  if (size === 3) {
    for (let end = size; end <= results.length; end++) {
      out[end - 1] = meanOf(results.slice(end - size, end));
    }
    return out;
  }
  const key = (r: Result) => (r === DNF ? Infinity : r);
  const trim = trimCount(size);
  const window: number[] = [];
  for (let i = 0; i < results.length; i++) {
    const k = key(results[i]);
    window.splice(lowerBound(window, k), 0, k);
    if (i >= size) {
      const old = key(results[i - size]);
      window.splice(lowerBound(window, old), 1);
    }
    if (i + 1 < size) continue;
    // DNFs (Infinity) sit at the end; more of them than the trim makes a DNF.
    if (window[size - trim - 1] === Infinity) {
      out[i] = DNF;
      continue;
    }
    let sum = 0;
    for (let j = trim; j < size - trim; j++) sum += window[j];
    out[i] = Math.round(sum / (size - 2 * trim));
  }
  return out;
}

/** Best and most recent aggregate of `size` over chronological results. */
function windowStats(results: Result[], size: number): { current: StatValue; best: StatValue } {
  if (results.length < size) return { current: null, best: null };
  let best: StatValue = null;
  const all = rolling(results, size);
  for (let end = size - 1; end < all.length; end++) best = better(best, all[end] as Result);
  return { current: all[all.length - 1], best };
}

/**
 * Computes every statistic in one pass over a puzzle's solves.
 * @param solves solves in chronological order (oldest first)
 */
export function computeStats(solves: SolveLike[]): PuzzleStats {
  const results = solves.map(effectiveResult);
  const finished = results.filter((r): r is number => r !== DNF);

  let bestSingle: StatValue = null;
  for (const r of results) bestSingle = better(bestSingle, r);

  const current: StatSet = {
    single: results.length ? results[results.length - 1] : null,
    mo3: null,
    ao5: null,
    ao12: null,
    ao50: null,
    ao100: null,
  };
  const best: StatSet = { ...current, single: bestSingle };

  const mo3 = windowStats(results, 3);
  current.mo3 = mo3.current;
  best.mo3 = mo3.best;
  for (const size of AVERAGE_SIZES) {
    const w = windowStats(results, size);
    current[`ao${size}`] = w.current;
    best[`ao${size}`] = w.best;
  }

  return {
    count: results.length,
    dnfCount: results.length - finished.length,
    mean: finished.length
      ? Math.round(finished.reduce((a, b) => a + b, 0) / finished.length)
      : null,
    current,
    best,
  };
}
