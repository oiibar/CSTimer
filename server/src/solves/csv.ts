import { Solve } from './entities/solve.entity';
import { DNF, effectiveResult } from './stats';

export const CSV_HEADER = [
  'no',
  'puzzle',
  'result_seconds',
  'raw_seconds',
  'penalty',
  'scramble',
  'solved_at',
];

/**
 * Quotes a CSV field (RFC 4180) and neutralises spreadsheet formula
 * injection: a value starting with = + - @ or a control character is
 * prefixed with a single quote so spreadsheet apps treat it as text.
 */
export function csvField(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const seconds = (ms: number) => (ms / 1000).toFixed(3);

/** One CSV line per solve; `no` counts from 1 = oldest. */
export function toCsvRow(solve: Solve, no: number): string {
  const result = effectiveResult(solve);
  return [
    no,
    solve.puzzle,
    result === DNF ? DNF : seconds(result),
    seconds(solve.timeMs),
    solve.penalty,
    solve.scramble,
    solve.createdAt.toISOString(),
  ]
    .map(csvField)
    .join(',');
}
