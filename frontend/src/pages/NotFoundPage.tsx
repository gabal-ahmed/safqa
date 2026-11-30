import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui'

type Props = {
  title?: string
  message?: string
}

export function NotFoundPage({
  title = 'الصفحة غير موجودة',
  message = 'لم نعثر على الصفحة التي تبحث عنها.',
}: Props) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center py-16 text-center">
      <p className="text-[96px] font-extrabold leading-none text-text-faint" aria-hidden="true">
        ٤٠٤
      </p>
      <h2 className="mt-6 text-h2 font-bold text-text">{title}</h2>
      <p className="mt-2 text-small text-text-muted">{message}</p>
      <Link to="/" className="mt-6">
        <Button as="span" size="lg">
          العودة إلى الرئيسية
          <ArrowRight aria-hidden="true" size={18} strokeWidth={1.75} />
        </Button>
      </Link>
    </section>
  )
}
