const moneyFormatter = new Intl.NumberFormat('ar-EG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const integerFormatter = new Intl.NumberFormat('ar-EG')
const dateTimeFormatter = new Intl.DateTimeFormat('ar-EG', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

export function formatMoney(value: number | null | undefined): string {
  if (value == null) return '—'
  return `${moneyFormatter.format(value)} EGP`
}

export function formatCount(value: number): string {
  return integerFormatter.format(value)
}

/** LocalDateTime values have no zone; new Date(...) keeps the same wall-clock time. */
export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return dateTimeFormatter.format(date)
}

export function formatTimeRemaining(endTime: string, now: number): string {
  const end = new Date(endTime).getTime()
  if (Number.isNaN(end)) return '—'

  const secondsLeft = Math.floor(Math.max(0, end - now) / 1000)
  if (secondsLeft === 0) return 'انتهى المزاد'

  const days = Math.floor(secondsLeft / 86_400)
  const hours = Math.floor((secondsLeft % 86_400) / 3_600)
  const minutes = Math.floor((secondsLeft % 3_600) / 60)
  const seconds = secondsLeft % 60
  const n = (value: number) => integerFormatter.format(value)

  if (days > 0) return `${n(days)} يوم و${n(hours)} ساعة`
  if (hours > 0) return `${n(hours)} ساعة و${n(minutes)} دقيقة`
  if (minutes > 0) return `${n(minutes)} دقيقة و${n(seconds)} ثانية`
  return `${n(seconds)} ثانية`
}
