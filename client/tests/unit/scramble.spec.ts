import { SCRAMBLE_LENGTH, generateScramble, moveNotation } from '@/features/scramble/generators'
import { PUZZLES } from '@/lib/puzzles'

/** Same pattern the API validates against (server/src/solves/puzzles.ts). */
const MOVE = "(?:[23]?[URFDLB]w|[URFDLB])['2]?"
const SCRAMBLE_PATTERN = new RegExp(`^${MOVE}(?: ${MOVE})*$`)

const AXIS: Record<string, number> = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 }

function parse(move: string) {
  const m = /^([23])?([URFDLB])(w)?/.exec(move)!
  const depth = m[1] ? Number(m[1]) : m[3] ? 2 : 1
  return { face: m[2], depth, axis: AXIS[m[2]] }
}

/** Deterministic PRNG for reproducible test runs. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32
    return seed / 2 ** 32
  }
}

describe('generateScramble', () => {
  it.each(PUZZLES)('produces valid notation of the right length for %s', (puzzle) => {
    for (let i = 0; i < 50; i++) {
      const s = generateScramble(puzzle)
      expect(s).toMatch(SCRAMBLE_PATTERN)
      expect(s.split(' ')).toHaveLength(SCRAMBLE_LENGTH[puzzle])
      expect(s.length).toBeLessThanOrEqual(600)
    }
  })

  it.each(PUZZLES)('never repeats a face/depth within one axis run (%s)', (puzzle) => {
    const rng = seeded(7)
    for (let i = 0; i < 200; i++) {
      const moves = generateScramble(puzzle, rng).split(' ').map(parse)
      let seen = new Set<string>()
      moves.forEach((m, j) => {
        if (j === 0 || moves[j - 1].axis !== m.axis) seen = new Set()
        const key = `${m.face}${m.depth}`
        expect(seen.has(key)).toBe(false)
        seen.add(key)
      })
    }
  })

  it('2x2 only turns U, R and F', () => {
    for (let i = 0; i < 100; i++) {
      expect(generateScramble('222')).toMatch(/^([URF]['2]? ?)+$/)
    }
  })

  it('3x3 uses only outer turns, big cubes use wide turns', () => {
    expect(generateScramble('333', seeded(1))).not.toMatch(/w/)
    expect(generateScramble('555', seeded(1))).toMatch(/w/)
    expect(generateScramble('777', seeded(1))).toMatch(/3[URFDLB]w/)
  })

  it('is deterministic for a given random source', () => {
    expect(generateScramble('333', seeded(42))).toBe(generateScramble('333', seeded(42)))
  })
})

describe('moveNotation', () => {
  it('formats layer depths', () => {
    expect(moveNotation('R', 1)).toBe('R')
    expect(moveNotation('R', 2)).toBe('Rw')
    expect(moveNotation('R', 3)).toBe('3Rw')
  })
})
