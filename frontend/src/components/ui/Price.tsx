import { useEffect, useRef, useState, type ReactNode } from 'react'

type PriceTone = 'accent' | 'text' | 'success' | 'danger'

const toneClasses: Record<PriceTone, string> = {
  accent: 'text-accent',
  text: 'text-text',
  success: 'text-success',
  danger: 'text-danger',
}

export function Price({
  children,
  tone = 'accent',
  className = '',
}: {
  children: ReactNode
  tone?: PriceTone
  className?: string
}) {
  return (
    <bdi className={`font-display font-bold tabular ${toneClasses[tone]} ${className}`}>{children}</bdi>
  )
}

export function PriceFlash({
  value,
  children,
  tone = 'accent',
  className = '',
}: {
  value: string | number | null | undefined
  children: ReactNode
  tone?: PriceTone
  className?: string
}) {
  const previousValue = useRef(value)
  const [flashing, setFlashing] = useState(false)

  useEffect(() => {
    if (previousValue.current === value) return
    previousValue.current = value
    setFlashing(true)
    const timer = window.setTimeout(() => setFlashing(false), 600)
    return () => window.clearTimeout(timer)
  }, [value])

  return (
    <bdi
      className={`inline-block rounded-control px-1 font-display font-bold tabular ${toneClasses[tone]} ${flashing ? 'price-flash' : ''} ${className}`}
    >
      {children}
    </bdi>
  )
}
