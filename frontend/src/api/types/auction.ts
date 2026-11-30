import type { AuctionStatus } from './enums'

/** Mirrors AuctionResponse.java. Amounts arrive as JSON numbers with 4 decimal places. */
export type AuctionResponse = {
  id: number
  productId: number
  productTitle: string
  productDescription: string | null
  productCategory: string
  images: string[]
  sellerId: number
  sellerName: string
  startingPrice: number
  currentPrice: number | null
  minBidIncrement: number
  depositAmount: number
  status: AuctionStatus
  startTime: string
  endTime: string
  winnerId: number | null
  winnerName: string | null
  bidCount: number
  minNextBid: number
  createdAt: string
}

export type CreateAuctionRequest = {
  productId: number
  startingPrice: number
  minBidIncrement: number
  /** Null lets the backend apply its configured default percentage. */
  depositAmount: number | null
  startTime: string
  endTime: string
}

export type SettlementResponse = {
  auctionId: number
  status: AuctionStatus
  winnerId?: number | null
  sellerId?: number | null
  finalPrice?: number | null
  depositApplied?: number | null
  remainingPaid?: number | null
  commissionAmount?: number | null
  sellerPayout?: number | null
  refundedParticipantsCount?: number
  settledAt?: string | null
  message?: string | null
}

/** Mirrors BidResponse.java. */
export type BidResponse = {
  id: number
  auctionId: number
  bidderName: string
  amount: number
  createdAt: string
}
