import type { AuctionStatus } from '../api/types/enums'

export const auctionStatusLabels: Record<AuctionStatus, string> = {
  ACTIVE: 'نشط',
  SCHEDULED: 'مجدول',
  ENDED: 'منتهي',
  PENDING_PAYMENT: 'بانتظار الدفع',
  COMPLETED: 'مكتمل',
  CANCELLED: 'ملغي',
}

export type AuctionResultStatus = Extract<
  AuctionStatus,
  'ENDED' | 'PENDING_PAYMENT' | 'COMPLETED' | 'CANCELLED'
>

const auctionResultStatuses: AuctionResultStatus[] = [
  'ENDED',
  'PENDING_PAYMENT',
  'COMPLETED',
  'CANCELLED',
]

export function isAuctionResult(status: AuctionStatus): status is AuctionResultStatus {
  return auctionResultStatuses.includes(status as AuctionResultStatus)
}

