import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { getErrorMessage } from '../api/client'
import { auctionsApi } from '../api/endpoints/auctions'
import { queryKeys } from '../api/queryKeys'
import { Alert } from '../components/Alert'
import { AuctionCard } from '../components/AuctionCard'
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui'
import { formatCount } from '../lib/format'

const PAGE_SIZE = 12
const gridClass =
  'grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-[22px] lg:grid-cols-3 xl:grid-cols-4'

export function MyAuctionsPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(0)
  const params = { page, size: PAGE_SIZE }
  const [cancelMessage, setCancelMessage] = useState<string | null>(null)

  const auctionsQuery = useQuery({
    queryKey: queryKeys.auctions.my(params),
    queryFn: () => auctionsApi.getMy(params),
  })

  const cancelMutation = useMutation({
    mutationFn: (id: number) => auctionsApi.cancel(id),
    onSuccess: async (auction) => {
      setCancelMessage(`تم إلغاء المزاد «${auction.productTitle}».`)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.myPrefix }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.activePrefix }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.detail(auction.id) }),
      ])
    },
    onError: (error) => setCancelMessage(getErrorMessage(error)),
  })

  const auctions = auctionsQuery.data?.content ?? []

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-h1 font-bold text-text">مزاداتي</h1>
          <p className="mt-1 text-small text-text-muted">تابع مزاداتك المنتشرة وألغِ ما لم يبدأ بالمزايدة.</p>
        </div>
        <Link to="/auctions/new" className="w-full sm:w-auto">
          <Button data-testid="create-auction-link" className="w-full sm:w-auto">
            <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
            إنشاء مزاد
          </Button>
        </Link>
      </div>

      {cancelMessage && (
        <div className="mb-5" role="status">
          <Alert tone="info">{cancelMessage}</Alert>
        </div>
      )}

      {auctionsQuery.isPending ? (
        <div role="status" className={gridClass}>
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-80 rounded-card" />
          ))}
        </div>
      ) : auctionsQuery.isError ? (
        <ErrorState
          title="تعذر تحميل مزاداتك"
          description={getErrorMessage(auctionsQuery.error)}
          onRetry={() => void auctionsQuery.refetch()}
        />
      ) : auctions.length === 0 ? (
        <EmptyState
          title="لم تنشئ أي مزاد بعد"
          description="ابدأ بإنشاء منتج ثم حدد موعد المزاد."
          action={
            <Link to="/auctions/new">
              <Button>إنشاء أول مزاد</Button>
            </Link>
          }
        />
      ) : (
        <ul className={gridClass}>
          {auctions.map((auction) => {
            const cancellable = auction.status === 'SCHEDULED' || auction.status === 'ACTIVE'
            return (
              <li key={auction.id} data-testid="my-auction-row" className="min-w-0">
                <AuctionCard auction={auction} />
                {cancellable && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
                    <span className="text-caption text-text-muted">
                      {auction.bidCount > 0
                        ? 'لا يمكن الإلغاء بعد بدء المزايدة'
                        : `${formatCount(auction.bidCount)} مزايدة حتى الآن`}
                    </span>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={auction.bidCount > 0 || cancelMutation.isPending}
                      onClick={() => {
                        setCancelMessage(null)
                        cancelMutation.mutate(auction.id)
                      }}
                      data-testid="cancel-auction"
                    >
                      إلغاء المزاد
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {auctionsQuery.data && auctionsQuery.data.totalPages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-3 text-small" aria-label="صفحات مزاداتي">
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
