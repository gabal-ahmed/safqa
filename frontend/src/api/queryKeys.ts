import type { AuctionStatus } from './types/enums'

export type PageParams = { page: number; size: number }

export const queryKeys = {
  auctions: {
    activePrefix: ['auctions', 'active'] as const,
    active: (params: PageParams, category: string | null = null) =>
      ['auctions', 'active', params, category] as const,
    detail: (id: number) => ['auctions', 'detail', id] as const,
    myPrefix: ['auctions', 'my'] as const,
    my: (params: PageParams) => ['auctions', 'my', params] as const,
    allPrefix: ['auctions', 'all'] as const,
    all: (params: PageParams, status: AuctionStatus | null = null) =>
      ['auctions', 'all', params, status] as const,
  },
  bids: {
    list: (auctionId: number, params?: PageParams) =>
      ['bids', auctionId, params ?? {}] as const,
  },
  wallet: {
    detail: ['wallet'] as const,
    transactionsPrefix: ['wallet', 'transactions'] as const,
    transactions: (params: PageParams) => ['wallet', 'transactions', params] as const,
    depositPrefix: ['wallet', 'deposit'] as const,
    deposit: (auctionId: number) => ['wallet', 'deposit', auctionId] as const,
  },
  admin: {
    prefix: ['admin'] as const,
    dashboard: (days: number) => ['admin', 'dashboard', days] as const,
    users: (params: PageParams, search: string) => ['admin', 'users', params, search] as const,
  },
  products: {
    categories: ['products', 'categories'] as const,
    myPrefix: ['products', 'my'] as const,
    my: (params: PageParams) => ['products', 'my', params] as const,
  },
}
