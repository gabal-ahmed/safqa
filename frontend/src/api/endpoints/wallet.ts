import axios from 'axios'
import { apiClient } from '../client'
import type { PageParams } from '../queryKeys'
import type { Page } from '../types/common'
import type {
  DepositHoldResponse,
  WalletResponse,
  WalletTransactionResponse,
} from '../types/wallet'

export const walletApi = {
  get(): Promise<WalletResponse> {
    return apiClient.get<WalletResponse>('/wallet').then((response) => response.data)
  },

  topUp(amount: number): Promise<WalletResponse> {
    return apiClient.post<WalletResponse>('/wallet/topup', { amount }).then((response) => response.data)
  },

  getTransactions(params: PageParams): Promise<Page<WalletTransactionResponse>> {
    return apiClient
      .get<Page<WalletTransactionResponse>>('/wallet/transactions', { params })
      .then((response) => response.data)
  },

  /** Returns null when the user has no deposit record for this auction (backend 404). */
  async getDepositHold(auctionId: number): Promise<DepositHoldResponse | null> {
    try {
      const response = await apiClient.get<DepositHoldResponse>(`/wallet/auctions/${auctionId}/deposit`)
      return response.data
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) return null
      throw error
    }
  },

  holdDeposit(auctionId: number): Promise<DepositHoldResponse> {
    return apiClient
      .post<DepositHoldResponse>(`/wallet/auctions/${auctionId}/deposit`)
      .then((response) => response.data)
  },
}
