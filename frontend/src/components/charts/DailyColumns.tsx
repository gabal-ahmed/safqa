import { useState } from 'react'
import { niceTicks } from './niceScale'

type Point = { date: string; value: number }

const dayFormatter = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' })
const fullDayFormatter = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })
const axisFormatter = new Intl.NumberFormat('ar-EG', { notation: 'compact', maximumFractionDigits: 1 })
const PLOT_HEIGHT = 200

/** Date-only strings parse as UTC; adding a time keeps the local calendar day. */
const parseDay = (date: string) => new Date(`${date}T00:00:00`)

/** One value per day. Time runs right to left, matching the Arabic page. */
export function DailyColumns({
  title,
  points,
  format,
}: {
  title: string
  points: Point[]
  format: (value: number) => string
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const ticks = niceTicks(Math.max(0, ...points.map((point) => point.value)))
  const top = ticks[ticks.length - 1]
  const labelEvery = Math.ceil(points.length / 7)
  const active = activeIndex === null ? null : points[activeIndex]
  const activeCenter = activeIndex === null ? 0 : ((activeIndex + 0.5) / points.length) * 100

  return (
    <figure>
      <div className="flex gap-3" aria-hidden="true">
        <div className="relative w-10 shrink-0 text-[12px] text-text-muted" style={{ height: PLOT_HEIGHT }}>
          {ticks.map((tick) => (
            <bdi
              key={tick}
              className="absolute start-0 translate-y-1/2 whitespace-nowrap leading-none tabular"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {axisFormatter.format(tick)}
            </bdi>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: PLOT_HEIGHT }} onMouseLeave={() => setActiveIndex(null)}>
            {ticks.map((tick) => (
              <div
                key={tick}
                className={`absolute inset-x-0 border-t ${tick === 0 ? 'border-border-strong' : 'border-border'}`}
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex">
              {points.map((point, index) => (
                <div
                  key={point.date}
                  className="flex h-full flex-1 items-end justify-center px-px"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => setActiveIndex(index)}
                >
                  <div
                    className={`w-full max-w-6 rounded-t transition-colors duration-100 ${
                      activeIndex === index ? 'bg-gold' : 'bg-accent-hover'
                    }`}
                    style={{ height: `${(point.value / top) * 100}%`, minHeight: point.value > 0 ? 2 : 0 }}
                  />
                </div>
              ))}
            </div>
            {active && (
              <div
                className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-control bg-navy px-3 py-2 text-center text-white shadow-dialog"
                style={{
                  insetInlineStart: `${activeCenter}%`,
                  // The shift follows the position, so the tip never leaves the plot.
                  transform: `translateX(${activeCenter}%)`,
                }}
              >
                <p className="font-display text-[15px] font-semibold">
                  <bdi>{format(active.value)}</bdi>
                </p>
                <p className="text-[12px] text-navy-text">{fullDayFormatter.format(parseDay(active.date))}</p>
              </div>
            )}
          </div>
          <div className="mt-2 flex text-[12px] text-text-muted">
            {points.map((point, index) => (
              <span key={point.date} className="flex h-5 min-w-0 flex-1 justify-center">
                {index % labelEvery === 0 && (
                  // Phones only have room for every other label.
                  <span className={`whitespace-nowrap ${index % (labelEvery * 2) === 0 ? '' : 'max-sm:hidden'}`}>
                    {dayFormatter.format(parseDay(point.date))}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-3 text-small">
        <summary className="w-fit cursor-pointer text-text-muted hover:text-text">عرض الأرقام كجدول</summary>
        <div className="mt-2 max-h-56 overflow-y-auto">
          <table className="w-full">
            <caption className="sr-only">{title}</caption>
            <thead className="text-start text-text-muted">
              <tr>
                <th scope="col" className="py-1 text-start font-medium">اليوم</th>
                <th scope="col" className="py-1 text-end font-medium">القيمة</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.date} className="border-t border-border">
                  <td className="py-1">{fullDayFormatter.format(parseDay(point.date))}</td>
                  <td className="py-1 text-end tabular">
                    <bdi>{format(point.value)}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
