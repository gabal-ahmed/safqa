import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getErrorMessage } from '../api/client'
import { auctionsApi } from '../api/endpoints/auctions'
import { bidsApi } from '../api/endpoints/bids'
import { queryKeys } from '../api/queryKeys'
import { useAuth } from '../auth/useAuth'
import { Alert } from '../components/Alert'
import { AuctionResultBanner } from '../components/AuctionResultBanner'
import { BidForm } from '../components/BidForm'
import {
  AuctionStatusBadge,
  Card,
  Countdown,
  EmptyState,
  ErrorState,
  Gallery,
  Price,
  PriceFlash,
  Skeleton,
} from '../components/ui'
import { useAuctionEvents } from '../hooks/useAuctionEvents'
import { useNow } from '../hooks/useNow'
import { useStomp } from '../hooks/useStomp'
import { isAuctionResult } from '../lib/auction'
import { categoryLabel } from '../lib/categories'
import { formatCount, formatDateTime, formatMoney } from '../lib/format'
import { NotFoundPage } from './NotFoundPage'

const BID_PAGE_SIZE = 20

function isNotFound(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404
}

export function AuctionDetailPage() {
  const { id: idParam } = useParams()
  const id = Number(idParam)
  const validId = Number.isInteger(id) && id > 0
  const now = useNow()
  const { user } = useAuth()
  const { connected } = useStomp()
  const [extensionNotice, setExtensionNotice] = useState<{
    auctionId: number
    message: string
  } | null>(null)

  const handleExtended = useCallback(() => {
    setExtensionNotice({ auctionId: id, message: 'تم تمديد المزاد' })
  }, [id])

  useAuctionEvents(validId ? id : null, handleExtended)

  const auctionQuery = useQuery({
    queryKey: queryKeys.auctions.detail(id),
    queryFn: () => auctionsApi.getById(id),
    enabled: validId,
  })
  const bidsQuery = useQuery({
    queryKey: queryKeys.bids.list(id, { page: 0, size: BID_PAGE_SIZE }),
    queryFn: () => bidsApi.getByAuction(id, { page: 0, size: BID_PAGE_SIZE }),
    enabled: validId,
  })

  const auction = auctionQuery.data
  const endTimeMs = auction ? Date.parse(auction.endTime) : Number.NaN
  const countdownExpired = Number.isFinite(endTimeMs) && now >= endTimeMs
  const refetchAuction = auctionQuery.refetch

  // The scheduler runs on an interval, so keep asking until the REST status changes.
  useEffect(() => {
    if (!auction || !countdownExpired) return
    if (auction.status !== 'ACTIVE' && auction.status !== 'SCHEDULED') return

    void refetchAuction()
    const timer = window.setInterval(() => void refetchAuction(), 3_000)
    return () => window.clearInterval(timer)
  }, [auction, countdownExpired, refetchAuction])

  if (!validId) {
    return <NotFoundPage title="مزاد غير صالح" message="رابط المزاد غير صحيح أو غير مكتمل." />
  }

  if (auctionQuery.isPending) {
    return (
      <div role="status" className="grid gap-7 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card padded={false} className="overflow-hidden">
          <Skeleton className="aspect-[4/3] !rounded-none" />
        </Card>
        <Card>
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="mt-4 h-4 w-1/2" />
          <Skeleton className="mt-8 h-40" />
        </Card>
      </div>
    )
  }

  if (auctionQuery.isError) {
    if (isNotFound(auctionQuery.error)) {
      return (
        <NotFoundPage
          title="المزاد غير موجود"
          message={`لم نعثر على مزاد برقم ${formatCount(id)}. قد يكون تم حذفه أو أن الرابط غير صحيح.`}
        />
      )
    }
    return (
      <ErrorState
        title="تعذر تحميل المزاد"
        description={getErrorMessage(auctionQuery.error)}
        onRetry={() => void auctionQuery.refetch()}
      />
    )
  }

  if (!auction) return null

  const hasBids = auction.bidCount > 0
  const showResult = isAuctionResult(auction.status)
  const scheduled = auction.status === 'SCHEDULED'
  const nextMinimum = auction.minNextBid
  const ownBidder = user?.fullName?.trim().toLocaleLowerCase()

  return (
    <section>
      <nav
        aria-label="مسار التنقل"
        className="mb-5 flex flex-wrap items-center gap-1 text-small text-text-muted"
      >
        <Link to="/" className="font-medium text-accent transition-colors duration-150 hover:text-accent-hover">
          المزادات
        </Link>
        <span aria-hidden="true">‹</span>
        <bdi dir="rtl" className="min-w-0 truncate text-text">{auction.productTitle}</bdi>
      </nav>

      {extensionNotice?.auctionId === auction.id && (
        <div className="mb-5" data-testid="extension-notice">
          <Alert tone="info">
            {extensionNotice.message} — انتهي المزاد الآن في {formatDateTime(auction.endTime)}
          </Alert>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:min-w-0 lg:flex-[1.25_1_0%] lg:flex-col lg:gap-5">
          <Card
            padded={false}
            className="order-1 min-w-0 overflow-hidden"
          >
            <Gallery images={auction.images ?? []} alt={auction.productTitle} className="p-2.5 sm:p-4" />
          </Card>

          <Card className="order-3 min-w-0">
            <h2 className="text-h3 font-bold text-text">الوصف</h2>
            <p className="mt-2 text-small leading-[1.9] text-text-muted">
              {auction.productDescription || 'لا يوجد وصف لهذا المزاد.'}
            </p>
          </Card>
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-5">
          <Card className="order-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <h1 className="min-w-0 text-[22px] font-bold text-text sm:text-[26px]">{auction.productTitle}</h1>
              <AuctionStatusBadge status={auction.status} />
            </div>

            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-small text-text-muted sm:gap-x-5">
              <p>
                البائع: <bdi className="text-text">{auction.sellerName}</bdi>
              </p>
              <p>
                الفئة: <bdi className="text-text">{categoryLabel(auction.productCategory)}</bdi>
              </p>
              <p>
                المزايدات: <bdi className="tabular text-text">{formatCount(auction.bidCount)}</bdi>
              </p>
            </div>

            {!showResult && (
              <div className="mt-4 sm:mt-5">
                <p className="mb-1.5 text-small text-text-muted">
                  {countdownExpired
                    ? 'انتهى وقت المزاد، جارٍ إعلان النتيجة'
                    : scheduled
                      ? 'يبدأ المزاد خلال'
                      : 'ينتهي المزاد خلال'}
                </p>
                <Countdown endTime={scheduled ? auction.startTime : auction.endTime} now={now} />
              </div>
            )}

            <p className="mt-4 text-caption text-text-muted sm:mt-5">{showResult ? 'السعر النهائي' : 'السعر الحالي'}</p>
            <p className="mt-1 text-[30px] leading-tight sm:text-[38px]" data-testid="current-price">
              <PriceFlash value={auction.currentPrice}>{formatMoney(auction.currentPrice)}</PriceFlash>
            </p>
            {!showResult && (
              <p className="mt-1 text-caption text-text-muted">
                الحد الأدنى للمزايدة التالية:{' '}
                <bdi className="font-medium tabular text-text">{formatMoney(nextMinimum)}</bdi>
              </p>
            )}

            <div className="mt-5 border-t border-border pt-5">
              {showResult ? (
                <AuctionResultBanner auction={auction} />
              ) : (
                <BidForm auction={auction} hasBids={hasBids} expired={countdownExpired} />
              )}
            </div>
          </Card>

          <Card className="order-4 min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-h3 font-bold text-text">سجل المزايدات</h2>
              <div className="flex flex-wrap items-center gap-3 text-caption text-text-muted">
                {bidsQuery.data && (
                  <span>
                    <bdi className="tabular">{formatCount(bidsQuery.data.totalElements)}</bdi> مزايدة
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${connected ? 'bg-success live-dot' : 'bg-text-faint'}`}
                  />
                  {connected ? 'متصل' : 'غير متصل'}
                </span>
              </div>
            </div>

            {bidsQuery.isPending ? (
              <div role="status" className="space-y-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-12" />
                ))}
              </div>
            ) : bidsQuery.isError ? (
              <ErrorState
                title="تعذر تحميل سجل المزايدات"
                description={getErrorMessage(bidsQuery.error)}
                onRetry={() => void bidsQuery.refetch()}
              />
            ) : !bidsQuery.data || bidsQuery.data.content.length === 0 ? (
              <EmptyState title="لا توجد مزايدات على هذا المزاد بعد." />
            ) : (
              <ol className="max-h-[420px] divide-y divide-border overflow-y-auto">
                {bidsQuery.data.content.map((bid, index) => {
                  const isNewest = index === 0
                  const isOwnBid =
                    Boolean(ownBidder) &&
                    bid.bidderName.trim().toLocaleLowerCase() === ownBidder

                  return (
                    <li key={bid.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-small font-medium text-text">
                          <bdi>{bid.bidderName}</bdi>
                          {isOwnBid && (
                            <span className="rounded-chip border border-accent-line bg-accent-soft px-2 py-0.5 text-caption text-accent">
                              أنت
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[13px] text-text-muted tabular">
                          {formatDateTime(bid.createdAt)}
                        </p>
                      </div>
                      {isNewest ? (
                        <span className="rounded-control bg-gold-soft px-2.5 py-1">
                          <Price className="text-small">{formatMoney(bid.amount)}</Price>
                        </span>
                      ) : (
                        <bdi className="text-small font-semibold tabular text-text">
                          {formatMoney(bid.amount)}
                        </bdi>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </section>
  )
}
