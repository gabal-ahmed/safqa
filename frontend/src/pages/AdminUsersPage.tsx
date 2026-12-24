import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useDeferredValue, useState } from 'react'
import { getErrorMessage } from '../api/client'
import { adminApi } from '../api/endpoints/admin'
import { queryKeys } from '../api/queryKeys'
import { Pagination } from '../components/Pagination'
import { Badge, Card, EmptyState, ErrorState, Input, Skeleton } from '../components/ui'
import { formatCount, formatMoney } from '../lib/format'
import { roleLabels } from '../lib/roles'

const PAGE_SIZE = 10
const dateFormatter = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium' })
const headings = ['المستخدم', 'الهاتف', 'الدور', 'الرصيد المتاح', 'المحجوز', 'المزادات', 'المزايدات', 'انضم في']

export function AdminUsersPage() {
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const term = useDeferredValue(search.trim())
  const params = { page, size: PAGE_SIZE }

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.admin.users(params, term),
    queryFn: () => adminApi.getUsers(params, term),
    placeholderData: keepPreviousData,
  })

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-h2 font-bold text-text">المستخدمون</h2>
          {data && (
            <p className="text-small text-text-muted" role="status">
              {formatCount(data.totalElements)} مستخدم
            </p>
          )}
        </div>
        <div className="w-full sm:w-80">
          <Input
            type="search"
            label="بحث بالاسم أو البريد أو الهاتف"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(0)
            }}
            data-testid="admin-user-search"
          />
        </div>
      </div>

      {isPending ? (
        <div role="status" aria-label="جارٍ تحميل المستخدمين">
          <Skeleton className="h-96 rounded-card" />
        </div>
      ) : isError ? (
        <ErrorState
          title="تعذر تحميل المستخدمين"
          description={getErrorMessage(error)}
          onRetry={() => void refetch()}
        />
      ) : data.content.length === 0 ? (
        <EmptyState title="لا يوجد مستخدم مطابق" description="جرّب جزءاً أقصر من الاسم أو البريد." />
      ) : (
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-small">
            <thead className="border-b border-border bg-surface-2 text-[13px] text-text-muted">
              <tr>
                {headings.map((heading) => (
                  <th key={heading} scope="col" className="whitespace-nowrap px-4 py-3 text-start font-medium">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.content.map((user) => (
                <tr key={user.id} data-testid="admin-user-row">
                  <th scope="row" className="px-4 py-3 text-start font-normal">
                    <bdi className="block font-bold text-text">{user.fullName}</bdi>
                    <span dir="ltr" className="block text-end text-[13px] text-text-muted">
                      {user.email}
                    </span>
                  </th>
                  <td className="whitespace-nowrap px-4 py-3">
                    <bdi className="tabular">{user.phoneNumber}</bdi>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={user.role === 'ADMIN' ? 'accent' : 'muted'}>{roleLabels[user.role]}</Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-bold tabular">
                    <bdi>{formatMoney(user.availableBalance)}</bdi>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular">
                    <bdi>{formatMoney(user.heldBalance)}</bdi>
                  </td>
                  <td className="px-4 py-3 tabular">{formatCount(user.auctions)}</td>
                  <td className="px-4 py-3 tabular">{formatCount(user.bids)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-text-muted">
                    {dateFormatter.format(new Date(user.createdAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Pagination
        page={page}
        totalPages={data?.totalPages ?? 0}
        onChange={setPage}
        label="صفحات المستخدمين"
      />
    </div>
  )
}
