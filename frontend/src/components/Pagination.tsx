import { formatCount } from '../lib/format'
import { Button } from './ui'

type Props = {
  page: number
  totalPages: number
  onChange: (page: number) => void
  label: string
  testIdPrefix?: string
}

export function Pagination({ page, totalPages, onChange, label, testIdPrefix }: Props) {
  if (totalPages <= 1) return null

  return (
    <nav className="mt-8 flex items-center justify-center gap-4 text-small" aria-label={label}>
      <Button
        variant="secondary"
        disabled={page === 0}
        onClick={() => onChange(Math.max(0, page - 1))}
        data-testid={testIdPrefix && `${testIdPrefix}-prev`}
      >
        السابق
      </Button>
      <span className="whitespace-nowrap text-text-muted">
        صفحة <bdi className="tabular text-text">{formatCount(page + 1)}</bdi> من{' '}
        <bdi className="tabular text-text">{formatCount(totalPages)}</bdi>
      </span>
      <Button
        variant="secondary"
        disabled={page >= totalPages - 1}
        onClick={() => onChange(Math.min(totalPages - 1, page + 1))}
        data-testid={testIdPrefix && `${testIdPrefix}-next`}
      >
        التالي
      </Button>
    </nav>
  )
}
