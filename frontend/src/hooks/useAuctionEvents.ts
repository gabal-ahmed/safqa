import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { AuctionResponse } from '../api/types/auction'
import { queryKeys } from '../api/queryKeys'
import { isLiveUpdateEvent, isSettlementEvent, isStatusPing } from '../lib/realtime'
import type { AuctionSocketPayload } from '../lib/realtime'
import { useStomp } from './useStomp'

/**
 * The auction topic carries live price updates, settlement notices and bare status pings.
 * Live updates are applied to the cache immediately; anything status-like is refetched
 * from REST, which remains the source of truth.
 */
export function useAuctionEvents(auctionId: number | null, onExtended?: () => void): void {
  const queryClient = useQueryClient()
  const { subscribe } = useStomp()
  const onExtendedRef = useRef(onExtended)

  useEffect(() => {
    onExtendedRef.current = onExtended
  }, [onExtended])

  useEffect(() => {
    if (auctionId == null) return

    const refetch = () => {
      // REST stays authoritative: settlement/status frames force fresh GETs.
      void queryClient.refetchQueries({ queryKey: queryKeys.auctions.detail(auctionId), type: 'active' })
      void queryClient.invalidateQueries({ queryKey: queryKeys.bids.list(auctionId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.activePrefix })
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.detail })
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.transactionsPrefix })
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.depositPrefix })
    }

    const unsubscribe = subscribe<AuctionSocketPayload>(`/topic/auctions/${auctionId}`, (payload) => {
      if (payload.auctionId != null && payload.auctionId !== auctionId) return

      if (isSettlementEvent(payload) || isStatusPing(payload) || !isLiveUpdateEvent(payload)) {
        refetch()
        return
      }

      queryClient.setQueryData<AuctionResponse>(queryKeys.auctions.detail(auctionId), (current) => {
        if (!current) return current
        return {
          ...current,
          currentPrice: payload.currentPrice ?? current.currentPrice,
          minNextBid: payload.minNextBid ?? current.minNextBid,
          endTime: payload.endTime ?? current.endTime,
          winnerId: payload.highestBidderId ?? current.winnerId,
          winnerName: payload.highestBidderName ?? current.winnerName,
        }
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.bids.list(auctionId) })

      if (payload.extended) onExtendedRef.current?.()
    })

    return unsubscribe
  }, [auctionId, queryClient, subscribe])
}
