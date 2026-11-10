import { useSummaryQuery } from '@/api/endpoints'
import { setPuzzle } from '@/app/preferences'
import { useAppDispatch, useAppSelector } from '@/app/store'
import { SelectField } from '@/components/ui/Field'
import { PUZZLES, PUZZLE_LABELS, isPuzzle } from '@/lib/puzzles'

/** Puzzle selector shared by every page; shows the solve count per puzzle. */
export function PuzzlePicker() {
  const dispatch = useAppDispatch()
  const puzzle = useAppSelector((s) => s.preferences.puzzle)
  const { data: summary } = useSummaryQuery()
  const counts = new Map(summary?.map((s) => [s.puzzle, s.count]))

  return (
    <div className="w-44">
      <SelectField
        label="Puzzle"
        value={puzzle}
        onChange={(e) => isPuzzle(e.target.value) && dispatch(setPuzzle(e.target.value))}
        options={PUZZLES.map((p) => ({
          value: p,
          label: counts.has(p) ? `${PUZZLE_LABELS[p]} (${counts.get(p)})` : PUZZLE_LABELS[p],
        }))}
      />
    </div>
  )
}
