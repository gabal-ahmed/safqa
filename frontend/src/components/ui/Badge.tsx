import type { ReactNode } from 'react'
import type { AuctionStatus } from '../../api/types/enums'
import { auctionStatusLabels } from '../../lib/auction'

type BadgeTone = 'success' | 'accent' | 'muted' | 'danger' | 'urgent'
type BadgeVariant = 'soft' | 'outline'

const softStyles: Record<BadgeTone, string> = {
  success: 'bg-success-soft text-success border-success-line',
  accent: 'bg-accent-soft text-accent border-accent-line',
  muted: 'bg-muted-soft text-text-muted border-muted-line',
  danger: 'bg-danger-soft text-danger border-danger-line',
  urgent: 'bg-urgent-soft text-urgent border-danger-line',
}

const outlineStyles: Record<BadgeTone, string> = {
  success: 'bg-transparent text-success border-success',
  accent: 'bg-transparent text-accent border-accent',
  muted: 'bg-transparent text-text-muted border-border-strong',
  danger: 'bg-transparent text-danger border-danger',
  urgent: 'bg-transparent text-urgent border-urgent',
}

export function Badge({
  tone = 'accent',
  variant = 'soft',
  dashed = false,
  className = '',
  children,
}: {
  tone?: BadgeTone
  variant?: BadgeVariant
  dashed?: boolean
  className?: string
  children: ReactNode
}) {
  const colorStyles = variant === 'outline' ? outlineStyles[tone] : softStyles[tone]

  return (
    <span
      className={`inline-flex items-center rounded-chip border px-3 py-1 text-[13px] font-medium leading-5 ${colorStyles} ${dashed ? 'border-dashed' : ''} ${className}`}
    >
      {children}
    </span>
  )
}

const statusStyles: Record<
  AuctionStatus,
  { tone: BadgeTone; variant?: BadgeVariant; dashed?: boolean }
> = {
  ACTIVE: { tone: 'success' },
  SCHEDULED: { tone: 'accent' },
  ENDED: { tone: 'muted' },
  PENDING_PAYMENT: { tone: 'accent', dashed: true },
  COMPLETED: { tone: 'success', variant: 'outline' },
  CANCELLED: { tone: 'danger' },
}

export function AuctionStatusBadge({ status }: { status: AuctionStatus }) {
  const style = statusStyles[status]

  return (
    <Badge tone={style.tone} variant={style.variant} dashed={style.dashed}>
      {auctionStatusLabels[status]}
    </Badge>
  )
}
