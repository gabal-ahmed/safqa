import type { ReactNode } from 'react'

export function Alert({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  const classes =
    tone === 'error'
      ? 'border-danger-line bg-danger-soft text-danger'
      : 'border-accent-line bg-accent-soft text-accent'

  return <div className={`rounded-card border px-4 py-3 text-small ${classes}`}>{children}</div>
}
