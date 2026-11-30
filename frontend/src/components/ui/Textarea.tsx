import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'

type TextareaProps = ComponentPropsWithoutRef<'textarea'> & {
  label?: string
  hint?: ReactNode
  error?: string
}

export function Textarea({ label, hint, error, className = '', id, ...props }: TextareaProps) {
  const generatedId = useId()
  const textareaId = id ?? generatedId
  const describedBy =
    [hint && `${textareaId}-hint`, error && `${textareaId}-error`].filter(Boolean).join(' ') ||
    undefined

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={textareaId} className="mb-1.5 block text-[13px] font-medium text-text-muted">
          {label}
        </label>
      )}
      <textarea
        id={textareaId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`control min-h-24 resize-y ${error ? 'control-error' : ''} ${className}`}
        {...props}
      />
      {hint && !error && (
        <p id={`${textareaId}-hint`} className="mt-1 text-[13px] text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${textareaId}-error`} role="alert" className="mt-1 text-[13px] leading-5 text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
