import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { getErrorMessage } from '../api/client'
import { walletApi } from '../api/endpoints/wallet'
import { queryKeys } from '../api/queryKeys'
import type { WalletTransactionResponse } from '../api/types/wallet'
import { Button, Card, EmptyState, ErrorState, Input, Price, Skeleton } from '../components/ui'
import { formatCount, formatDateTime, formatMoney } from '../lib/format'
import {
  transactionAmountClasses,
  transactionDirection,
  transactionTypeLabels,
} from '../lib/wallet'

const PAGE_SIZE = 10
const QUICK_AMOUNTS = [500, 1000, 5000]
const transactionColumns =
  'md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]'

function TransactionRow({ transaction }: { transaction: WalletTransactionResponse }) {
  const direction = transactionDirection(transaction.type)
  const sign = direction === 'in' ? '+' : direction === 'out' ? '−' : ''

  return (
    <li
      role="row"
      data-testid="wallet-transaction-row"
      className={`rounded-card border border-border bg-surface p-3.5 transition-colors duration-150 hover:bg-surface-2 md:grid md:items-center md:gap-3 md:rounded-none md:border-x-0 md:border-t-0 md:border-b md:bg-transparent md:px-4 md:py-3 ${transactionColumns}`}
    >
      <div className="flex items-start justify-between gap-3 md:contents">
        <div role="cell" className="min-w-0 text-small font-medium text-text">
          <p>
            {transactionTypeLabels[transaction.type]}
            {direction === 'neutral' && (
              <span className="ms-2 text-caption font-normal text-text-muted">لا تغيّر الرصيد</span>
            )}
          </p>
          {transaction.description && (
            <p className="mt-0.5 truncate text-caption text-text-muted">
              <bdi>{transaction.description}</bdi>
            </p>
          )}
        </div>
        <div role="cell" className="shrink-0 text-small md:shrink">
          <bdi className={transactionAmountClasses(transaction.type)}>
            {sign}
            {formatMoney(transaction.amount)}
          </bdi>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 md:contents">
        <div role="cell" className="min-w-0 text-caption text-text-muted">
          <bdi>#{formatCount(transaction.referenceId)}</bdi>
        </div>
        <div role="cell" className="text-caption text-text-muted tabular">
          <bdi>{formatDateTime(transaction.createdAt)}</bdi>
        </div>
      </div>
    </li>
  )
}

