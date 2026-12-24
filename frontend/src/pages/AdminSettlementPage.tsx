import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getErrorMessage } from '../api/client'
import { auctionsApi, settlementApi } from '../api/endpoints/auctions'
import { queryKeys } from '../api/queryKeys'
import type { AuctionStatus } from '../api/types/enums'
import { Alert } from '../components/Alert'
import {
  AuctionStatusBadge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Price,
  ProductImage,
  Select,
  Skeleton,
} from '../components/ui'
import { useNow } from '../hooks/useNow'
import { auctionStatusLabels } from '../lib/auction'
import { categoryLabel } from '../lib/categories'
import { formatCount, formatDateTime, formatMoney } from '../lib/format'

const PAGE_SIZE = 12
const statuses: AuctionStatus[] = [
  'SCHEDULED',
  'ACTIVE',
  'ENDED',
  'PENDING_PAYMENT',
  'COMPLETED',
  'CANCELLED',
]

export function AdminSettlementPage() {
  const queryClient = useQueryClient()
  const now = useNow()
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState<AuctionStatus | ''>('')
  const [message, setMessage] = useState<string | null>(null)
  const params = { page, size: PAGE_SIZE }

  const auctionsQuery = useQuery({
    queryKey: queryKeys.auctions.all(params, status || null),
    queryFn: () => auctionsApi.getAll(params, status || null),
  })

  const settleMutation = useMutation({
    mutationFn: (id: number) => settlementApi.settle(id),
    onSuccess: async (result) => {
      setMessage(result.message ?? `تمت تسوية المزاد #${result.auctionId} بنجاح.`)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.allPrefix }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.activePrefix }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.detail(result.auctionId) }),
      ])
    },
    onError: (error) => setMessage(getErrorMessage(error)),
  })

  const auctions = auctionsQuery.data?.content ?? []

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1 font-bold text-text">لوحة التسوية</h1>
          <p className="mt-1 text-small text-text-muted">
            راجع كل المزادات، واستخدم التسوية اليدوية للمزادات المنتهية التي لم تُسوَّ تلقائياً.
          </p>
        </div>
        <div className="w-full sm:max-w-56">
          <Select
            label="تصفية حسب الحالة"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as AuctionStatus | '')
              setPage(0)
            }}
            data-testid="admin-status-filter"
          >
            <option value="">كل الحالات</option>
            {statuses.map((item) => (
              <option key={item} value={item}>
                {auctionStatusLabels[item]}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {message && <div className="mb-5"><Alert tone="info">{message}</Alert></div>}

      {auctionsQuery.isPending ? (
        <div role="status" className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-card" />
          ))}
        </div>
      ) : auctionsQuery.isError ? (
        <ErrorState
          title="تعذر تحميل المزادات"
          description={getErrorMessage(auctionsQuery.error)}
          onRetry={() => void auctionsQuery.refetch()}
        />
      ) : auctions.length === 0 ? (
        <EmptyState title="لا توجد مزادات مطابقة" description="غيّر عامل التصفية أو عد لاحقاً." />
      ) : (
        <ul className="space-y-3">
          {auctions.map((auction) => {
            const expired = Date.parse(auction.endTime) <= now
            const canSettle =
              expired && auction.status !== 'COMPLETED' && auction.status !== 'CANCELLED'

            return (
              <li key={auction.id} data-testid="admin-auction-row">
                <Card className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                    <div className="flex items-start gap-3 sm:contents">
                      <ProductImage
                        src={auction.images?.[0]}
                        alt={auction.productTitle}
                        className="!h-20 !w-24 shrink-0 sm:!w-28"
                        radius="thumb"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-small font-bold text-text">
                            {auction.productTitle}
                          </h2>
                          <AuctionStatusBadge status={auction.status} />
                        </div>
                        <p className="mt-1 text-caption text-text-muted">
                          #{formatCount(auction.id)} · {categoryLabel(auction.productCategory)} · البائع:{' '}
                          <bdi>{auction.sellerName}</bdi>
                        </p>
                        <p className="mt-1 text-caption text-text-muted">
                          الانتهاء: <bdi>{formatDateTime(auction.endTime)}</bdi> · المزايدات:{' '}
                          <bdi className="tabular">{formatCount(auction.bidCount)}</bdi> · الفائز:{' '}
                          <bdi>{auction.winnerName ?? '—'}</bdi>
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full items-center justify-between gap-3 border-t border-border pt-3 sm:w-auto sm:border-t-0 sm:pt-0">
                      <div className="sm:text-end">
                        <p className="text-caption text-text-muted">السعر النهائي</p>
                        <Price className="text-small font-bold">{formatMoney(auction.currentPrice)}</Price>
                      </div>
                      <Button
                        size="sm"
                        variant={canSettle ? 'primary' : 'secondary'}
                        disabled={!canSettle || settleMutation.isPending}
                        onClick={() => {
                          setMessage(null)
                          settleMutation.mutate(auction.id)
                        }}
                        data-testid="settle-auction"
                      >
                        تسوية
                      </Button>
                    </div>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      {auctionsQuery.data && auctionsQuery.data.totalPages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-3 text-small" aria-label="صفحات لوحة التسوية">
          <Button
            variant="secondary"
            disabled={page === 0}
            onClick={() => setPage((current) => Math.max(0, current - 1))}
          >
            السابق
          </Button>
          <span className="text-text-muted">
            صفحة <bdi className="tabular text-text">{formatCount(page + 1)}</bdi> من{' '}
            <bdi className="tabular text-text">{formatCount(auctionsQuery.data.totalPages)}</bdi>
          </span>
          <Button
            variant="secondary"
            disabled={page >= auctionsQuery.data.totalPages - 1}
            onClick={() => setPage((current) => current + 1)}
          >
            التالي
          </Button>
        </nav>
      )}
    </section>
  )
}
