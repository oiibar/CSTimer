import { useState } from 'react'
import { Link } from 'react-router'
import type { Paginated, Solve } from '@/api/types'
import { Alert } from '@/components/ui/Feedback'
import { Skeleton } from '@/components/ui/Spinner'
import { errorMessage } from '@/lib/errors'
import { PUZZLE_LABELS, type Puzzle } from '@/lib/puzzles'
import { solveLabel } from './format'
import { SolveDialog } from './SolveDialog'

interface SolvesQuery {
  data?: Paginated<Solve>
  isLoading: boolean
  error?: unknown
}

export function RecentSolves({ puzzle, query }: { puzzle: Puzzle; query: SolvesQuery }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { data, isLoading, error } = query
  const items = data?.items ?? []
  const index = items.findIndex((s) => s.id === selectedId)
  const selected = index >= 0 ? items[index] : null

  return (
    <section aria-labelledby="recent-heading" className="card p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="recent-heading" className="text-sm font-semibold">
          Recent solves
        </h2>
        {data && data.total > items.length && (
          <Link to="/solves" className="text-xs text-accent hover:underline">
            All {data.total}
          </Link>
        )}
      </div>

      {error ? (
        <Alert tone="error">{errorMessage(error)}</Alert>
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-7" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          No {PUZZLE_LABELS[puzzle]} solves yet. Your times will show up here.
        </p>
      ) : (
        <ol className="tabular divide-y divide-border/60 text-sm" data-testid="recent-solves">
          {items.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setSelectedId(s.id)}
                className="flex w-full items-center justify-between rounded px-1 py-1.5 text-left hover:bg-raised"
              >
                <span className="w-10 text-xs text-muted">{data!.total - i}</span>
                <span
                  className={`flex-1 font-mono ${s.penalty === 'dnf' ? 'text-danger' : s.penalty === 'plus2' ? 'text-warn' : ''}`}
                >
                  {solveLabel(s)}
                </span>
                <span className="sr-only">Open details</span>
              </button>
            </li>
          ))}
        </ol>
      )}

      <SolveDialog
        solve={selected}
        number={selected && data ? data.total - index : undefined}
        onClose={() => setSelectedId(null)}
      />
    </section>
  )
}
