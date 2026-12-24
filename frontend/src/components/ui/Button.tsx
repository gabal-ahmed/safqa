import type { ComponentPropsWithoutRef } from 'react'
import { LoaderCircle } from 'lucide-react'

type ButtonVariant = 'primary' | 'gold' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  /** Render a non-interactive visual button, e.g. inside a whole-card link. */
  as?: 'button' | 'span'
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-text-on-accent hover:bg-accent-hover active:bg-accent-pressed',
  gold: 'bg-gold text-navy hover:bg-gold-hover active:bg-gold-pressed',
  secondary:
    'border border-border-strong bg-surface text-text hover:border-accent hover:text-accent active:border-accent-pressed active:text-accent-pressed',
  ghost:
    'text-text-muted hover:bg-surface-2 hover:text-text active:text-accent-pressed',
  danger:
    'border border-danger bg-transparent text-danger hover:bg-danger-soft active:border-accent-pressed active:text-accent-pressed',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-caption',
  md: 'h-11 px-5 text-small',
  lg: 'h-13 px-[17px] text-body',
}

export function Button({
  as = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading
  const classes = `relative inline-flex items-center justify-center gap-2 rounded-control font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`
  const content = (
    <>
      <span className={loading ? 'invisible inline-flex items-center gap-2' : 'inline-flex items-center gap-2'}>
        {children}
      </span>
      {loading && (
        <LoaderCircle
          aria-hidden="true"
          className="absolute h-[18px] w-[18px] animate-spin text-current"
          strokeWidth={1.75}
        />
      )}
    </>
  )

  if (as === 'span') {
    return <span className={classes}>{content}</span>
  }

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={classes}
      {...props}
    >
      {content}
    </button>
  )
}
