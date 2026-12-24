import type { AuctionStatus, Role } from './enums'

/** Mirrors AdminDashboardResponse.java. */
export type AdminDashboard = {
  totals: {
    users: number
    newUsersInPeriod: number
    auctions: number
    activeAuctions: number
    endingWithin24Hours: number
    bids: number
    salesVolume: number
    commission: number
    heldDeposits: number
  }
  daily: DailyPoint[]
  auctionsByStatus: { status: AuctionStatus; count: number }[]
  categories: { category: string; auctions: number; bids: number }[]
  topAuctions: {
    id: number
    title: string
    status: AuctionStatus
    currentPrice: number | null
    bids: number
  }[]
  recentBids: {
    id: number
    auctionId: number
    auctionTitle: string
    bidderName: string
    amount: number
    createdAt: string
  }[]
}

export type DailyPoint = { date: string; bids: number; commission: number }

/** Mirrors AdminUserResponse.java. */
export type AdminUser = {
  id: number
  fullName: string
  email: string
  phoneNumber: string
  role: Role
  createdAt: string
  availableBalance: number
  heldBalance: number
  auctions: number
  bids: number
}
