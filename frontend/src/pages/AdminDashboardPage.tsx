import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getErrorMessage } from '../api/client'
import { adminApi } from '../api/endpoints/admin'
import { queryKeys } from '../api/queryKeys'
import { BarList } from '../components/charts/BarList'
import { DailyColumns } from '../components/charts/DailyColumns'
import { AuctionStatusBadge, Card, EmptyState, ErrorState, Skeleton } from '../components/ui'
import { auctionStatusLabels } from '../lib/auction'
import { categoryLabel } from '../lib/categories'
import { formatCount, formatDateTime, formatMoney } from '../lib/format'

const PERIODS = [7, 14, 30]

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0 bg-surface p-5">
      <dt className="text-small text-text-muted">{label}</dt>
      <dd className="mt-1 font-display text-[22px] font-bold leading-snug tabular text-text xl:text-[25px]">
        <bdi>{value}</bdi>
      </dd>
      <dd className="mt-1 text-[13px] text-text-muted">{note}</dd>
    </div>
  )
}

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Card className="min-w-0">
      <h2 className="text-h3 font-bold text-text">{title}</h2>
      {note && <p className="text-small text-text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  )
}

export function AdminDashboardPage() {
  const [days, setDays] = useState(14)
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.admin.dashboard(days),
    queryFn: () => adminApi.getDashboard(days),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  })

  if (isPending) {
    return (
      <div role="status" aria-label="جارٍ تحميل الإحصائيات" className="space-y-5">
        <Skeleton className="h-28 rounded-card" />
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-80 rounded-card" />
          <Skeleton className="h-80 rounded-card" />
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <ErrorState
        title="تعذر تحميل الإحصائيات"
        description={getErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    )
  }

  const { totals, daily } = data
  // Totals inside the selected period come from the same points the charts draw.
  const periodCommission = daily.reduce((sum, point) => sum + point.commission, 0)
  const periodBids = daily.reduce((sum, point) => sum + point.bids, 0)

  return (
    <div className="space-y-5" data-testid="admin-dashboard">
      <dl className="grid gap-px overflow-hidden rounded-card border border-border bg-border shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="إجمالي المبيعات"
          value={formatMoney(totals.salesVolume)}
          note={`عمولة المنصة ${formatMoney(totals.commission)}`}
        />
        <Stat
          label="مزادات نشطة"
          value={formatCount(totals.activeAuctions)}
          note={`${formatCount(totals.endingWithin24Hours)} تنتهي خلال ٢٤ ساعة`}
        />
        <Stat
          label="المستخدمون"
          value={formatCount(totals.users)}
          note={`${formatCount(totals.newUsersInPeriod)} انضموا في آخر ${formatCount(days)} يوماً`}
        />
        <Stat
          label="تأمينات محجوزة"
          value={formatMoney(totals.heldDeposits)}
          note={`من ${formatCount(totals.bids)} مزايدة على ${formatCount(totals.auctions)} مزاداً`}
        />
      </dl>

      <div className="flex flex-wrap items-center gap-2 pt-2" role="group" aria-label="الفترة الزمنية للرسوم">
        <span className="me-1 text-small text-text-muted">الفترة:</span>
        {PERIODS.map((period) => (
          <button
            key={period}
            type="button"
            aria-pressed={days === period}
            onClick={() => setDays(period)}
            className={`h-10 rounded-chip border px-4 text-small font-medium transition-colors duration-150 ${
              days === period
                ? 'border-navy bg-navy text-white'
                : 'border-border-strong bg-surface text-text hover:border-accent-hover'
            }`}
          >
            آخر {formatCount(period)} {period <= 10 ? 'أيام' : 'يوماً'}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="المزايدات اليومية" note={`${formatCount(periodBids)} مزايدة في الفترة`}>
          <DailyColumns
            title="المزايدات اليومية"
            points={daily.map((point) => ({ date: point.date, value: point.bids }))}
            format={(value) => `${formatCount(value)} مزايدة`}
          />
        </Panel>
        <Panel title="عمولة المنصة اليومية (ج.م)" note={`${formatMoney(periodCommission)} في الفترة`}>
          <DailyColumns
            title="عمولة المنصة اليومية"
            points={daily.map((point) => ({ date: point.date, value: point.commission }))}
            format={formatMoney}
          />
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="المزايدات حسب الفئة">
          <BarList
            unit="مزايدة"
            rows={data.categories.map((item) => ({
              key: item.category,
              label: categoryLabel(item.category),
              value: item.bids,
              detail: `${formatCount(item.auctions)} مزاد`,
            }))}
          />
        </Panel>
        <Panel title="المزادات حسب الحالة">
          <BarList
            unit="مزاد"
            rows={data.auctionsByStatus.map((item) => ({
              key: item.status,
              label: auctionStatusLabels[item.status],
              value: item.count,
            }))}
          />
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="الأكثر تنافساً">
          {data.topAuctions.length === 0 ? (
            <EmptyState title="لا توجد مزايدات بعد." />
          ) : (
            <ol className="-my-3 divide-y divide-border">
              {data.topAuctions.map((auction) => (
                <li key={auction.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <Link
                      to={`/auctions/${auction.id}`}
                      className="block truncate text-small font-bold text-text hover:underline"
                    >
                      <bdi dir="rtl">{auction.title}</bdi>
                    </Link>
                    <p className="text-[13px] text-text-muted">
                      {formatCount(auction.bids)} مزايدة · <bdi>{formatMoney(auction.currentPrice)}</bdi>
                    </p>
                  </div>
                  <AuctionStatusBadge status={auction.status} />
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="آخر المزايدات">
          {data.recentBids.length === 0 ? (
            <EmptyState title="لا توجد مزايدات بعد." />
          ) : (
            <ul className="-my-3 divide-y divide-border">
              {data.recentBids.slice(0, 5).map((bid) => (
                <li key={bid.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-small text-text">
                      <bdi className="font-bold">{bid.bidderName}</bdi> على{' '}
                      <Link to={`/auctions/${bid.auctionId}`} className="hover:underline">
                        <bdi dir="rtl">{bid.auctionTitle}</bdi>
                      </Link>
                    </p>
                    <p className="text-[13px] text-text-muted">{formatDateTime(bid.createdAt)}</p>
                  </div>
                  <bdi className="shrink-0 text-small font-bold tabular text-text">
                    {formatMoney(bid.amount)}
                  </bdi>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
