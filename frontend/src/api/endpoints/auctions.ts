import { apiClient } from '../client'
import type { PageParams } from '../queryKeys'
import type {
  AuctionResponse,
  CreateAuctionRequest,
  SettlementResponse,
} from '../types/auction'
import type { AuctionStatus } from '../types/enums'
import type { Page } from '../types/common'

export const auctionsApi = {
  getActive(
    { page, size }: PageParams,
    category: string | null = null,
  ): Promise<Page<AuctionResponse>> {
    return apiClient
      .get<Page<AuctionResponse>>('/auctions/active', {
        params: { page, size, ...(category ? { category } : {}) },
      })
      .then((response) => response.data)
  },

  getById(id: number): Promise<AuctionResponse> {
    return apiClient
      .get<AuctionResponse>(`/auctions/${id}`)
      .then((response) => response.data)
  },

  getMy({ page, size }: PageParams): Promise<Page<AuctionResponse>> {
    return apiClient
      .get<Page<AuctionResponse>>('/auctions/my', { params: { page, size } })
      .then((response) => response.data)
  },

  getAll(
    { page, size }: PageParams,
    status: AuctionStatus | null = null,
  ): Promise<Page<AuctionResponse>> {
    return apiClient
      .get<Page<AuctionResponse>>('/auctions/all', {
        params: { page, size, ...(status ? { status } : {}) },
      })
      .then((response) => response.data)
  },

  create(body: CreateAuctionRequest): Promise<AuctionResponse> {
    return apiClient
      .post<AuctionResponse>('/auctions', body)
      .then((response) => response.data)
  },

  cancel(id: number): Promise<AuctionResponse> {
    return apiClient
      .post<AuctionResponse>(`/auctions/${id}/cancel`)
      .then((response) => response.data)
  },
}

export const settlementApi = {
  settle(id: number): Promise<SettlementResponse> {
    return apiClient
      .post<SettlementResponse>(`/wallet/auctions/${id}/settle`)
      .then((response) => response.data)
  },
}
