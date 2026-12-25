import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getErrorMessage } from '../api/client'
import { bidsApi } from '../api/endpoints/bids'
import { walletApi } from '../api/endpoints/wallet'
import { queryKeys } from '../api/queryKeys'
import type { AuctionResponse } from '../api/types/auction'
import { useAuth } from '../auth/useAuth'
import { formatMoney } from '../lib/format'
import { holdStatusLabels } from '../lib/wallet'
import { Alert } from './Alert'
import { Badge, Button, Input, Price } from './ui'

const bidAmount = (value: number) => value.toFixed(2)
const highestBidderMessage = 'أنت صاحب أعلى مزايدة حالية بالفعل'

type BidMessage = { text: string; tone: 'success' | 'info' | 'error' }

const messageStyles: Record<BidMessage['tone'], string> = {
  success: 'border-success-line bg-success-soft text-success',
  info: 'border-accent-line bg-accent-soft text-accent',
  error: 'border-danger-line bg-danger-soft text-danger',
}

function bidError(error: unknown): BidMessage {
  const text = getErrorMessage(error)
  return { text, tone: text.includes(highestBidderMessage) ? 'info' : 'error' }
}

export function BidForm({
  auction,
  hasBids,
  expired,
}: {
  auction: AuctionResponse
  hasBids: boolean
  /** The end time has passed, even if the server has not settled the auction yet. */
  expired: boolean
}) {
  const { isAuthenticated, user } = useAuth()
  const queryClient = useQueryClient()

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.detail,
    queryFn: walletApi.get,
    enabled: isAuthenticated,
  })
  const depositQuery = useQuery({
    queryKey: queryKeys.wallet.deposit(auction.id),
    queryFn: () => walletApi.getDepositHold(auction.id),
    enabled: isAuthenticated,
    retry: false,
  })

  const minimum =
    auction.minNextBid ??
    (hasBids && auction.currentPrice != null
      ? auction.currentPrice + auction.minBidIncrement
      : auction.startingPrice)

  const [amount, setAmount] = useState(() => bidAmount(minimum))
  const [amountBase, setAmountBase] = useState(minimum)
  const [topupAmount, setTopupAmount] = useState(() => bidAmount(Math.max(1, auction.depositAmount)))
  const [topupBase, setTopupBase] = useState(Math.max(1, auction.depositAmount))
  const [bidMessage, setBidMessage] = useState<BidMessage | null>(null)
  const [topupMessage, setTopupMessage] = useState<string | null>(null)

  const available = walletQuery.data ? Number(walletQuery.data.availableBalance) : null
  const deposit = depositQuery.data
  const hasHeldDeposit = deposit?.status === 'HELD'
  const needsTopUp = available != null && available < auction.depositAmount && !hasHeldDeposit
  const suggestedTopUp = Math.max(1, auction.depositAmount - (available ?? 0))

  // Keep the prefilled values in sync with live REST/WebSocket price changes.
  if (minimum !== amountBase) {
    setAmountBase(minimum)
    setAmount(bidAmount(minimum))
  }
  if (suggestedTopUp !== topupBase) {
    setTopupBase(suggestedTopUp)
    setTopupAmount(bidAmount(suggestedTopUp))
  }

  const isSeller = user?.userId === auction.sellerId
  const isClosed = expired || auction.status !== 'ACTIVE'
  const busy = walletQuery.isPending || depositQuery.isPending

  const refreshAfterMutation = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.detail(auction.id) })
    void queryClient.invalidateQueries({ queryKey: ['bids', auction.id] })
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.activePrefix })
    void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.detail })
    void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.transactionsPrefix })
    void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.depositPrefix })
  }

  const bidMutation = useMutation({
    mutationFn: () => bidsApi.place({ auctionId: auction.id, amount: Number(amount) }),
    onSuccess: (bid) => {
      setBidMessage({ text: `تم تسجيل مزايدتك بقيمة ${formatMoney(bid.amount)}`, tone: 'success' })
      refreshAfterMutation()
    },
    onError: (error) => setBidMessage(bidError(error)),
  })

  const topupMutation = useMutation({
    mutationFn: (value: number) => walletApi.topUp(value),
    onSuccess: (wallet) => {
      setTopupMessage(`تم شحن الرصيد، الرصيد المتاح ${formatMoney(wallet.availableBalance)}`)
      refreshAfterMutation()
    },
    onError: (error) => setTopupMessage(getErrorMessage(error)),
  })

  const holdDepositMutation = useMutation({
    mutationFn: () => walletApi.holdDeposit(auction.id),
    onSuccess: (hold) => {
      setBidMessage({
        text: `تم حجز مبلغ التأمين (${formatMoney(hold.amount)}) بنجاح، يمكنك المزايدة الآن.`,
        tone: 'success',
      })
      refreshAfterMutation()
    },
    onError: (error) => setBidMessage(bidError(error)),
  })

  if (!isAuthenticated) {
    return (
      <Alert tone="info">
        <p>سجّل الدخول للمزايدة</p>
        <Link
          to="/login"
          state={{ from: `/auctions/${auction.id}` }}
          className="mt-2 inline-flex items-center gap-1 font-medium text-accent hover:text-accent-hover"
        >
          تسجيل الدخول
          <ArrowLeft aria-hidden="true" size={18} strokeWidth={1.75} />
        </Link>
      </Alert>
    )
  }

  if (walletQuery.isError) {
    return (
      <Alert>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{getErrorMessage(walletQuery.error)}</span>
          <Button size="sm" variant="secondary" onClick={() => void walletQuery.refetch()}>
            إعادة المحاولة
          </Button>
        </div>
      </Alert>
    )
  }

  const disabledReason = expired
    ? 'انتهى وقت المزاد، ولا يمكن المزايدة أو حجز التأمين.'
    : isClosed
      ? 'المزاد ليس نشطاً للمزايدة حالياً.'
      : isSeller
        ? 'لا يمكنك المزايدة على مزادك الخاص.'
        : needsTopUp
          ? 'اشحن رصيدك أولاً'
          : null

  const submitDisabled =
    bidMutation.isPending ||
    busy ||
    isClosed ||
    isSeller ||
    needsTopUp ||
    depositQuery.isError ||
    amount.trim() === '' ||
    Number.isNaN(Number(amount))

  const quickBids = [1, 2, 5].map((steps) => ({
    label: `+ ${formatMoney(auction.minBidIncrement * steps)}`,
    value: minimum + auction.minBidIncrement * steps,
  }))

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBidMessage(null)
    bidMutation.mutate()
  }

  const handleTopUp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTopupMessage(null)
    topupMutation.mutate(Number(topupAmount))
  }

  return (
    <div className="space-y-4">
      <p className="text-caption text-text-muted" data-testid="highest-bidder">
        أعلى مزايد: {auction.winnerName ?? 'لا يوجد بعد'}
      </p>

      {depositQuery.isError && (
        <Alert>تعذر التحقق من حالة التأمين، يرجى المحاولة مرة أخرى لاحقاً.</Alert>
      )}

      {busy && (
        <p role="status" className="text-small text-text-muted">
          جارٍ تحميل بيانات المحفظة...
        </p>
      )}

      {needsTopUp && !expired && (
        <div className="rounded-card border border-danger-line bg-danger-soft p-3" data-testid="topup-required">
          <p className="text-small font-semibold text-danger">اشحن رصيدك أولاً</p>
          <form onSubmit={handleTopUp} noValidate className="mt-2 flex flex-wrap gap-2">
            <Input
              type="number"
              step="any"
              dir="ltr"
              aria-label="مبلغ الشحن"
              value={topupAmount}
              onChange={(event) => setTopupAmount(event.target.value)}
              data-testid="topup-amount"
              className="min-w-32 flex-1"
            />
            <Button
              type="submit"
              loading={topupMutation.isPending}
              disabled={Number(topupAmount) <= 0}
              className="shrink-0"
            >
              اشحن الآن
            </Button>
          </form>
          {topupMessage && (
            <p className="mt-2 text-caption text-danger">
              <bdi>{topupMessage}</bdi>
            </p>
          )}
        </div>
      )}

      {disabledReason && <Alert tone="info">{disabledReason}</Alert>}

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="مبلغ المزايدة"
          hint={
            <>
              الحد الأدنى: <Price>{formatMoney(minimum)}</Price>
            </>
          }
          type="number"
          step="any"
          dir="ltr"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={submitDisabled}
          aria-label="مبلغ المزايدة"
          data-testid="bid-amount"
        />

        <div className="mt-3 grid grid-cols-3 gap-2" aria-label="زيادات سريعة">
          {quickBids.map((option) => (
            <Button
              key={option.label}
              type="button"
              size="sm"
              variant="secondary"
              disabled={submitDisabled}
              onClick={() => setAmount(bidAmount(option.value))}
              className="w-full !px-1 tabular"
            >
              <bdi>{option.label}</bdi>
            </Button>
          ))}
        </div>

        <Button
          type="submit"
          size="lg"
          variant="gold"
          loading={bidMutation.isPending}
          disabled={submitDisabled}
          className="mt-4 w-full"
          data-testid="bid-submit"
        >
          زايد الآن
        </Button>

        {bidMessage && (
          <div
            role="alert"
            className={`mt-3 rounded-card border p-3 text-small ${messageStyles[bidMessage.tone]}`}
            data-testid="bid-message"
          >
            <bdi>{bidMessage.text}</bdi>
          </div>
        )}
      </form>

      {!isClosed && !isSeller && !needsTopUp && !hasHeldDeposit && !busy && !depositQuery.isError && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={holdDepositMutation.isPending}
          onClick={() => {
            setBidMessage(null)
            holdDepositMutation.mutate()
          }}
          className="w-full"
          data-testid="hold-deposit-button"
        >
          حجز التأمين مسبقاً ({formatMoney(auction.depositAmount)})
        </Button>
      )}

      <dl className="space-y-0">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-small"
          data-testid="required-deposit"
        >
          <dt className="text-text-muted">مبلغ التأمين</dt>
          <dd className="flex flex-wrap items-center justify-end gap-2" data-testid="deposit-state">
            {deposit ? (
              <>
                <Badge tone={hasHeldDeposit ? 'accent' : 'muted'}>
                  {holdStatusLabels[deposit.status]}
                </Badge>
                <bdi
                  className={`font-bold tabular ${hasHeldDeposit ? 'text-text' : 'text-text-muted'}`}
                  data-testid={hasHeldDeposit ? 'held-deposit' : undefined}
                >
                  {formatMoney(deposit.amount)}
                </bdi>
              </>
            ) : (
              <bdi className="font-bold tabular text-text">{formatMoney(auction.depositAmount)}</bdi>
            )}
          </dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-small">
          <dt className="text-text-muted">رصيدك المتاح</dt>
          <dd data-testid="available-balance">
            <bdi className="font-bold tabular text-text">{formatMoney(available)}</bdi>
          </dd>
        </div>
      </dl>
    </div>
  )
}
