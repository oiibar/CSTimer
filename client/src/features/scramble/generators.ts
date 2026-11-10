import type { Puzzle } from '@/lib/puzzles'

/**
 * Random-move scrambles in WCA notation, one generator for every NxN cube.
 *
 * Rules that keep sequences meaningful (no cancelling or commuting moves):
 * - the same face and layer depth never appears twice within a run of moves
 *   on one axis, so "R R", "R L R" and "Rw L Rw" cannot happen;
 * - 2x2 turns only U, R and F (the other faces are equivalent up to rotation).
 *
 * These are random-move, not random-state, scrambles (see ADR 0006). Lengths
 * follow common timer defaults.
 */
type Rng = () => number

const AXES: ReadonlyArray<readonly string[]> = [
  ['U', 'D'],
  ['R', 'L'],
  ['F', 'B'],
]
const MODIFIERS = ['', "'", '2'] as const

export const SCRAMBLE_LENGTH: Record<Puzzle, number> = {
  '222': 11,
  '333': 25,
  '444': 40,
  '555': 60,
  '666': 80,
  '777': 100,
}

export const cubeSize = (puzzle: Puzzle) => Number(puzzle[0])

/** Depth 1 = outer face (R), 2 = wide (Rw), 3+ = numbered wide (3Rw). */
export function moveNotation(face: string, depth: number): string {
  if (depth === 1) return face
  if (depth === 2) return `${face}w`
  return `${depth}${face}w`
}

export function generateScramble(puzzle: Puzzle, rng: Rng = Math.random): string {
  const size = cubeSize(puzzle)
  const axes = size === 2 ? AXES.map((faces) => [faces[0]]) : AXES
  const maxDepth = Math.max(1, Math.floor(size / 2))
  const pick = (n: number) => Math.floor(rng() * n)

  const moves: string[] = []
  let axis = -1
  let usedOnAxis = new Set<string>()

  while (moves.length < SCRAMBLE_LENGTH[puzzle]) {
    const a = pick(axes.length)
    const face = axes[a][pick(axes[a].length)]
    const depth = 1 + pick(maxDepth)
    const key = `${face}${depth}`
    if (a === axis && usedOnAxis.has(key)) continue
    if (a !== axis) {
      axis = a
      usedOnAxis = new Set()
    }
    usedOnAxis.add(key)
    moves.push(moveNotation(face, depth) + MODIFIERS[pick(MODIFIERS.length)])
  }
  return moves.join(' ')
}
