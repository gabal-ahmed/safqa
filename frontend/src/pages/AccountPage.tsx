import { LogOut, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import type { Role } from '../api/types/enums'
import { Badge, Button, Card } from '../components/ui'

const roleLabels: Record<Role, string> = {
  USER: 'مستخدم',
  SELLER: 'بائع',
  ADMIN: 'مدير',
}

export function AccountPage() {
  const { user, logout } = useAuth()

  return (
    <section className="mx-auto max-w-xl space-y-4">
      <h1 className="text-h1 font-bold text-text">حسابي</h1>

      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-soft text-h2 font-extrabold text-accent"
          >
            {user?.fullName?.trim().charAt(0) ?? '؟'}
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate text-h3 font-bold text-text">{user?.fullName}</p>
            <p dir="ltr" className="mt-0.5 truncate text-small text-text-muted">
              <bdi>{user?.email}</bdi>
            </p>
          </div>

          {user && <Badge tone="accent">{roleLabels[user.role]}</Badge>}
        </div>

        <Button variant="danger" onClick={logout} className="mt-5 w-full">
          <LogOut aria-hidden="true" size={18} strokeWidth={1.75} />
          تسجيل الخروج
        </Button>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-h3 font-bold text-text">المحفظة</h2>
          <p className="mt-1 text-small text-text-muted">رصيدك المتاح وسجل العمليات المالية.</p>
        </div>
        <Link
          to="/wallet"
          className="inline-flex items-center gap-2 text-small font-bold text-accent transition-colors duration-150 hover:text-accent-hover"
        >
          عرض المحفظة
          <Wallet aria-hidden="true" size={18} strokeWidth={1.75} />
        </Link>
      </Card>
    </section>
  )
}
