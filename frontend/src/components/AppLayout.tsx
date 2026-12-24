import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { ChevronDown, Gavel, LayoutDashboard, LogOut, Package, Plus, UserRound, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { OutbidNotificationDto } from '../api/types/realtime'
import { useAuth } from '../auth/useAuth'
import { useOutbidNotifications } from '../hooks/useOutbidNotifications'
import { useStomp } from '../hooks/useStomp'
import { formatMoney } from '../lib/format'
import { useToast } from './useToast'
import { WalletBalanceLink } from './WalletBalanceLink'

const team = ['إسلام أحمد رمضان', 'أحمد جبل', 'محمد هيثم', 'عبد الفتاح', 'باهر']

function ConnectionIndicator({ connected }: { connected: boolean }) {
  const label = connected ? 'متصل' : 'غير متصل'

  return (
    <span
      data-testid="connection-badge"
      title="حالة الاتصال المباشر"
      aria-label={`الاتصال المباشر: ${label}`}
      className="inline-flex items-center gap-2"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${connected ? 'bg-success ring-2 ring-success-line' : 'bg-navy-text'}`}
      />
      <span className="hidden text-[13px] text-navy-text xl:inline">{label}</span>
    </span>
  )
}

function NavLink({ to, active, children }: { to: string; active: boolean; children: string }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex h-16 items-center border-b-2 pt-0.5 text-[15px] font-medium transition-colors duration-150 ${
        active ? 'border-gold text-white' : 'border-transparent text-navy-text hover:text-white'
      }`}
    >
      {children}
    </Link>
  )
}

function MenuLink({ to, icon: Icon, children }: { to: string; icon: LucideIcon; children: string }) {
  return (
    <Link
      to={to}
      role="menuitem"
      className="flex items-center gap-2.5 rounded-control px-3 py-2.5 text-small text-text transition-colors duration-150 hover:bg-surface-2"
    >
      <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
      {children}
    </Link>
  )
}

