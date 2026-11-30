import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../api/queryKeys'
import { useStomp } from './useStomp'

/** Debounced invalidation of the active-auction list for any broadcast event. */
export function useActiveAuctionEvents(): void {
  const queryClient = useQueryClient()
  const { subscribe } = useStomp()
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    const scheduleInvalidation = () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.activePrefix })
      }, 400)
    }

    const unsubscribers = [
      subscribe('/topic/auctions', scheduleInvalidation),
      subscribe('/topic/auctions/status', scheduleInvalidation),
      subscribe('/topic/auctions/settled', scheduleInvalidation),
    ]

    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe())
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [queryClient, subscribe])
}
