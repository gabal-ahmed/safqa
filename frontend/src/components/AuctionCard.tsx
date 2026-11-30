import { Clock3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { AuctionResponse } from '../api/types/auction'
import { useNow } from '../hooks/useNow'
import { categoryLabel } from '../lib/categories'
import { formatCount, formatMoney } from '../lib/format'
import { AuctionStatusBadge, Button, Card, PriceFlash, ProductImage } from './ui'

const twoDigitFormatter = new Intl.NumberFormat('ar-EG', {
  minimumIntegerDigits: 2,
  useGrouping: false,
})

export function AuctionCard({ auction }: { auction: AuctionResponse }) {
  const now = useNow()
  const endTime = Date.parse(auction.endTime)
  const remainingSeconds = Number.isNaN(endTime)
    ? 0
    : Math.max(0, Math.floor((endTime - now) / 1000))
  const hours = Math.floor(remainingSeconds / 3_600)
  const minutes = Math.floor((remainingSeconds % 3_600) / 60)
  const seconds = remainingSeconds % 60
  const remainingLabel = Number.isNaN(endTime)
    ? '—'
    : `${twoDigitFormatter.format(hours)}:${twoDigitFormatter.format(minutes)}:${twoDigitFormatter.format(seconds)}`
  const urgent = remainingSeconds < 3_600

  return (
    <Link
      to={`/auctions/${auction.id}`}
      data-testid="auction-card"
      data-auction-id={auction.id}
      className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      <Card interactive padded={false} className="h-full overflow-hidden">
        <div className="relative">
          <ProductImage
            src={auction.images?.[0]}
            alt={auction.productTitle}
            aspectRatio="4 / 3"
            framed={false}
            radius="none"
          />
          <span
            className={`absolute end-3 top-3 inline-flex items-center gap-1.5 rounded-chip border border-border-strong bg-bg/80 px-2.5 py-1 text-caption backdrop-blur-sm ${urgent ? 'text-urgent' : 'text-text'}`}
          >
            <Clock3 aria-hidden="true" size={14} strokeWidth={1.75} />
            <bdi className="tabular">متبقي {remainingLabel}</bdi>
          </span>
        </div>

        <div className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <AuctionStatusBadge status={auction.status} />
            <span className="text-caption text-text-muted">{categoryLabel(auction.productCategory)}</span>
          </div>

          <h2 className="mt-3 line-clamp-2 text-[17px] font-bold leading-[1.5] text-text">
            {auction.productTitle}
          </h2>

          <p className="mt-1 truncate text-caption text-text-muted">
            البائع: <bdi className="text-text">{auction.sellerName}</bdi>
          </p>

          <div className="mt-4 flex items-end justify-between gap-3 border-t border-border pt-4">
            <div className="min-w-0">
              <p className="text-caption text-text-muted">السعر الحالي</p>
              <p className="mt-0.5 text-[22px] font-extrabold leading-tight" data-testid="card-current-price">
                <PriceFlash value={auction.currentPrice}>{formatMoney(auction.currentPrice)}</PriceFlash>
              </p>
              <p className="mt-0.5 text-caption text-text-muted">
                الحد الأدنى: <bdi className="tabular text-text">{formatMoney(auction.minNextBid)}</bdi>
              </p>
            </div>
            <Button as="span" className="shrink-0">
              {auction.status === 'ACTIVE' ? 'زايد الآن' : 'عرض التفاصيل'}
            </Button>
          </div>

          <p className="mt-3 text-caption text-text-muted">
            <bdi className="tabular">{formatCount(auction.bidCount)}</bdi> مزايدة
          </p>
        </div>
      </Card>
    </Link>
  )
}
