import type { PuzzleStats, StatKey } from '@/api/types'
import { Skeleton } from '@/components/ui/Spinner'
import { formatStat } from '@/lib/time'

const ROWS: Array<{ key: StatKey; label: string; title: string }> = [
  { key: 'single', label: 'single', title: 'Single solve' },
  { key: 'mo3', label: 'mo3', title: 'Mean of 3' },
  { key: 'ao5', label: 'ao5', title: 'Average of 5 (best and worst dropped)' },
  { key: 'ao12', label: 'ao12', title: 'Average of 12 (best and worst dropped)' },
  { key: 'ao50', label: 'ao50', title: 'Average of 50 (3 best and 3 worst dropped)' },
  { key: 'ao100', label: 'ao100', title: 'Average of 100 (5 best and 5 worst dropped)' },
]

export function StatsPanel({
  stats,
  loading,
  highlight = [],
}: {
  stats?: PuzzleStats
  loading?: boolean
  highlight?: StatKey[]
}) {
  return (
    <section aria-labelledby="stats-heading" className="card p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="stats-heading" className="text-sm font-semibold">
          Statistics
        </h2>
        {stats && (
          <p className="text-xs text-muted">
            {stats.count} solve{stats.count === 1 ? '' : 's'}
            {stats.dnfCount > 0 && ` · ${stats.dnfCount} DNF`}
            {stats.mean !== null && ` · mean ${formatStat(stats.mean)}`}
          </p>
        )}
      </div>
      <table className="tabular w-full text-sm">
        <caption className="sr-only">Current and best results</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            <th scope="col" className="pb-1 font-medium">
              <span className="sr-only">Statistic</span>
            </th>
            <th scope="col" className="pb-1 text-right font-medium">
              current
            </th>
            <th scope="col" className="pb-1 text-right font-medium">
              best
            </th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.key} className="border-t border-border/60">
              <th scope="row" className="py-1.5 text-left font-medium" title={row.title}>
                {row.label}
              </th>
              <td className="py-1.5 text-right font-mono">
                {loading ? (
                  <Skeleton className="ml-auto h-4 w-14" />
                ) : (
                  formatStat(stats?.current[row.key] ?? null)
                )}
              </td>
              <td
                className={`py-1.5 text-right font-mono ${highlight.includes(row.key) ? 'font-semibold text-ok' : ''}`}
              >
                {loading ? (
                  <Skeleton className="ml-auto h-4 w-14" />
                ) : (
                  formatStat(stats?.best[row.key] ?? null)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
