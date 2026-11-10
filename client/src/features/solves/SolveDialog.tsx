import { toast } from 'react-toastify'
import { useDeleteSolveMutation, useUpdatePenaltyMutation } from '@/api/endpoints'
import type { Solve } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { errorMessage } from '@/lib/errors'
import { PUZZLE_LABELS } from '@/lib/puzzles'
import { formatDateTime, solveLabel } from './format'
import { PenaltyControl } from './PenaltyControl'

export function SolveDialog({
  solve,
  number,
  onClose,
}: {
  solve: Solve | null
  number?: number
  onClose: () => void
}) {
  const [updatePenalty, update] = useUpdatePenaltyMutation()
  const [deleteSolve, del] = useDeleteSolveMutation()

  if (!solve) return <Dialog open={false} onClose={onClose} title="Solve" />

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Solve ${number ? `#${number}` : ''} · ${solveLabel(solve)}`}
      description={`${PUZZLE_LABELS[solve.puzzle]} · ${formatDateTime(solve.createdAt)}`}
      footer={
        <>
          <Button
            variant="danger"
            loading={del.isLoading}
            onClick={async () => {
              try {
                await deleteSolve({ id: solve.id, puzzle: solve.puzzle }).unwrap()
                toast.success('Solve deleted')
                onClose()
              } catch (e) {
                toast.error(errorMessage(e))
              }
            }}
          >
            Delete solve
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1 text-xs font-medium text-muted">Scramble</p>
          <p className="break-words rounded-lg bg-bg p-3 font-mono text-sm">{solve.scramble}</p>
        </div>
        <div className="flex items-center gap-3">
          <PenaltyControl
            value={solve.penalty}
            disabled={update.isLoading}
            onChange={async (penalty) => {
              try {
                await updatePenalty({ id: solve.id, puzzle: solve.puzzle, penalty }).unwrap()
              } catch (e) {
                toast.error(errorMessage(e))
              }
            }}
          />
          <span className="text-xs text-muted">
            Raw time stays {solveLabel({ ...solve, penalty: 'none' })}
          </span>
        </div>
      </div>
    </Dialog>
  )
}
