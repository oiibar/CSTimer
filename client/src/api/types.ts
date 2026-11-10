import type { Puzzle } from '@/lib/puzzles'
import type { StatValue } from '@/lib/time'

/** Mirrors the API contracts documented in docs/api.md. */

export interface User {
  id: string
  email: string
  username: string
  emailVerifiedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AuthResponse {
  user: User
  accessTokenExpiresIn: number
}

export type Penalty = 'none' | 'plus2' | 'dnf'

export interface Solve {
  id: string
  clientId: string
  puzzle: Puzzle
  timeMs: number
  penalty: Penalty
  /** After penalties; null for DNF. */
  resultMs: number | null
  scramble: string
  createdAt: string
  updatedAt: string
}

export interface NewSolve {
  clientId: string
  puzzle: Puzzle
  timeMs: number
  penalty: Penalty
  scramble: string
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export type StatKey = 'single' | 'mo3' | 'ao5' | 'ao12' | 'ao50' | 'ao100'
export type StatSet = Record<StatKey, StatValue>

export interface PuzzleStats {
  count: number
  dnfCount: number
  mean: number | null
  current: StatSet
  best: StatSet
}

export interface TrendPoint {
  id: string
  createdAt: string
  resultMs: number | null
  ao5: StatValue
  ao12: StatValue
}

export interface PuzzleSummary {
  puzzle: Puzzle
  count: number
}

/** Error body returned by every failing API call. */
export interface ApiErrorBody {
  statusCode: number
  error: string
  message: string | string[]
  requestId?: string
}
