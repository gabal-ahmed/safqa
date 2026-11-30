import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'

type InputProps = ComponentPropsWithoutRef<'input'> & {
  label?: string
  hint?: ReactNode
  error?: string
  /** Presentational trailing control, e.g. a password visibility toggle. */
  trailing?: ReactNode
}

export function Input({ label, hint, error, trailing, className = '', id, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const describedBy =
    [hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') ||
    undefined

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-medium text-text-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`control ${trailing ? 'pe-11' : ''} ${error ? 'control-error' : ''} ${className}`}
          {...props}
        />
        {trailing && (
          <div className="absolute inset-inline-end-1.5 top-1/2 -translate-y-1/2">{trailing}</div>
        )}
      </div>
      {hint && !error && (
        <p id={`${inputId}-hint`} className="mt-1 text-[13px] text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} role="alert" className="mt-1 text-[13px] leading-5 text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
