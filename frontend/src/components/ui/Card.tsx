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
      className={`rounded-card border border-border bg-surface ${padded ? 'p-5 sm:p-6' : ''} ${interactive ? 'transition-colors duration-150 hover:border-border-strong hover:bg-surface-2' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
})
