const twoDigits = new Intl.NumberFormat('ar-EG', { minimumIntegerDigits: 2, useGrouping: false })
const integer = new Intl.NumberFormat('ar-EG')

/** Arabic number agreement for a day count. */
export function formatDays(days: number): string {
  if (days === 1) return 'يوم'
  if (days === 2) return 'يومان'
  return `${integer.format(days)} ${days <= 10 ? 'أيام' : 'يوماً'}`
}

/** Short time for cards: days while far away, a ticking clock on the last day. */
export function compactRemaining(target: string, now: number) {
  const end = Date.parse(target)
  if (Number.isNaN(end)) return { label: '—', seconds: 0 }

  const seconds = Math.max(0, Math.floor((end - now) / 1000))
  const days = Math.floor(seconds / 86_400)
  if (days > 0) return { label: formatDays(days), seconds }

  const parts = [Math.floor(seconds / 3_600), Math.floor((seconds % 3_600) / 60), seconds % 60]
  return { label: parts.map((part) => twoDigits.format(part)).join(':'), seconds }
}
