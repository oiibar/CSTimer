import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { PuzzleStats } from '@/api/types'
import { StatsPanel } from '@/features/stats/StatsPanel'
import { PenaltyControl } from '@/features/solves/PenaltyControl'
import { TimerDisplay } from '@/features/timer/TimerDisplay'
import { initialTimerState } from '@/features/timer/timerMachine'
import { useTimer } from '@/features/timer/useTimer'

describe('TimerDisplay', () => {
  it('shows the result with its penalty', () => {
    render(
      <TimerDisplay
        state={{
          ...initialTimerState,
          phase: 'stopped',
          result: { timeMs: 9_870, penalty: 'plus2' },
        }}
        elapsed={null}
        inspectionElapsed={null}
        hideWhileRunning={false}
      />,
    )
    expect(screen.getByTestId('timer-display')).toHaveTextContent('11.87+')
  })

  it('counts down inspection and can hide the running time', () => {
    const { rerender } = render(
      <TimerDisplay
        state={{ ...initialTimerState, phase: 'inspecting', inspectionStart: 0 }}
        elapsed={null}
        inspectionElapsed={4_200}
        hideWhileRunning={false}
      />,
    )
    expect(screen.getByTestId('timer-display')).toHaveTextContent('11')
    rerender(
      <TimerDisplay
        state={{ ...initialTimerState, phase: 'running', startAt: 0 }}
        elapsed={5_000}
        inspectionElapsed={null}
        hideWhileRunning
      />,
    )
    expect(screen.getByTestId('timer-display')).toHaveTextContent('solving')
  })
})

describe('StatsPanel', () => {
  const stats: PuzzleStats = {
    count: 12,
    dnfCount: 1,
    mean: 12_500,
    current: { single: 11_000, mo3: 'DNF', ao5: 12_340, ao12: 12_800, ao50: null, ao100: null },
    best: { single: 9_990, mo3: 11_500, ao5: 11_990, ao12: 12_800, ao50: null, ao100: null },
  }

  it('renders current and best values in an accessible table', () => {
    render(<StatsPanel stats={stats} highlight={['ao5']} />)
    const row = screen.getByRole('row', { name: /^ao5 / })
    expect(row).toHaveTextContent('12.34')
    expect(row).toHaveTextContent('11.99')
    expect(screen.getByRole('row', { name: /^mo3 / })).toHaveTextContent('DNF')
    expect(screen.getByRole('row', { name: /^ao50 / })).toHaveTextContent('—')
    expect(screen.getByText(/12 solves · 1 DNF · mean 12.50/)).toBeInTheDocument()
  })
})

describe('PenaltyControl', () => {
  it('exposes the selected penalty and reports changes', async () => {
    const onChange = vi.fn()
    render(<PenaltyControl value="none" onChange={onChange} />)
    expect(screen.getByRole('button', { name: 'OK' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: '+2' }))
    expect(onChange).toHaveBeenCalledWith('plus2')
    await userEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

function TimerHarness({ onFinish }: { onFinish: (r: unknown) => void }) {
  const [text, setText] = useState('')
  const timer = useTimer({ inspection: false, holdMs: 50, onFinish })
  return (
    <div>
      <span data-testid="phase">{timer.state.phase}</span>
      <input aria-label="notes" value={text} onChange={(e) => setText(e.target.value)} />
    </div>
  )
}

describe('useTimer keyboard input', () => {
  it('runs a full solve with the space bar and reports it once', async () => {
    const onFinish = vi.fn()
    render(<TimerHarness onFinish={onFinish} />)
    const phase = () => screen.getByTestId('phase').textContent

    act(() => void fireEvent.keyDown(window, { code: 'Space', key: ' ' }))
    expect(phase()).toBe('holding')
    await waitFor(() => expect(phase()).toBe('ready'))
    act(() => void fireEvent.keyUp(window, { code: 'Space', key: ' ' }))
    expect(phase()).toBe('running')
    await new Promise((r) => setTimeout(r, 30))
    act(() => void fireEvent.keyDown(window, { code: 'KeyA', key: 'a' }))
    expect(phase()).toBe('stopped')
    act(() => void fireEvent.keyUp(window, { code: 'KeyA', key: 'a' }))

    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onFinish.mock.calls[0][0]).toMatchObject({ penalty: 'none' })
  })

  it('ignores the space bar while typing in a field', () => {
    render(<TimerHarness onFinish={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: 'notes' })
    fireEvent.keyDown(input, { code: 'Space', key: ' ' })
    expect(screen.getByTestId('phase')).toHaveTextContent('idle')
  })

  it('Escape cancels a hold', () => {
    render(<TimerHarness onFinish={vi.fn()} />)
    act(() => void fireEvent.keyDown(window, { code: 'Space', key: ' ' }))
    act(() => void fireEvent.keyDown(window, { code: 'Escape', key: 'Escape' }))
    expect(screen.getByTestId('phase')).toHaveTextContent('idle')
  })
})
