import { formatTimeRemaining } from '../../lib/format'

const twoDigitFormatter = new Intl.NumberFormat('ar-EG', {
  minimumIntegerDigits: 2,
  useGrouping: false,
})

function padded(value: number): string {
  return twoDigitFormatter.format(value)
}

export function Countdown({ endTime, now }: { endTime: string; now: number }) {
  const end = Date.parse(endTime)
  if (Number.isNaN(end)) {
    return (
      <div data-testid="countdown" className="text-small text-text-muted">
        —
      </div>
    )
  }

  const totalSeconds = Math.max(0, Math.floor((end - now) / 1000))
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60
  const urgent = totalSeconds < 3_600
  const pulse = totalSeconds <= 60

  const boxes = [
    ...(days > 0 ? [{ label: 'يوم', value: padded(days) }] : []),
    { label: 'ساعة', value: padded(hours) },
    { label: 'دقيقة', value: padded(minutes) },
    { label: 'ثانية', value: padded(seconds) },
  ]

  return (
    <div
      data-testid="countdown"
      role="timer"
      aria-label={formatTimeRemaining(endTime, now)}
      className="flex gap-2"
    >
      {boxes.map((box) => (
        <div
          key={box.label}
          className={`flex-1 rounded-control border border-border bg-bg px-2 py-2 text-center sm:py-3 ${pulse ? 'countdown-pulse' : ''}`}
        >
          <bdi
            className={`font-display block text-[22px] font-bold leading-none tabular sm:text-[28px] ${urgent ? 'text-urgent' : 'text-text'}`}
          >
            {box.value}
          </bdi>
          <span className="mt-1 block text-caption text-text-muted">{box.label}</span>
        </div>
      ))}
    </div>
  )
}
