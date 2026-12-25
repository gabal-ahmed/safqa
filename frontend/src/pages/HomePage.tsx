import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getErrorMessage } from '../api/client'
import { auctionsApi } from '../api/endpoints/auctions'
import { productsApi } from '../api/endpoints/products'
import { queryKeys } from '../api/queryKeys'
import type { AuctionResponse } from '../api/types/auction'
import { AuctionCard } from '../components/AuctionCard'
import { Pagination } from '../components/Pagination'
import { EmptyState, ErrorState, PriceFlash, ProductImage, Skeleton } from '../components/ui'
import { useActiveAuctionEvents } from '../hooks/useActiveAuctionEvents'
import { useRefetchWhenEnded } from '../hooks/useRefetchWhenEnded'
import { useNow } from '../hooks/useNow'
import { categoryLabel, INTERNAL_CATEGORY } from '../lib/categories'
import { compactRemaining } from '../lib/countdown'
import { formatCount, formatMoney } from '../lib/format'

const PAGE_SIZE = 20
/** The API has no text search, so searching filters one large page instead. */
const SEARCH_SIZE = 200
const gridClass = 'grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]'

function ClosingNext({ auction }: { auction: AuctionResponse }) {
  const now = useNow()

  return (
    <Link
      to={`/auctions/${auction.id}`}
      className="group block overflow-hidden rounded-card bg-surface text-text shadow-lift"
    >
      <ProductImage
        src={auction.images?.[0]}
        alt={auction.productTitle}
        aspectRatio="16 / 10"
        framed={false}
        radius="none"
      />
      <div className="flex items-center justify-between gap-4 bg-gold px-5 py-2.5 text-navy">
        <span className="text-small font-bold">أقرب مزاد للانتهاء</span>
        <bdi className="font-display text-[20px] font-bold tabular">
          {compactRemaining(auction.endTime, now).label}
        </bdi>
      </div>
      <div className="flex items-end justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="truncate font-display text-[17px] font-semibold">
            <bdi dir="rtl">{auction.productTitle}</bdi>
          </p>
          <p className="mt-1 text-[22px] leading-tight">
            <PriceFlash value={auction.currentPrice} className="!px-0">
              {formatMoney(auction.currentPrice ?? auction.startingPrice)}
            </PriceFlash>
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-small font-bold text-gold-ink">
          ادخل المزاد
          <ArrowLeft
            aria-hidden="true"
            size={17}
            strokeWidth={2}
            className="transition-transform duration-200 group-hover:-translate-x-1"
          />
        </span>
      </div>
    </Link>
  )
}

export function HomePage() {
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const resultsRef = useRef<HTMLElement>(null)

  const query = search.trim().toLocaleLowerCase()
  const params = query ? { page: 0, size: SEARCH_SIZE } : { page, size: PAGE_SIZE }
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.auctions.active(params, category),
    queryFn: () => auctionsApi.getActive(params, category),
    placeholderData: keepPreviousData,
  })
  // The API orders active auctions by end time, so the first one closes next.
  const closingParams = { page: 0, size: 1 }
  const closingQuery = useQuery({
    queryKey: queryKeys.auctions.active(closingParams),
    queryFn: () => auctionsApi.getActive(closingParams),
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.products.categories,
    queryFn: productsApi.getCategories,
    staleTime: Infinity,
  })

  useActiveAuctionEvents()
  useRefetchWhenEnded(data?.content)
  useRefetchWhenEnded(closingQuery.data?.content)

  const visibleAuctions =
    data?.content.filter((auction) => auction.productTitle.toLocaleLowerCase().includes(query)) ?? []
  const closingNext = closingQuery.data?.content[0]
  const categories = [
    null,
    ...(categoriesQuery.data ?? []).filter((item) => item !== INTERNAL_CATEGORY),
  ]

  const changePage = (next: number) => {
    setPage(next)
    resultsRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <>
      <section className="navy-panel text-white">
        <div className="page-shell grid items-center gap-10 py-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16 lg:py-14">
          <div>
            <h1 className="max-w-xl text-[34px] font-bold !leading-[1.4] sm:text-[48px]">
              زايد بثقة، واكسب <span className="text-gold">الصفقة</span>
            </h1>
            <p className="mt-4 max-w-lg text-[17px] text-navy-text">
              الأسعار تتحدث أمامك لحظة بلحظة. يُحجز التأمين من محفظتك، ويعود إليك كاملاً إن ذهب المزاد لغيرك.
            </p>
            <form
              role="search"
              className="relative mt-8 max-w-lg"
              onSubmit={(event) => {
                event.preventDefault()
                resultsRef.current?.scrollIntoView({ block: 'start' })
              }}
            >
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-text-muted"
                size={20}
                strokeWidth={1.75}
              />
              <input
                type="search"
                aria-label="ابحث عن مزاد بالاسم"
                placeholder="ابحث عن ساعة، لابتوب، شقة..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-14 w-full rounded-card bg-surface pe-28 ps-12 text-[16px] text-text outline-none placeholder:text-text-faint focus-visible:ring-3 focus-visible:ring-gold"
              />
              <button
                type="submit"
                className="absolute end-2 top-2 h-10 rounded-control bg-navy-2 px-5 text-small font-bold text-white transition-colors duration-150 hover:bg-navy-3"
              >
                بحث
              </button>
            </form>
          </div>

          <div className="w-full max-w-md justify-self-center lg:justify-self-end">
            {closingNext ? (
              <ClosingNext auction={closingNext} />
            ) : closingQuery.isPending ? (
              <div className="aspect-[4/3] rounded-card bg-navy-2" />
            ) : null}
          </div>
        </div>
      </section>

      <section ref={resultsRef} className="page-shell scroll-mt-16 py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="text-h2 font-bold text-text">المزادات الجارية</h2>
          {data && (
            <p className="text-small text-text-muted" role="status">
              {query
                ? `${formatCount(visibleAuctions.length)} نتيجة`
                : `${formatCount(data.totalElements)} مزاد متاح`}
              {category && ` في ${categoryLabel(category)}`}
            </p>
          )}
        </div>

        <div
          role="group"
          aria-label="تصفية المزادات حسب الفئة"
          className="no-scrollbar -mx-4 mb-7 mt-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {categories.map((item) => (
            <button
              key={item ?? 'all'}
              type="button"
              aria-pressed={category === item}
              onClick={() => {
                setCategory(item)
                setPage(0)
              }}
              className={`h-10 shrink-0 whitespace-nowrap rounded-chip border px-5 text-small font-medium transition-colors duration-150 ${
                category === item
                  ? 'border-navy bg-navy text-white'
                  : 'border-border-strong bg-surface text-text hover:border-accent-hover'
              }`}
            >
              {item ? categoryLabel(item) : 'الكل'}
            </button>
          ))}
        </div>

        {isPending ? (
          <div role="status" aria-label="جارٍ تحميل المزادات" className={gridClass}>
            {Array.from({ length: 8 }).map((_, index) => (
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
        ) : visibleAuctions.length === 0 ? (
          <EmptyState
            title={query ? 'لا توجد نتائج مطابقة' : 'لا توجد مزادات نشطة الآن'}
            description={
              query
                ? 'جرّب كلمة أقصر، أو اختر «الكل» للبحث في كل الفئات.'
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

        {data && !query && (
          <Pagination
            page={page}
            totalPages={data.totalPages}
            onChange={changePage}
            label="صفحات المزادات"
          />
        )}
      </section>
    </>
  )
}
