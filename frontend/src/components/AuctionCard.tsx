import { Clock3, Gavel } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { AuctionResponse } from '../api/types/auction'
import { useNow } from '../hooks/useNow'
import { auctionStatusLabels } from '../lib/auction'
import { categoryLabel } from '../lib/categories'
import { compactRemaining } from '../lib/countdown'
import { formatCount, formatMoney } from '../lib/format'
import { AuctionStatusBadge, Card, PriceFlash, ProductImage } from './ui'

function TimeChip({ auction }: { auction: AuctionResponse }) {
  const now = useNow()
  const scheduled = auction.status === 'SCHEDULED'
  if (!scheduled && auction.status !== 'ACTIVE') return null

  const { label, seconds } = compactRemaining(scheduled ? auction.startTime : auction.endTime, now)
  const ended = !scheduled && seconds === 0
  const urgent = !scheduled && !ended && seconds < 3_600

  return (
    <span
      className={`absolute bottom-3 start-3 inline-flex items-center gap-1.5 rounded-chip px-3 py-1 text-[13px] font-medium ${
        urgent ? 'bg-urgent text-white' : 'bg-navy text-white'
      }`}
    >
      <Clock3 aria-hidden="true" size={14} strokeWidth={2} />
      {ended ? (
        'انتهى الوقت'
      ) : (
        <>
          {scheduled ? 'يبدأ خلال' : 'متبقي'} <bdi className="tabular">{label}</bdi>
        </>
      )}
    </span>
  )
}

export function AuctionCard({ auction }: { auction: AuctionResponse }) {
  const active = auction.status === 'ACTIVE'
  const hasBids = auction.bidCount > 0

  return (
    <Link
      to={`/auctions/${auction.id}`}
      data-testid="auction-card"
      data-auction-id={auction.id}
      className="group block h-full rounded-card"
    >
      <Card interactive padded={false} className="flex h-full flex-col overflow-hidden">
        <div className="relative border-b border-border">
          <ProductImage
            src={auction.images?.[0]}
            alt={auction.productTitle}
            aspectRatio="4 / 3"
            framed={false}
            radius="none"
          />
          <TimeChip auction={auction} />
          {active ? (
            <span className="sr-only">{auctionStatusLabels.ACTIVE}</span>
          ) : (
            <span className="absolute end-3 top-3 rounded-chip bg-surface">
              <AuctionStatusBadge status={auction.status} />
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          <p className="truncate text-[13px] text-text-muted">
            {categoryLabel(auction.productCategory)} · <bdi>{auction.sellerName}</bdi>
          </p>
          <h2 className="mt-1 line-clamp-2 text-[16px] font-semibold leading-[1.6] text-text">
            <bdi dir="rtl">{auction.productTitle}</bdi>
          </h2>

          <div className="mt-auto flex items-end justify-between gap-3 pt-4">
            <div className="min-w-0">
              <p className="text-[13px] text-text-muted">{hasBids ? 'أعلى مزايدة' : 'يبدأ من'}</p>
              <p className="text-[20px] leading-tight" data-testid="card-current-price">
                <PriceFlash value={auction.currentPrice} className="!px-0">
                  {formatMoney(auction.currentPrice ?? auction.startingPrice)}
                </PriceFlash>
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-chip px-2.5 py-1 text-[13px] font-medium ${
                hasBids ? 'bg-gold-soft text-gold-ink' : 'bg-surface-2 text-text-muted'
              }`}
            >
              <Gavel aria-hidden="true" size={14} strokeWidth={2} />
              <bdi className="tabular">{formatCount(auction.bidCount)}</bdi>
              <span className="sr-only">مزايدة</span>
            </span>
          </div>
        </div>
      </Card>
    </Link>
  )
}
