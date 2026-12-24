import { formatCount } from '../../lib/format'

type Row = { key: string; label: string; value: number; detail?: string }

/** Horizontal bars that are also a readable list, so no separate table is needed. */
export function BarList({ rows, unit }: { rows: Row[]; unit: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value))

  return (
    <ul className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.key} title={row.detail ?? `${formatCount(row.value)} ${unit}`}>
          <div className="flex items-baseline justify-between gap-3 text-small">
            <span className="min-w-0 truncate text-text">
              {row.label}
              {row.detail && <span className="ms-2 text-[13px] text-text-muted">{row.detail}</span>}
            </span>
            <span className="shrink-0 font-bold tabular text-text">
              <bdi>{formatCount(row.value)}</bdi>
              <span className="sr-only"> {unit}</span>
            </span>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-2 rounded-e bg-surface-2">
            <div
              className="h-full rounded-e bg-accent-hover"
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
