import { CheckCircle2, CircleSlash, Clock3, Hourglass } from 'lucide-react'
import type { AuctionResponse } from '../api/types/auction'
import { auctionStatusLabels, isAuctionResult } from '../lib/auction'
import type { AuctionResultStatus } from '../lib/auction'
import { formatMoney } from '../lib/format'
import { Price } from './ui'

const resultMessages: Record<AuctionResultStatus, string> = {
  ENDED: 'انتهى المزاد.',
  PENDING_PAYMENT: 'فاز المزايد لكن الدفع لم يكتمل بعد.',
  COMPLETED: 'تمت تسوية المزاد بنجاح.',
  CANCELLED: 'أُلغي المزاد.',
}

const resultStyles: Record<
  AuctionResultStatus,
  { border: string; icon: typeof CheckCircle2; color: string; background: string }
> = {
  ENDED: {
    border: 'border-border',
    icon: Clock3,
    color: 'text-text-muted',
    background: 'bg-surface-2',
  },
  PENDING_PAYMENT: {
    border: 'border-accent-line',
    icon: Hourglass,
    color: 'text-accent',
    background: 'bg-accent-soft',
  },
  COMPLETED: {
    border: 'border-success-line',
    icon: CheckCircle2,
    color: 'text-success',
    background: 'bg-success-soft',
  },
  CANCELLED: {
    border: 'border-danger-line',
    icon: CircleSlash,
    color: 'text-danger',
    background: 'bg-danger-soft',
  },
}

export function AuctionResultBanner({ auction }: { auction: AuctionResponse }) {
  if (!isAuctionResult(auction.status)) return null

  const hasWinner = Boolean(auction.winnerName)
  const showPrice = hasWinner && auction.currentPrice != null
  const style = resultStyles[auction.status]
  const Icon = style.icon

  return (
    <div
      className={`rounded-card border p-4 ${style.border} ${style.background}`}
      data-testid="auction-result-banner"
      role="status"
    >
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className={`mt-0.5 shrink-0 ${style.color}`} size={20} strokeWidth={1.75} />
        <p className="text-small font-semibold text-text">
          نتيجة المزاد — {auctionStatusLabels[auction.status]} — {resultMessages[auction.status]}
        </p>
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-small">
        <div>
          <dt className="text-caption text-text-muted">الفائز</dt>
          <dd className="font-semibold text-text" data-testid="result-winner">
            <bdi>{auction.winnerName ?? 'لا يوجد فائز'}</bdi>
          </dd>
        </div>
        <div>
          <dt className="text-caption text-text-muted">السعر النهائي</dt>
          <dd className="font-semibold" data-testid="result-price">
            <Price>{showPrice ? formatMoney(auction.currentPrice) : '—'}</Price>
          </dd>
        </div>
      </dl>
      {auction.status === 'PENDING_PAYMENT' && (
        <p className="mt-3 text-caption text-text-muted">
          رصيد الفائز لا يكفي لسداد المبلغ المتبقي. بعد شحن المحفظة تُكمل الإدارة التسوية.
        </p>
      )}
    </div>
  )
}
