import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Search } from 'lucide-react'
import { getErrorMessage } from '../api/client'
import { auctionsApi } from '../api/endpoints/auctions'
import { productsApi } from '../api/endpoints/products'
import { queryKeys } from '../api/queryKeys'
import { AuctionCard } from '../components/AuctionCard'
import { Button, EmptyState, ErrorState, Input, Skeleton } from '../components/ui'
import { useActiveAuctionEvents } from '../hooks/useActiveAuctionEvents'
import { categoryLabel } from '../lib/categories'
import { formatCount } from '../lib/format'

const PAGE_SIZE = 12
const gridClass =
  'grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(290px,1fr))] sm:gap-[22px]'

export function HomePage() {
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const params = { page, size: PAGE_SIZE }

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.auctions.active(params, category),
    queryFn: () => auctionsApi.getActive(params, category),
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.products.categories,
    queryFn: productsApi.getCategories,
    staleTime: Infinity,
  })

  useActiveAuctionEvents()

  const query = search.trim().toLocaleLowerCase()
  const visibleAuctions =
    data?.content.filter((auction) => auction.productTitle.toLocaleLowerCase().includes(query)) ?? []

  const selectCategory = (next: string | null) => {
    setCategory(next)
    setPage(0)
  }

  return (
    <section>
      <div className="mb-8">
        <h1 className="text-h1 font-bold text-text">المزادات الجارية</h1>
        <p className="mt-1 text-small text-text-muted">زايد على أفضل المنتجات لحظة بلحظة</p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="تصفية المزادات حسب الفئة">
        <Button
          size="sm"
          variant={category === null ? 'primary' : 'secondary'}
          aria-pressed={category === null}
          onClick={() => selectCategory(null)}
        >
          الكل
        </Button>
        {(categoriesQuery.data ?? []).map((item) => (
          <Button
            key={item}
            size="sm"
            variant={category === item ? 'primary' : 'secondary'}
            aria-pressed={category === item}
            onClick={() => selectCategory(item)}
          >
            {categoryLabel(item)}
          </Button>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-[340px]">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-text-muted"
            size={18}
            strokeWidth={1.75}
          />
          <Input
            type="search"
            dir="rtl"
            aria-label="ابحث عن مزاد بالاسم"
            placeholder="ابحث عن مزاد..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="ps-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {data && (
            <p className="text-small text-text-muted">
              <bdi className="tabular">{formatCount(data.totalElements)}</bdi> مزاد متاح
              {category && ` في ${categoryLabel(category)}`}
            </p>
          )}
          {data && data.totalPages > 1 && (
            <nav className="flex items-center gap-3 text-small" aria-label="صفحات المزادات">
              <Button
                variant="secondary"
                disabled={page === 0}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
              >
                السابق
              </Button>
              <span className="whitespace-nowrap text-text-muted">
                صفحة <bdi className="tabular text-text">{formatCount(page + 1)}</bdi> من{' '}
                <bdi className="tabular text-text">{formatCount(data.totalPages)}</bdi>
              </span>
              <Button
                variant="secondary"
                disabled={page >= data.totalPages - 1}
                onClick={() => setPage((current) => current + 1)}
              >
                التالي
              </Button>
            </nav>
          )}
        </div>
      </div>

      {isPending ? (
        <div role="status" className={gridClass}>
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="overflow-hidden rounded-card border border-border bg-surface">
              <Skeleton className="aspect-[4/3] !rounded-none" />
              <div className="space-y-3 p-4">
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-8 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="تعذر تحميل المزادات"
          description={getErrorMessage(error)}
          onRetry={() => void refetch()}
        />
      ) : !data || data.content.length === 0 || visibleAuctions.length === 0 ? (
        <EmptyState
          title="لا توجد مزادات نشطة الآن"
          description={
            query
              ? 'لا توجد نتائج مطابقة لبحثك.'
              : category
                ? 'لا توجد مزادات في هذه الفئة حالياً.'
                : 'عد لاحقاً لمشاهدة المزادات الجديدة.'
          }
        />
      ) : (
        <div className={gridClass}>
          {visibleAuctions.map((auction) => (
            <AuctionCard key={auction.id} auction={auction} />
          ))}
        </div>
      )}
    </section>
  )
}
