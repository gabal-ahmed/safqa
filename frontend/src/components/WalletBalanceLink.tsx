import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Wallet } from 'lucide-react'
import { walletApi } from '../api/endpoints/wallet'
import { queryKeys } from '../api/queryKeys'
import { useAuth } from '../auth/useAuth'
import { formatMoney } from '../lib/format'

export function WalletBalanceLink({ active = false }: { active?: boolean }) {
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

  return (
    <Link
      to="/wallet"
      aria-current={active ? 'page' : undefined}
      aria-label={`المحفظة، الرصيد المتاح ${balance}`}
      className="inline-flex h-10 items-center gap-2 rounded-control border border-navy-3 bg-navy-2 px-3 text-[13px] font-medium text-white transition-colors duration-150 hover:border-gold"
      data-testid="header-wallet-link"
      title="عرض المحفظة"
    >
      <Wallet aria-hidden="true" size={17} strokeWidth={1.75} className="text-gold" />
      <bdi className="tabular" data-testid="header-wallet-balance">
        {balance}
      </bdi>
    </Link>
  )
}
