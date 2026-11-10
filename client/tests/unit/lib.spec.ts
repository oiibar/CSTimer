import type { PuzzleStats } from '@/api/types'
import { validateEmail, validatePassword, validateUsername } from '@/features/auth/validation'
import { solveLabel } from '@/features/solves/format'
import { errorMessage } from '@/lib/errors'
import { safeRedirect, uuid } from '@/lib/ids'
import { newRecords } from '@/lib/records'
import { formatMs, formatStat, toSeconds } from '@/lib/time'

describe('formatMs', () => {
  it.each([
    [0, '0.00'],
    [9_876, '9.87'],
    [10_000, '10.00'],
    [59_999, '59.99'],
    [61_234, '1:01.23'],
    [3_723_450, '1:02:03.45'],
  ])('%i ms -> %s (truncated to hundredths)', (ms, text) => {
    expect(formatMs(ms)).toBe(text)
  })

  it('formats stats and chart values', () => {
    expect(formatStat(null)).toBe('—')
    expect(formatStat('DNF')).toBe('DNF')
    expect(formatStat(12_340)).toBe('12.34')
    expect(toSeconds(12_345)).toBe(12.35)
    expect(toSeconds('DNF')).toBeNull()
  })
})

describe('solveLabel', () => {
  it('shows penalties without hiding the raw time', () => {
    expect(solveLabel({ timeMs: 12_340, penalty: 'none' })).toBe('12.34')
    expect(solveLabel({ timeMs: 12_340, penalty: 'plus2' })).toBe('14.34+')
    expect(solveLabel({ timeMs: 12_340, penalty: 'dnf' })).toBe('DNF(12.34)')
  })
})

const stats = (best: Partial<PuzzleStats['best']>, count = 10): PuzzleStats => ({
  count,
  dnfCount: 0,
  mean: null,
  current: { single: null, mo3: null, ao5: null, ao12: null, ao50: null, ao100: null },
  best: { single: null, mo3: null, ao5: null, ao12: null, ao50: null, ao100: null, ...best },
})

describe('newRecords', () => {
  it('reports improved bests only', () => {
    const before = stats({ single: 10_000, ao5: 12_000, ao12: 13_000 })
    const after = stats({ single: 9_000, ao5: 12_000, ao12: 12_500, ao50: 14_000 }, 11)
    expect(newRecords(before, after)).toEqual(['single', 'ao12'])
  })

  it('treats beating a DNF average as a record', () => {
    expect(newRecords(stats({ ao5: 'DNF' }), stats({ ao5: 20_000 }))).toEqual(['ao5'])
  })

  it('does not celebrate the very first solve', () => {
    expect(newRecords(stats({}, 0), stats({ single: 9_000 }, 1))).toEqual([])
    expect(newRecords(undefined, stats({ single: 9_000 }, 1))).toEqual([])
  })
})

describe('errorMessage', () => {
  it('uses the API message, the first validation message, or a status-specific fallback', () => {
    expect(errorMessage({ status: 401, data: { message: 'Email or password is incorrect' } })).toBe(
      'Email or password is incorrect',
    )
    expect(
      errorMessage({ status: 400, data: { message: ['timeMs must not be less than 1'] } }),
    ).toBe('TimeMs must not be less than 1')
    expect(errorMessage({ status: 'FETCH_ERROR', error: 'x' })).toMatch(/reach the server/)
    expect(errorMessage({ status: 429, data: {} })).toMatch(/Too many attempts/)
    expect(errorMessage({ status: 503, data: {} })).toMatch(/server had a problem/)
    expect(errorMessage(new Error('boom'))).toMatch(/Something went wrong/)
  })
})

describe('safeRedirect', () => {
  it.each([
    ['/solves', '/solves'],
    ['/progress?x=1', '/progress?x=1'],
    ['//evil.example', '/timer'],
    ['https://evil.example', '/timer'],
    ['/\\evil.example', '/timer'],
    [null, '/timer'],
  ])('%s -> %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected)
  })
})

describe('uuid', () => {
  it('generates v4 ids', () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

describe('auth validation', () => {
  it('mirrors the API rules', () => {
    expect(validateEmail('a@b.co')).toBeUndefined()
    expect(validateEmail('nope')).toBeDefined()
    expect(validateUsername('cuber_01')).toBeUndefined()
    expect(validateUsername('ab')).toBeDefined()
    expect(validateUsername('has space')).toBeDefined()
    expect(validatePassword('short1')).toBeDefined()
    expect(validatePassword('longenough')).toMatch(/number/)
    expect(validatePassword('12345678')).toMatch(/letter/)
    expect(validatePassword('longenough1')).toBeUndefined()
  })
})
