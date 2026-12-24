import { forwardRef, type ComponentPropsWithoutRef } from 'react'

type CardProps = ComponentPropsWithoutRef<'div'> & {
  interactive?: boolean
  /** Set to false when the card owns its own inner padding (e.g. image cards). */
  padded?: boolean
}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { interactive = false, padded = true, className = '', children, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`rounded-card border border-border bg-surface shadow-card ${padded ? 'p-5 sm:p-6' : ''} ${interactive ? 'transition duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-lift' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
})
