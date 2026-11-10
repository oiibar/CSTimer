export const PUZZLES = ['222', '333', '444', '555', '666', '777'] as const
export type Puzzle = (typeof PUZZLES)[number]

export const PUZZLE_LABELS: Record<Puzzle, string> = {
  '222': '2x2',
  '333': '3x3',
  '444': '4x4',
  '555': '5x5',
  '666': '6x6',
  '777': '7x7',
}

export const isPuzzle = (value: unknown): value is Puzzle =>
  typeof value === 'string' && (PUZZLES as readonly string[]).includes(value)
