import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import {
  useCreateSolveMutation,
  useSolvesQuery,
  useStatsQuery,
  useUpdatePenaltyMutation,
} from '@/api/endpoints'
import type { NewSolve, PuzzleStats, StatKey } from '@/api/types'
import { setHideTimeWhileRunning, setInspection, setPuzzle } from '@/app/preferences'
import { useAppDispatch, useAppSelector } from '@/app/store'
import { Button } from '@/components/ui/Button'
import { Checkbox, SelectField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/Feedback'
import { generateScramble } from '@/features/scramble/generators'
import { StatsPanel } from '@/features/stats/StatsPanel'
import { PenaltyControl } from '@/features/solves/PenaltyControl'
import { RecentSolves } from '@/features/solves/RecentSolves'
import { solveLabel } from '@/features/solves/format'
import { TimerDisplay } from '@/features/timer/TimerDisplay'
import { phaseHint } from '@/features/timer/phaseHint'
import { useTimer } from '@/features/timer/useTimer'
import { errorMessage } from '@/lib/errors'
import { uuid } from '@/lib/ids'
import { PUZZLES, PUZZLE_LABELS, type Puzzle, isPuzzle } from '@/lib/puzzles'
import { newRecords } from '@/lib/records'
import { usePageTitle } from '@/lib/usePageTitle'

const PUZZLE_OPTIONS = PUZZLES.map((p) => ({ value: p, label: PUZZLE_LABELS[p] }))

export function TimerPage() {
  usePageTitle('Timer')
  const dispatch = useAppDispatch()
  const { puzzle, inspection, hideTimeWhileRunning } = useAppSelector((s) => s.preferences)

  const [scramble, setScramble] = useState(() => generateScramble(puzzle))
  useEffect(() => setScramble(generateScramble(puzzle)), [puzzle])

  const stats = useStatsQuery(puzzle)
  const recent = useSolvesQuery({ puzzle, limit: 12 })
  const latest = recent.data?.items[0]

  const [createSolve, create] = useCreateSolveMutation()
  const [updatePenalty, penalty] = useUpdatePenaltyMutation()
  const [failed, setFailed] = useState<NewSolve | null>(null)
  const [highlight, setHighlight] = useState<StatKey[]>([])

  // Personal-best detection: compare the stats snapshot taken before saving
  // with the first refetched snapshot that includes the new solve.
  const statsBefore = useRef<PuzzleStats | undefined>(undefined)
  useEffect(() => {
    const before = statsBefore.current
    const after = stats.data
    if (!before || !after || after.count <= before.count) return
    statsBefore.current = undefined
    const records = newRecords(before, after)
    setHighlight(records)
    if (records.length) toast.success(`New personal best: ${records.join(', ')}!`)
  }, [stats.data])

  const save = useCallback(
    async (solve: NewSolve) => {
      statsBefore.current = stats.data
      try {
        await createSolve(solve).unwrap()
        setFailed(null)
      } catch (e) {
        statsBefore.current = undefined
        setFailed(solve)
        toast.error(`Solve not saved: ${errorMessage(e)}`)
      }
    },
    [createSolve, stats.data],
  )

  const timer = useTimer({
    inspection,
    onFinish: (result) => {
      void save({
        clientId: uuid(),
        puzzle,
        timeMs: result.timeMs,
        penalty: result.penalty,
        scramble,
      })
      setScramble(generateScramble(puzzle))
    },
  })
  const { phase } = timer.state
  const timing = phase !== 'idle' && phase !== 'stopped'

  // Focus mode: fade the page chrome while a solve is in progress.
  useEffect(() => {
    document.body.toggleAttribute('data-timing', timing)
    return () => document.body.removeAttribute('data-timing')
  }, [timing])

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-start" data-chrome>
          <div className="w-full sm:w-32">
            <SelectField
              label="Puzzle"
              hideLabel
              value={puzzle}
              options={PUZZLE_OPTIONS}
              disabled={timing}
              onChange={(e) =>
                isPuzzle(e.target.value) && dispatch(setPuzzle(e.target.value as Puzzle))
              }
            />
          </div>
          <p
            className="min-w-0 flex-1 break-words font-mono text-base leading-relaxed sm:text-lg"
            aria-label="Scramble"
            data-testid="scramble"
          >
            {scramble}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={timing}
            onClick={() => setScramble(generateScramble(puzzle))}
          >
            New scramble
          </Button>
        </div>

        <section
          aria-label="Timer"
          data-timer-surface
          {...timer.surfaceHandlers}
          className="card flex min-h-[18rem] touch-none select-none flex-col items-center justify-center gap-4 p-6 text-center sm:min-h-[22rem]"
        >
          <TimerDisplay
            state={timer.state}
            elapsed={timer.elapsed}
            inspectionElapsed={timer.inspectionElapsed}
            hideWhileRunning={hideTimeWhileRunning}
          />
          <p className="text-sm text-muted">{phaseHint(phase, inspection)}</p>
          <p className="sr-only" aria-live="polite">
            {phase === 'stopped' && timer.state.result
              ? `Solve finished: ${solveLabel(timer.state.result)}`
              : ''}
          </p>
        </section>

        {failed && (
          <Alert
            tone="error"
            action={
              <Button
                size="sm"
                variant="secondary"
                loading={create.isLoading}
                onClick={() => save(failed)}
              >
                Retry
              </Button>
            }
          >
            The last solve ({solveLabel(failed)}) was not saved.
          </Alert>
        )}

        {latest && !timing && (
          <div className="flex flex-wrap items-center gap-3" data-chrome>
            <span className="text-sm text-muted">Last solve</span>
            <span className="font-mono font-semibold">{solveLabel(latest)}</span>
            <PenaltyControl
              label="Penalty for last solve"
              value={latest.penalty}
              disabled={penalty.isLoading}
              onChange={async (p) => {
                try {
                  await updatePenalty({ id: latest.id, puzzle, penalty: p }).unwrap()
                } catch (e) {
                  toast.error(errorMessage(e))
                }
              }}
            />
          </div>
        )}

        <details className="card p-4 text-sm" data-chrome>
          <summary className="cursor-pointer font-medium">Timer settings</summary>
          <div className="mt-4 space-y-3">
            <Checkbox
              label="WCA inspection (15 s)"
              description="Starting after 15 s adds +2, after 17 s the solve is a DNF."
              checked={inspection}
              disabled={timing}
              onChange={(e) => dispatch(setInspection(e.target.checked))}
            />
            <Checkbox
              label="Hide time while solving"
              checked={hideTimeWhileRunning}
              onChange={(e) => dispatch(setHideTimeWhileRunning(e.target.checked))}
            />
          </div>
        </details>
      </div>

      <aside className="flex flex-col gap-4" data-chrome>
        {stats.error ? (
          <Alert tone="error">{errorMessage(stats.error)}</Alert>
        ) : (
          <StatsPanel stats={stats.data} loading={stats.isLoading} highlight={highlight} />
        )}
        <RecentSolves puzzle={puzzle} query={recent} />
      </aside>
    </div>
  )
}
