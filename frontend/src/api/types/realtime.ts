import type { AuctionStatus } from './enums'

export type AuctionLiveUpdateDto = {
  auctionId: number
  currentPrice: number
  minNextBid: number
  highestBidderId: number | null
  highestBidderName: string | null
  /** LocalDateTime as wall-clock time, e.g. "2026-11-29T14:30:00". */
  endTime: string
  extended: boolean
  timestamp: string
}

export type OutbidNotificationDto = {
  auctionId: number
  auctionTitle: string
  newAmount: number
  newBidderName: string
  outbidAt: string
  message: string
}

export type AuctionSettlementNotificationDto = {
  auctionId: number
  auctionTitle: string
  status: AuctionStatus
  winnerId: number | null
  winnerName: string | null
  finalPrice: number | null
  message: string
  settledAt: string
}
