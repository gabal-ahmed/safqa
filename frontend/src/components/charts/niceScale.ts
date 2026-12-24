/** Clean axis ticks (steps of 1, 2 or 5 × 10ⁿ) from zero to at least `max`. */
export function niceTicks(max: number, target = 4): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1]
  const raw = max / target
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= raw) ?? raw,
  )
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step)
}
