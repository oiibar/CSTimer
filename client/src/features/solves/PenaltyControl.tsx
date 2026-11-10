import type { Penalty } from '@/api/types'
import { PENALTY_LABELS } from './format'

const OPTIONS: Penalty[] = ['none', 'plus2', 'dnf']

/** Segmented control (radio group semantics via aria-pressed buttons). */
export function PenaltyControl({
  value,
  onChange,
  disabled,
  label = 'Penalty',
}: {
  value: Penalty
  onChange: (p: Penalty) => void
  disabled?: boolean
  label?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border border-border p-0.5"
    >
      {OPTIONS.map((p) => (
        <button
          key={p}
          type="button"
          disabled={disabled}
          aria-pressed={value === p}
          onClick={() => value !== p && onChange(p)}
          className={`min-w-12 rounded-md px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
            value === p
              ? p === 'dnf'
                ? 'bg-danger/20 text-danger'
                : p === 'plus2'
                  ? 'bg-warn/20 text-warn'
                  : 'bg-raised text-fg'
              : 'text-muted hover:text-fg'
          }`}
        >
          {PENALTY_LABELS[p]}
        </button>
      ))}
    </div>
  )
}
