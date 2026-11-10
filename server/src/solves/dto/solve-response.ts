import { Solve } from '../entities/solve.entity';
import { DNF, effectiveResult } from '../stats';

export interface SolveResponse {
  id: string;
  clientId: string;
  puzzle: Solve['puzzle'];
  timeMs: number;
  penalty: Solve['penalty'];
  /** Time after penalties in ms; null for a DNF. */
  resultMs: number | null;
  scramble: string;
  createdAt: string;
  updatedAt: string;
}

/** Explicit mapping: entities are never serialised directly. */
export function toSolveResponse(solve: Solve): SolveResponse {
  const result = effectiveResult(solve);
  return {
    id: solve.id,
    clientId: solve.clientId,
    puzzle: solve.puzzle,
    timeMs: solve.timeMs,
    penalty: solve.penalty,
    resultMs: result === DNF ? null : result,
    scramble: solve.scramble,
    createdAt: solve.createdAt.toISOString(),
    updatedAt: solve.updatedAt.toISOString(),
  };
}
