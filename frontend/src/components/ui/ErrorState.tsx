import type { ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { Button } from './Button'

export function ErrorState({
  title = 'تعذر تحميل البيانات',
  description,
  action,
  onRetry,
  retryLabel = 'إعادة المحاولة',
}: {
  title?: string
  description?: string
  action?: ReactNode
  onRetry?: () => void
  retryLabel?: string
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-card border border-danger-line bg-danger-soft px-6 py-8 text-center"
    >
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
        <CircleAlert aria-hidden="true" size={20} strokeWidth={1.75} />
      </span>
      <h3 className="text-h3 font-bold text-text">{title}</h3>
      {description && <p className="mt-1 text-small text-text-muted">{description}</p>}
      {(action || onRetry) && (
        <div className="mt-4">
          {action ??
            (onRetry && (
              <Button variant="secondary" onClick={onRetry}>
                {retryLabel}
              </Button>
            ))}
        </div>
      )}
    </div>
  )
}