export function WalletPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(0)
  const [topupAmount, setTopupAmount] = useState('100')
  const [topupMessage, setTopupMessage] = useState<string | null>(null)

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.detail,
    queryFn: walletApi.get,
  })
  const params = { page, size: PAGE_SIZE }
  const transactionsQuery = useQuery({
    queryKey: queryKeys.wallet.transactions(params),
    queryFn: () => walletApi.getTransactions(params),
  })

  const topupMutation = useMutation({
    mutationFn: (amount: number) => walletApi.topUp(amount),
    onSuccess: (wallet) => {
      setTopupMessage(`تم شحن الرصيد، الرصيد المتاح الآن ${formatMoney(wallet.availableBalance)}`)
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.detail })
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.transactionsPrefix })
    },
    onError: (error) => setTopupMessage(getErrorMessage(error)),
  })

  const handleTopup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTopupMessage(null)
    const amount = Number(topupAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setTopupMessage('أدخل مبلغاً صحيحاً أكبر من صفر.')
      return
    }
    topupMutation.mutate(amount)
  }

  const transactions = transactionsQuery.data
  const totalPages = transactions?.totalPages ?? 0

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-h1 font-bold text-text">المحفظة</h1>
        <p className="mt-1 text-small text-text-muted">
          الرصيد المتاح والمحجوز وسجل العمليات المالية.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <p className="text-caption text-text-muted">الرصيد المتاح</p>
          {walletQuery.isPending ? (
            <Skeleton className="mt-3 h-9 w-2/3" />
          ) : walletQuery.isError || !walletQuery.data ? (
            <p className="mt-3 text-h2 text-text-muted">—</p>
          ) : (
            <p className="mt-1 text-[26px] leading-none sm:text-[36px]" data-testid="wallet-available">
              <Price>{formatMoney(walletQuery.data.availableBalance)}</Price>
            </p>
          )}
        </Card>

        <Card>
          <p className="text-caption text-text-muted">رصيد محجوز (تأمين)</p>
          {walletQuery.isPending ? (
            <Skeleton className="mt-3 h-9 w-2/3" />
          ) : walletQuery.isError || !walletQuery.data ? (
            <p className="mt-3 text-h2 text-text-muted">—</p>
          ) : (
            <p className="mt-1 text-[26px] leading-none sm:text-[36px]" data-testid="wallet-held">
              <Price tone="text">{formatMoney(walletQuery.data.heldBalance)}</Price>
            </p>
          )}
        </Card>

        <Card>
          <h2 className="text-h3 font-bold text-text">شحن الرصيد</h2>
          <form onSubmit={handleTopup} noValidate className="mt-3">
            <Input
              type="number"
              step="0.01"
              min="0.01"
              dir="ltr"
              aria-label="مبلغ الشحن"
              value={topupAmount}
              onChange={(event) => setTopupAmount(event.target.value)}
              data-testid="wallet-topup-amount"
            />
            <div className="mt-3 flex flex-wrap gap-2" aria-label="مبالغ شحن سريعة">
              {QUICK_AMOUNTS.map((amount) => (
                <Button
                  key={amount}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setTopupAmount(String(amount))}
                >
                  <bdi>{formatCount(amount)}</bdi>
                </Button>
              ))}
            </div>
            <Button
              type="submit"
              size="lg"
              loading={topupMutation.isPending}
              disabled={!Number.isFinite(Number(topupAmount)) || Number(topupAmount) <= 0}
              className="mt-4 w-full"
              data-testid="wallet-topup-submit"
            >
              اشحن
            </Button>
          </form>
          {topupMessage && (
            <p className="mt-2 text-small text-text" data-testid="wallet-topup-message">
              <bdi>{topupMessage}</bdi>
            </p>
          )}
        </Card>

        {walletQuery.isError && (
          <div className="md:col-span-3">
            <ErrorState
              title="تعذر تحميل المحفظة"
              description={getErrorMessage(walletQuery.error) || 'تعذر تحميل المحفظة.'}
              onRetry={() => void walletQuery.refetch()}
            />
          </div>
        )}
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-h2 font-bold text-text">سجل العمليات</h2>
          {transactions && (
            <span className="text-caption text-text-muted">
              <bdi className="tabular">{formatCount(transactions.totalElements)}</bdi> عملية
            </span>
          )}
        </div>

        {transactionsQuery.isPending ? (
          <div role="status" className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        ) : transactionsQuery.isError || !transactions ? (
          <ErrorState
            title="تعذر تحميل سجل العمليات"
            description={getErrorMessage(transactionsQuery.error) || 'تعذر تحميل سجل العمليات.'}
            onRetry={() => void transactionsQuery.refetch()}
          />
        ) : transactions.content.length === 0 ? (
          <div data-testid="wallet-transactions-empty">
            <EmptyState title="لا توجد عمليات مالية بعد." />
          </div>
        ) : (
          <>
            <div role="table" aria-label="سجل العمليات" className="w-full">
              <div
                role="row"
                className={`hidden rounded-control bg-surface-2 px-4 py-2 text-[13px] text-text-muted md:grid md:gap-3 ${transactionColumns}`}
              >
                <span role="columnheader">النوع</span>
                <span role="columnheader">المبلغ</span>
                <span role="columnheader">المرجع</span>
                <span role="columnheader">التاريخ</span>
              </div>
              <ul role="rowgroup" className="mt-2 space-y-3 md:mt-0 md:space-y-0">
                {transactions.content.map((transaction) => (
                  <TransactionRow key={transaction.id} transaction={transaction} />
                ))}
              </ul>
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 border-t border-border pt-4 text-small">
                <Button
                  variant="secondary"
                  disabled={page === 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  data-testid="wallet-page-prev"
                >
                  السابق
                </Button>
                <span className="whitespace-nowrap text-text-muted">
                  صفحة <bdi className="tabular text-text">{formatCount(page + 1)}</bdi> من{' '}
                  <bdi className="tabular text-text">{formatCount(totalPages)}</bdi>
                </span>
                <Button
                  variant="secondary"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
                  data-testid="wallet-page-next"
                >
                  التالي
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  )
}
