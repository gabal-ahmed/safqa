import { apiClient } from '../client'
import type { PageParams } from '../queryKeys'
import type { BidResponse } from '../types/auction'
import type { Page } from '../types/common'

type PlaceBidBody = { auctionId: number; amount: number }

export const bidsApi = {
  getByAuction(auctionId: number, params: PageParams): Promise<Page<BidResponse>> {
    return apiClient
      .get<Page<BidResponse>>(`/bids/auction/${auctionId}`, { params })
      .then((response) => response.data)
  },

  place(body: PlaceBidBody): Promise<BidResponse> {
    return apiClient.post<BidResponse>('/bids', body).then((response) => response.data)
  },
}
