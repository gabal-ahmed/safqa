import { ArrowLeft, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Toast, ToastTone } from '../toastContext'

const dotClasses: Record<ToastTone, string> = {
  info: 'bg-accent',
  success: 'bg-success',
  error: 'bg-danger',
}

export function ToastCard({
  toast,
  onDismiss,
}: {
  toast: Toast
  onDismiss: (id: number) => void
}) {
  const tone = toast.tone ?? 'info'

  return (
    <div
      data-testid="toast"
      role={tone === 'error' ? 'alert' : 'status'}
      className="flex w-full items-start gap-3 rounded-card border border-border bg-surface p-4 shadow-dialog"
    >
      <span
        aria-hidden="true"
        className={`mt-2 h-2 w-2 shrink-0 rounded-full ${dotClasses[tone]}`}
      />
      <div className="min-w-0 flex-1">
        <p className="text-small font-semibold text-text">
          <bdi>{toast.title}</bdi>
        </p>
        {toast.message && (
          <p className="mt-1 text-caption leading-5 text-text-muted">
            <bdi>{toast.message}</bdi>
          </p>
        )}
        {toast.href && (
          <Link
            to={toast.href}
            className="mt-2 inline-flex items-center gap-1 text-caption font-medium text-accent hover:text-accent-hover"
          >
            عرض المزاد
            <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.75} />
          </Link>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="إغلاق التنبيه"
        className="rounded-control p-1 text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-text"
      >
        <X aria-hidden="true" size={18} strokeWidth={1.75} />
      </button>
    </div>
  )
}

