import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'react-toastify'
import { exportUrl, useDeleteAllSolvesMutation, useSolvesQuery } from '@/api/endpoints'
import { useAppSelector } from '@/app/store'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/buttonClass'
import { Dialog } from '@/components/ui/Dialog'
import { Alert, EmptyState } from '@/components/ui/Feedback'
import { Skeleton } from '@/components/ui/Spinner'
import { PuzzlePicker } from '@/features/solves/PuzzlePicker'
import { SolveDialog } from '@/features/solves/SolveDialog'
import { PENALTY_LABELS, formatDateTime, solveLabel } from '@/features/solves/format'
import { errorMessage } from '@/lib/errors'
import { PUZZLE_LABELS } from '@/lib/puzzles'
import { usePageTitle } from '@/lib/usePageTitle'

const PAGE_SIZE = 50

export function SolvesPage() {
  usePageTitle('Solves')
  const puzzle = useAppSelector((s) => s.preferences.puzzle)
  const [page, setPage] = useState(1)
  useEffect(() => setPage(1), [puzzle])

  const { data, isFetching, isLoading, error } = useSolvesQuery({ puzzle, page, limit: PAGE_SIZE })
  const [deleteAll, deleting] = useDeleteAllSolvesMutation()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const items = data?.items ?? []
  const offset = (page - 1) * PAGE_SIZE
  const selectedIndex = items.findIndex((s) => s.id === selectedId)
  const selected = selectedIndex >= 0 ? items[selectedIndex] : null
  const numberAt = (i: number) => (data ? data.total - offset - i : 0)

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Solves</h1>
          <p className="text-sm text-muted">Every recorded solve, newest first.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <PuzzlePicker />
          {data && data.total > 0 && (
            <>
              <a href={exportUrl(puzzle)} download className={buttonClass('secondary')}>
                Export CSV
              </a>
              <Button variant="danger" onClick={() => setConfirmOpen(true)}>
                Delete all
              </Button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <Alert tone="error">{errorMessage(error)}</Alert>
      ) : isLoading ? (
        <div className="card space-y-2 p-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={`No ${PUZZLE_LABELS[puzzle]} solves yet`}
          action={
            <Link to="/timer" className={buttonClass('primary')}>
              Open the timer
            </Link>
          }
        >
          Solves you time are saved to your account and listed here.
        </EmptyState>
      ) : (
        <div className={`card overflow-x-auto ${isFetching ? 'opacity-70' : ''}`}>
          <table className="tabular w-full min-w-[40rem] text-sm">
            <caption className="sr-only">
              {PUZZLE_LABELS[puzzle]} solves, page {page} of {data!.totalPages}
            </caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th scope="col" className="px-4 py-2 font-medium">
                  #
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Result
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Penalty
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Scramble
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Date
                </th>
                <th scope="col" className="px-4 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((s, i) => (
                <tr key={s.id} className="border-b border-border/50 last:border-0">
                  <td className="px-4 py-2 text-muted">{numberAt(i)}</td>
                  <td className="px-4 py-2 font-mono font-medium">{solveLabel(s)}</td>
                  <td className="px-4 py-2">{PENALTY_LABELS[s.penalty]}</td>
                  <td
                    className="max-w-[18rem] truncate px-4 py-2 font-mono text-xs text-muted"
                    title={s.scramble}
                  >
                    {s.scramble}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-muted">
                    {formatDateTime(s.createdAt)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setSelectedId(s.id)}>
                      Details<span className="sr-only"> for solve {numberAt(i)}</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span className="text-sm text-muted">
            Page {page} of {data.totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= data.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}

      <SolveDialog
        solve={selected}
        number={selected ? numberAt(selectedIndex) : undefined}
        onClose={() => setSelectedId(null)}
      />

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Delete all ${PUZZLE_LABELS[puzzle]} solves?`}
        description={`This permanently deletes ${data?.total ?? 0} solves and their statistics. Export a CSV first if you want a copy. This cannot be undone.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleting.isLoading}
              onClick={async () => {
                try {
                  const { deleted } = await deleteAll(puzzle).unwrap()
                  toast.success(`Deleted ${deleted} solves`)
                  setConfirmOpen(false)
                  setPage(1)
                } catch (e) {
                  toast.error(errorMessage(e))
                }
              }}
            >
              Delete permanently
            </Button>
          </>
        }
      />
    </div>
  )
}
