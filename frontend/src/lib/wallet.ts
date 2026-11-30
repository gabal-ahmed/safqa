import type { HoldStatus, TransactionType } from '../api/types/enums'

export const transactionTypeLabels: Record<TransactionType, string> = {
  TOPUP: 'شحن رصيد',
  HOLD: 'حجز تأمين',
  UNHOLD: 'استرداد تأمين',
  SETTLEMENT: 'تسوية مزاد',
  COMMISSION: 'عمولة المنصة',
  PAYOUT: 'تحويل مستحقات',
}

export const holdStatusLabels: Record<HoldStatus, string> = {
  HELD: 'محجوز',
  RELEASED: 'مُفرج عنه',
  APPLIED: 'مُحتسب',
  FORFEITED: 'مصادَر',
}

/** COMMISSION is informational in the backend: it does not change the wallet balance. */
export function transactionDirection(
  type: TransactionType,
): 'in' | 'out' | 'neutral' {
  if (type === 'TOPUP' || type === 'UNHOLD' || type === 'PAYOUT') return 'in'
  if (type === 'HOLD' || type === 'SETTLEMENT') return 'out'
  return 'neutral'
}

export function transactionAmountClasses(type: TransactionType): string {
  const direction = transactionDirection(type)
  if (direction === 'in') return 'font-bold tabular text-success'
  if (direction === 'out') return 'font-bold tabular text-danger'
  return 'font-bold tabular text-text-muted'
}
