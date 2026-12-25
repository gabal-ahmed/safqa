import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../api/queryKeys'
import type { AuctionResponse } from '../api/types/auction'

/** setTimeout fires at once above 2^31 ms, so far-away auctions are not timed. */
const MAX_DELAY = 24 * 60 * 60 * 1000

/** Reloads the active lists when the next listed auction ends; the API then drops it. */
export function useRefetchWhenEnded(auctions: AuctionResponse[] | undefined): void {
  const queryClient = useQueryClient()

  useEffect(() => {
    const now = Date.now()
    const upcoming = (auctions ?? [])
      .map((auction) => Date.parse(auction.endTime) - now)
      .filter((delay) => delay > 0)
    const delay = Math.min(...upcoming) + 1_000
    if (delay > MAX_DELAY) return

    const timer = window.setTimeout(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.activePrefix })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [auctions, queryClient])
}
