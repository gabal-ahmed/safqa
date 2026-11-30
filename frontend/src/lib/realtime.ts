import type {
  AuctionLiveUpdateDto,
  AuctionSettlementNotificationDto,
} from '../api/types/realtime'

export type AuctionSocketPayload = Partial<AuctionLiveUpdateDto & AuctionSettlementNotificationDto>

/** Settlement DTOs carry status/finalPrice/winnerId; live updates never do. */
export function isSettlementEvent(payload: AuctionSocketPayload): payload is AuctionSettlementNotificationDto {
  return (
    'status' in payload ||
    'finalPrice' in payload ||
    'winnerId' in payload ||
    'settledAt' in payload ||
    ('winnerName' in payload && !('highestBidderName' in payload))
  )
}

/** Live DTOs carry price/time/highest bidder; bare status pings carry only auctionId+timestamp. */
export function isLiveUpdateEvent(payload: AuctionSocketPayload): payload is AuctionLiveUpdateDto {
  return 'currentPrice' in payload || 'endTime' in payload || 'highestBidderName' in payload
}

export function isStatusPing(payload: AuctionSocketPayload): boolean {
  return !isSettlementEvent(payload) && !isLiveUpdateEvent(payload)
}
