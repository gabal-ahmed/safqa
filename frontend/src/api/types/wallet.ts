import type { HoldStatus, TransactionType } from './enums'

export type WalletResponse = {
  id: number
  userId: number
  ownerName: string
  availableBalance: number
  heldBalance: number
}

export type DepositHoldResponse = {
  id: number
  userId: number
  auctionId: number
  amount: number
  status: HoldStatus
  createdAt: string
}

/** Mirrors WalletTransactionResponse.java. Never sum these amounts: COMMISSION is informational. */
export type WalletTransactionResponse = {
  id: number
  type: TransactionType
  amount: number
  referenceId: number
  description: string
  createdAt: string
}
