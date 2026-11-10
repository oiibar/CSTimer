/** A 3x3 cube face. Decorative: the brand name is always next to it. */
export function Logo({ size = 24 }: { size?: number }) {
  const colors = [
    '#f5f5f5',
    '#56c4a0',
    '#f5be55',
    '#f47171',
    '#5b8def',
    '#f5be55',
    '#56c4a0',
    '#f5f5f5',
    '#f47171',
  ]
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <rect width="30" height="30" rx="6" fill="#0b0f14" />
      {colors.map((c, i) => (
        <rect
          key={i}
          x={2.5 + (i % 3) * 8.5}
          y={2.5 + Math.floor(i / 3) * 8.5}
          width="7.5"
          height="7.5"
          rx="1.6"
          fill={c}
        />
      ))}
    </svg>
  )
}