function TabLink({ to, icon: Icon, active, children }: { to: string; icon: LucideIcon; active: boolean; children: string }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] font-medium ${
        active ? 'text-gold-ink' : 'text-text-muted'
      }`}
    >
      <Icon aria-hidden="true" size={20} strokeWidth={active ? 2.25 : 1.75} />
      <span className="truncate">{children}</span>
    </Link>
  )
}

export function AppLayout() {
  const { user, isAuthenticated, logout } = useAuth()
  const { connected } = useStomp()
  const { showToast } = useToast()
  const location = useLocation()
  const navigationType = useNavigationType()

  // New pages open at the top; back and forward keep the browser's position.
  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0)
  }, [location.pathname, navigationType])
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  const handleOutbid = useCallback(
    (notification: OutbidNotificationDto) => {
      showToast({
        title: 'تم تجاوز مزايدتك',
        message: `${notification.auctionTitle} — ${formatMoney(notification.newAmount)}`,
        href: `/auctions/${notification.auctionId}`,
        tone: 'error',
      })
    },
    [showToast],
  )

  useOutbidNotifications(handleOutbid)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    if (!userMenuOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (!userMenuRef.current?.contains(event.target as Node)) setUserMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [userMenuOpen])

  const auctionsActive =
    location.pathname === '/' ||
    (location.pathname.startsWith('/auctions') && location.pathname !== '/auctions/new')
  const walletActive = location.pathname === '/wallet'
  const accountActive = location.pathname === '/account'
  const myAuctionsActive = location.pathname === '/my-auctions'
  const createActive = location.pathname === '/auctions/new'
  const adminActive = location.pathname.startsWith('/admin')
  const isAdmin = user?.role === 'ADMIN'
  // These pages draw their own full-width sections.
  const fullBleed = ['/', '/login', '/register'].includes(location.pathname)

  const handleLogout = () => {
    setUserMenuOpen(false)
    logout()
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="sticky top-0 z-40 bg-navy text-white" onClick={(event) => {
        if ((event.target as HTMLElement).closest('a')) setUserMenuOpen(false)
      }}>
        <div className="page-shell flex h-16 items-center gap-5 lg:gap-8">
          <Link to="/" className="shrink-0" aria-label="صفقة — الصفحة الرئيسية">
            <img src="/safqa-logo.webp" alt="صفقة" width={560} height={284} className="h-11 w-auto" />
          </Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label="التنقل الرئيسي">
            <NavLink to="/" active={auctionsActive}>المزادات</NavLink>
            {isAuthenticated && <NavLink to="/my-auctions" active={myAuctionsActive}>مزاداتي</NavLink>}
            {isAdmin && <NavLink to="/admin" active={adminActive}>لوحة التحكم</NavLink>}
          </nav>

          <div className="ms-auto flex shrink-0 items-center gap-3 lg:gap-4">
            <ConnectionIndicator connected={connected} />

            {isAuthenticated ? (
              <>
                <WalletBalanceLink active={walletActive} />
                <Link
                  to="/auctions/new"
                  aria-current={createActive ? 'page' : undefined}
                  className="hidden h-10 items-center gap-1.5 rounded-control bg-gold px-4 text-small font-bold text-navy transition-colors duration-150 hover:bg-gold-hover active:bg-gold-pressed md:inline-flex"
                >
                  <Plus aria-hidden="true" size={17} strokeWidth={2.25} />
                  أنشئ مزاداً
                </Link>
                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((open) => !open)}
                    aria-haspopup="menu"
                    aria-expanded={userMenuOpen}
                    aria-label={`قائمة الحساب: ${user?.fullName ?? ''}`}
                    className="inline-flex h-10 items-center gap-2 rounded-control px-1.5 text-small font-medium text-white transition-colors duration-150 hover:bg-navy-2"
                  >
                    <span aria-hidden="true" className="font-display flex h-8 w-8 items-center justify-center rounded-full bg-navy-3 text-[14px] font-semibold">
                      {user?.fullName?.trim().charAt(0) ?? '؟'}
                    </span>
                    <span className="hidden max-w-32 truncate lg:inline">{user?.fullName}</span>
                    <ChevronDown aria-hidden="true" size={16} strokeWidth={2} className="hidden sm:block" />
                  </button>
                  {userMenuOpen && (
                    <div role="menu" className="absolute end-0 top-full z-50 mt-2 w-60 rounded-card border border-border bg-surface p-2 text-text shadow-dialog">
                      <div className="mb-1 border-b border-border px-3 pb-2.5 pt-1">
                        <p className="truncate text-small font-bold">{user?.fullName}</p>
                        <p dir="ltr" className="truncate text-end text-[13px] text-text-muted">{user?.email}</p>
                      </div>
                      {isAdmin && <MenuLink to="/admin" icon={LayoutDashboard}>لوحة التحكم</MenuLink>}
                      <MenuLink to="/my-auctions" icon={Package}>مزاداتي</MenuLink>
                      <MenuLink to="/wallet" icon={Wallet}>المحفظة</MenuLink>
                      <MenuLink to="/account" icon={UserRound}>حسابي</MenuLink>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-control px-3 py-2.5 text-small text-danger transition-colors duration-150 hover:bg-danger-soft"
                      >
                        <LogOut aria-hidden="true" size={18} strokeWidth={1.75} />
                        تسجيل الخروج
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link to="/login" className="inline-flex h-10 items-center rounded-control px-3 text-small font-bold text-white transition-colors duration-150 hover:bg-navy-2">
                  دخول
                </Link>
                <Link to="/register" className="inline-flex h-10 items-center rounded-control bg-gold px-4 text-small font-bold text-navy transition-colors duration-150 hover:bg-gold-hover active:bg-gold-pressed">
                  حساب جديد
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {fullBleed ? <Outlet /> : <div className="page-shell py-6 sm:py-10"><Outlet /></div>}
      </main>

      <footer className="navy-panel pb-16 text-navy-text md:pb-0">
        <div className="page-shell flex flex-col gap-8 py-10 md:flex-row md:items-end md:justify-between">
          <div>
            <img src="/safqa-logo.webp" alt="صفقة" width={560} height={284} loading="lazy" className="h-16 w-auto" />
            <p className="mt-4 max-w-sm text-small">منصة مزادات عربية مباشرة. مشروع جامعي، وكل المنتجات والأرصدة المعروضة بيانات تجريبية.</p>
          </div>
          <div>
            <p className="text-small font-bold text-white">فريق التطوير</p>
            <p className="mt-1 max-w-md text-small">{team.join('، ')}</p>
          </div>
        </div>
      </footer>

      <nav
        aria-label="التنقل السريع للموبايل"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex h-16 items-stretch px-1">
          <TabLink to="/" icon={Gavel} active={auctionsActive}>المزادات</TabLink>
          {isAuthenticated ? (
            <>
              <TabLink to="/my-auctions" icon={Package} active={myAuctionsActive}>مزاداتي</TabLink>
              <TabLink to="/auctions/new" icon={Plus} active={createActive}>إنشاء</TabLink>
              {isAdmin ? (
                <TabLink to="/admin" icon={LayoutDashboard} active={adminActive}>التحكم</TabLink>
              ) : (
                <TabLink to="/wallet" icon={Wallet} active={walletActive}>المحفظة</TabLink>
              )}
              <TabLink to="/account" icon={UserRound} active={accountActive}>حسابي</TabLink>
            </>
          ) : (
            <>
              <TabLink to="/login" icon={UserRound} active={location.pathname === '/login'}>دخول</TabLink>
              <TabLink to="/register" icon={Plus} active={location.pathname === '/register'}>حساب جديد</TabLink>
            </>
          )}
        </div>
      </nav>
    </div>
  )
}
