import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Wallet } from 'lucide-react'
import { walletApi } from '../api/endpoints/wallet'
import { queryKeys } from '../api/queryKeys'
import { useAuth } from '../auth/useAuth'
import { formatMoney } from '../lib/format'

export function WalletBalanceLink({
  active = false,
  compact = false,
  className = '',
}: {
  active?: boolean
  compact?: boolean
  className?: string
}) {
  const { isAuthenticated } = useAuth()
  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.detail,
    queryFn: walletApi.get,
    enabled: isAuthenticated,
  })

  if (!isAuthenticated) return null

  const balance = walletQuery.isPending
    ? '...'
    : walletQuery.isError || !walletQuery.data
      ? '—'
      : formatMoney(walletQuery.data.availableBalance)

  // AppLayout shrinks navbar gaps below lg; keep the balance pill visible at every breakpoint.
  return (
    <Link
      to="/wallet"
      aria-current={active ? 'page' : undefined}
      className={`inline-flex items-center gap-1.5 border-b-2 py-1 text-small font-medium transition-colors duration-150 ${active ? 'border-accent text-accent' : 'border-transparent text-accent hover:text-accent-hover'} ${className}`}
      data-testid={compact ? 'mobile-header-wallet-link' : 'header-wallet-link'}
      title="عرض المحفظة"
    >
      <Wallet aria-hidden="true" size={18} strokeWidth={1.75} />
      {!compact && 'المحفظة'}
      <span
        className="inline-flex items-center rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-caption font-medium tabular text-text-muted"
        data-testid={compact ? 'mobile-header-wallet-balance' : 'header-wallet-balance'}
      >
        <bdi>{balance}</bdi>
      </span>
    </Link>
  )
}
