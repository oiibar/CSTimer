import {
  type TimerEvent,
  type TimerOptions,
  type TimerState,
  initialTimerState,
  inspectionPenalty,
  timerReducer,
} from '@/features/timer/timerMachine'

const plain: TimerOptions = { inspection: false, holdMs: 300 }
const wca: TimerOptions = { inspection: true, holdMs: 300 }

function run(events: TimerEvent[], opts = plain, from: TimerState = initialTimerState) {
  return events.reduce((s, e) => timerReducer(s, e, opts), from)
}

const press = (at: number): TimerEvent => ({ type: 'press', at })
const release = (at: number): TimerEvent => ({ type: 'release', at })
const tick = (at: number): TimerEvent => ({ type: 'tick', at })

describe('timer without inspection', () => {
  it('hold, ready, release starts; next press stops with the elapsed time', () => {
    let s = run([press(0)])
    expect(s.phase).toBe('holding')
    s = run([tick(299)], plain, s)
    expect(s.phase).toBe('holding')
    s = run([tick(300)], plain, s)
    expect(s.phase).toBe('ready')
    s = run([release(310)], plain, s)
    expect(s).toMatchObject({ phase: 'running', startAt: 310 })
    s = run([press(12_655.4)], plain, s)
    expect(s).toMatchObject({ phase: 'stopped', result: { timeMs: 12_345, penalty: 'none' } })
  })

  it('releasing too early is a false start and does nothing', () => {
    const s = run([press(0), tick(100), release(150)])
    expect(s.phase).toBe('idle')
    expect(s.startAt).toBeNull()
  })

  it('ignores key repeat while held', () => {
    const s = run([press(0), press(50), press(100), tick(300)])
    expect(s).toMatchObject({ phase: 'ready', pressAt: 0 })
  })

  it('the release of the stopping press does not start a new hold', () => {
    const s = run([press(0), tick(300), release(300), press(5000), release(5100)])
    expect(s.phase).toBe('stopped')
    expect(s.pressed).toBe(false)
  })

  it('a false start after a solve keeps the previous result', () => {
    const solved = run([press(0), tick(300), release(300), press(5300), release(5400)])
    const s = run([press(6000), release(6100)], plain, solved)
    expect(s.phase).toBe('stopped')
    expect(s.result?.timeMs).toBe(5000)
  })

  it('cancel discards a running solve', () => {
    const s = run([press(0), tick(300), release(300), { type: 'cancel' }])
    expect(s.phase).toBe('idle')
    expect(s.result).toBeNull()
  })
})

describe('timer with WCA inspection', () => {
  it('press and release starts inspection, then hold and release starts the solve', () => {
    let s = run([press(0)], wca)
    expect(s.phase).toBe('idle')
    s = run([release(50)], wca, s)
    expect(s).toMatchObject({ phase: 'inspecting', inspectionStart: 50 })
    s = run([press(8000), tick(8300), release(8400)], wca, s)
    expect(s).toMatchObject({ phase: 'running', inspectionPenalty: 'none', inspectionStart: null })
    s = run([press(18_400)], wca, s)
    expect(s.result).toEqual({ timeMs: 10_000, penalty: 'none' })
  })

  it('starting between 15 and 17 seconds adds +2', () => {
    const s = run(
      [press(0), release(0), press(15_500), tick(15_800), release(16_000), press(26_000)],
      wca,
    )
    expect(s.result).toEqual({ timeMs: 10_000, penalty: 'plus2' })
  })

  it('starting after 17 seconds is a DNF', () => {
    const s = run(
      [press(0), release(0), press(17_000), tick(17_300), release(17_500), press(20_000)],
      wca,
    )
    expect(s.result?.penalty).toBe('dnf')
  })

  it('a false start during inspection returns to inspecting', () => {
    const s = run([press(0), release(0), press(3000), release(3100)], wca)
    expect(s).toMatchObject({ phase: 'inspecting', inspectionStart: 0 })
  })

  it('stopping does not immediately start the next inspection', () => {
    const s = run(
      [press(0), release(0), press(1000), tick(1300), release(1300), press(9000), release(9100)],
      wca,
    )
    expect(s.phase).toBe('stopped')
    expect(s.inspectionStart).toBeNull()
  })

  it.each([
    [15_000, 'none'],
    [15_001, 'plus2'],
    [17_000, 'plus2'],
    [17_001, 'dnf'],
  ])('inspectionPenalty(%i) = %s', (ms, expected) => {
    expect(inspectionPenalty(ms)).toBe(expected)
  })
})
