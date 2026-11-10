import { useState } from 'react'
import { Link } from 'react-router'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useStatsQuery, useTrendQuery } from '@/api/endpoints'
import { useAppSelector } from '@/app/store'
import { buttonClass } from '@/components/ui/buttonClass'
import { SelectField } from '@/components/ui/Field'
import { Alert, EmptyState } from '@/components/ui/Feedback'
import { Skeleton } from '@/components/ui/Spinner'
import { PuzzlePicker } from '@/features/solves/PuzzlePicker'
import { StatsPanel } from '@/features/stats/StatsPanel'
import { errorMessage } from '@/lib/errors'
import { PUZZLE_LABELS } from '@/lib/puzzles'
import { formatMs, formatStat, toSeconds } from '@/lib/time'
import { usePageTitle } from '@/lib/usePageTitle'

const RANGES = [50, 100, 200, 500, 1000]

export function ProgressPage() {
  usePageTitle('Progress')
  const puzzle = useAppSelector((s) => s.preferences.puzzle)
  const [limit, setLimit] = useState(200)
  const trend = useTrendQuery({ puzzle, limit })
  const stats = useStatsQuery(puzzle)

  const points = (trend.data ?? []).map((p, i, all) => ({
    n: (stats.data?.count ?? all.length) - all.length + i + 1,
    single: toSeconds(p.resultMs),
    ao5: toSeconds(p.ao5),
    ao12: toSeconds(p.ao12),
  }))

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Progress</h1>
          <p className="text-sm text-muted">
            Results over time with rolling ao5 and ao12. DNFs leave gaps.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <PuzzlePicker />
          <div className="w-36">
            <SelectField
              label="Show"
              value={String(limit)}
              onChange={(e) => setLimit(Number(e.target.value))}
              options={RANGES.map((r) => ({ value: String(r), label: `Last ${r}` }))}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="chart-heading" className="card p-4">
          <h2 id="chart-heading" className="sr-only">
            {PUZZLE_LABELS[puzzle]} results chart
          </h2>
          {trend.error ? (
            <Alert tone="error">{errorMessage(trend.error)}</Alert>
          ) : trend.isLoading ? (
            <Skeleton className="h-[24rem]" />
          ) : points.length < 2 ? (
            <EmptyState
              title="Not enough solves to chart yet"
              action={
                <Link to="/timer" className={buttonClass('primary')}>
                  Open the timer
                </Link>
              }
            >
              Record at least two {PUZZLE_LABELS[puzzle]} solves to see your progress.
            </EmptyState>
          ) : (
            <figure>
              <div className="h-[24rem]" data-testid="progress-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={points} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                    <CartesianGrid stroke="rgb(var(--border))" strokeDasharray="3 3" />
                    <XAxis dataKey="n" stroke="rgb(var(--muted))" tick={{ fontSize: 12 }} />
                    <YAxis
                      stroke="rgb(var(--muted))"
                      tick={{ fontSize: 12 }}
                      domain={['auto', 'auto']}
                      tickFormatter={(v: number) => formatMs(v * 1000)}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'rgb(var(--surface))',
                        border: '1px solid rgb(var(--border))',
                        borderRadius: 8,
                      }}
                      labelFormatter={(n) => `Solve #${n}`}
                      formatter={(v) => (typeof v === 'number' ? formatMs(v * 1000) : 'DNF')}
                    />
                    <Legend />
                    <Line
                      dataKey="single"
                      name="single"
                      stroke="rgb(var(--muted))"
                      strokeOpacity={0.35}
                      dot={{ r: 1.5 }}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="ao5"
                      name="ao5"
                      stroke="rgb(var(--accent))"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="ao12"
                      name="ao12"
                      stroke="rgb(var(--warn))"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <figcaption className="mt-2 text-xs text-muted">
                Last {points.length} {PUZZLE_LABELS[puzzle]} solves. Current ao12:{' '}
                {formatStat(stats.data?.current.ao12 ?? null)}, best ao12:{' '}
                {formatStat(stats.data?.best.ao12 ?? null)}.
              </figcaption>
            </figure>
          )}
        </section>
        <StatsPanel stats={stats.data} loading={stats.isLoading} />
      </div>
    </div>
  )
}
