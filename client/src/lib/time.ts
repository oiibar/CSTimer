export const DNF = 'DNF' as const
export type StatValue = number | typeof DNF | null

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Formats milliseconds the way timers and the WCA display results:
 * truncated to hundredths, minutes shown from one minute up.
 *   9_876 -> "9.87", 61_234 -> "1:01.23", 3_723_450 -> "1:02:03.45"
 */
export function formatMs(ms: number): string {
  const cs = Math.floor(ms / 10)
  const hundredths = pad(cs % 100)
  const totalSeconds = Math.floor(cs / 100)
  const seconds = totalSeconds % 60
  const minutes = Math.floor(totalSeconds / 60) % 60
  const hours = Math.floor(totalSeconds / 3600)
  if (hours) return `${hours}:${pad(minutes)}:${pad(seconds)}.${hundredths}`
  if (minutes) return `${minutes}:${pad(seconds)}.${hundredths}`
  return `${seconds}.${hundredths}`
}

/** Formats a statistic: a time, "DNF", or an em dash when not available yet. */
export function formatStat(value: StatValue): string {
  if (value === null) return '—'
  if (value === DNF) return DNF
  return formatMs(value)
}

/** Seconds for charts; null stays null so lines break at DNFs. */
export const toSeconds = (value: StatValue): number | null =>
  typeof value === 'number' ? Math.round(value / 10) / 100 : null
