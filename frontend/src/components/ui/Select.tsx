import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type SelectProps = ComponentPropsWithoutRef<'select'> & {
  label?: string
  hint?: ReactNode
  error?: string
}

export function Select({ label, hint, error, className = '', id, children, ...props }: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const describedBy =
    [hint && `${selectId}-hint`, error && `${selectId}-error`].filter(Boolean).join(' ') ||
    undefined

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className="mb-1.5 block text-[13px] font-medium text-text-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`control appearance-none pe-10 ${error ? 'control-error' : ''} ${className}`}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute inset-inline-end-3 top-1/2 -translate-y-1/2 text-text-muted"
          size={18}
          strokeWidth={1.75}
        />
      </div>
      {hint && !error && (
        <p id={`${selectId}-hint`} className="mt-1 text-[13px] text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${selectId}-error`} role="alert" className="mt-1 text-[13px] leading-5 text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
