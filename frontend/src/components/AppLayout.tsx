import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { ChevronDown, Gavel, LayoutDashboard, LogOut, Menu, Plus, UserRound, Wallet, X } from 'lucide-react'
import type { OutbidNotificationDto } from '../api/types/realtime'
import { useAuth } from '../auth/useAuth'
import { useOutbidNotifications } from '../hooks/useOutbidNotifications'
import { useStomp } from '../hooks/useStomp'
import { formatMoney } from '../lib/format'
import { useToast } from './useToast'
import { Button } from './ui/Button'
import { WalletBalanceLink } from './WalletBalanceLink'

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
        className={`h-2 w-2 rounded-full ${connected ? 'bg-success' : 'bg-text-faint'}`}
      />
      <span className={`hidden text-caption md:inline ${connected ? 'text-success' : 'text-text-faint'}`}>
        {label}
      </span>
    </span>
  )
}

function navLinkClass(active: boolean): string {
  return `border-b-2 py-1 text-small font-medium transition-colors duration-150 ${
    active ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text'
  }`
}

export function AppLayout() {
  const { user, isAuthenticated, logout } = useAuth()
  const { connected } = useStomp()
  const { showToast } = useToast()
  const location = useLocation()
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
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
        setMobileOpen(false)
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
  const myAuctionsActive =
    location.pathname === '/my-auctions' || location.pathname === '/auctions/new'
  const adminActive = location.pathname === '/admin/settle'
  const isAdmin = user?.role === 'ADMIN'
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register'

  const closeMenus = () => {
    setUserMenuOpen(false)
    setMobileOpen(false)
  }

  const handleLogout = () => {
    setUserMenuOpen(false)
    setMobileOpen(false)
    logout()
  }

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-bg/90 backdrop-blur">
        <div className="page-shell flex h-16 items-center justify-between gap-4 lg:gap-6">
          <Link to="/" onClick={closeMenus} className="flex shrink-0 items-center gap-2.5">
            <img
              src="/safqaM.jpeg"
              alt="صفقة"
              className="h-10 w-auto rounded-md object-contain"
            />
            <span className="text-[26px] font-extrabold text-accent">صفقة</span>
          </Link>

          <nav
            className="hidden items-center justify-evenly gap-3 md:flex md:flex-1 lg:gap-6"
            aria-label="التنقل الرئيسي"
            onClick={closeMenus}
          >
            <Link to="/" className={navLinkClass(auctionsActive)} aria-current={auctionsActive ? 'page' : undefined}>
              المزادات
            </Link>
            {isAuthenticated && (
              <>
                <WalletBalanceLink active={walletActive} />
                <Link
                  to="/account"
                  className={navLinkClass(accountActive)}
                  aria-current={accountActive ? 'page' : undefined}
                >
                  حسابي
                </Link>
                <Link
                  to="/my-auctions"
                  className={`${navLinkClass(myAuctionsActive)} hidden lg:inline`}
                  aria-current={myAuctionsActive ? 'page' : undefined}
                >
                  مزاداتي
                </Link>
                <Link
                  to="/auctions/new"
                  className={`${navLinkClass(location.pathname === '/auctions/new')} hidden lg:inline`}
                  aria-current={location.pathname === '/auctions/new' ? 'page' : undefined}
                >
                  إنشاء مزاد
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin/settle"
                    className={`${navLinkClass(adminActive)} hidden lg:inline`}
                    aria-current={adminActive ? 'page' : undefined}
                  >
                    لوحة التسوية
                  </Link>
                )}
              </>
            )}
          </nav>

          <div className="flex shrink-0 items-center gap-3 lg:gap-4">
          {isAuthenticated && (
            <div className="md:hidden">
              <WalletBalanceLink active={walletActive} compact />
            </div>
          )}
          <ConnectionIndicator connected={connected} />

          {isAuthenticated ? (
            <div ref={userMenuRef} className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setUserMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className="inline-flex h-11 items-center gap-2 rounded-control px-3 text-small font-medium text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-text"
              >
                <UserRound aria-hidden="true" size={18} strokeWidth={1.75} />
                <span className="max-w-40 truncate">{user?.fullName}</span>
                <ChevronDown aria-hidden="true" size={18} strokeWidth={1.75} />
              </button>
              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute end-0 top-full z-50 mt-2 w-52 rounded-card border border-border bg-surface p-2 shadow-dialog"
                  onClick={closeMenus}
                >
                  <Link
                    to="/my-auctions"
                    role="menuitem"
                    className="flex items-center gap-2 rounded-control px-3 py-2 text-small text-text transition-colors duration-150 hover:bg-surface-2"
                  >
                    <LayoutDashboard aria-hidden="true" size={18} strokeWidth={1.75} />
                    مزاداتي
                  </Link>
                  <Link
                    to="/auctions/new"
                    role="menuitem"
                    className="flex items-center gap-2 rounded-control px-3 py-2 text-small text-text transition-colors duration-150 hover:bg-surface-2"
                  >
                    <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
                    إنشاء مزاد
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin/settle"
                      role="menuitem"
                      className="flex items-center gap-2 rounded-control px-3 py-2 text-small text-text transition-colors duration-150 hover:bg-surface-2"
                    >
                      <LayoutDashboard aria-hidden="true" size={18} strokeWidth={1.75} />
                      لوحة التسوية
                    </Link>
                  )}
                  <Link
                    to="/account"
                    role="menuitem"
                    className="flex items-center gap-2 rounded-control px-3 py-2 text-small text-text transition-colors duration-150 hover:bg-surface-2"
                  >
                    <UserRound aria-hidden="true" size={18} strokeWidth={1.75} />
                    حسابي
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-small text-danger transition-colors duration-150 hover:bg-danger-soft"
                  >
                    <LogOut aria-hidden="true" size={18} strokeWidth={1.75} />
                    تسجيل الخروج
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Link
                to="/login"
                onClick={closeMenus}
                className="inline-flex h-11 items-center rounded-control border border-border-strong px-5 text-small font-bold text-text transition-colors duration-150 hover:border-accent hover:text-accent"
              >
                دخول
              </Link>
              <Link
                to="/register"
                onClick={closeMenus}
                className="inline-flex h-11 items-center rounded-control bg-accent px-5 text-small font-bold text-text-on-accent transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed"
              >
                تسجيل جديد
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-control text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-text md:hidden"
          >
            {mobileOpen ? (
              <X aria-hidden="true" size={20} strokeWidth={1.75} />
            ) : (
              <Menu aria-hidden="true" size={20} strokeWidth={1.75} />
            )}
          </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="قائمة التنقل"
            className="w-full border-t border-border bg-surface md:hidden"
            onClick={closeMenus}
          >
            <div className="page-shell flex flex-col gap-1 py-3">
              <Link to="/" className={`${navLinkClass(auctionsActive)} px-2`}>
                المزادات
              </Link>
              {isAuthenticated ? (
                <>
                  <WalletBalanceLink active={walletActive} className="px-2" />
                  <Link to="/account" className={`${navLinkClass(accountActive)} px-2`}>
                    حسابي
                  </Link>
                  <Link
                    to="/my-auctions"
                    className={`${navLinkClass(myAuctionsActive)} px-2`}
                    aria-current={myAuctionsActive ? 'page' : undefined}
                  >
                    مزاداتي
                  </Link>
                  <Link
                    to="/auctions/new"
                    className={`${navLinkClass(location.pathname === '/auctions/new')} px-2`}
                    aria-current={location.pathname === '/auctions/new' ? 'page' : undefined}
                  >
                    إنشاء مزاد
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin/settle"
                      className={`${navLinkClass(adminActive)} px-2`}
                      aria-current={adminActive ? 'page' : undefined}
                    >
                      لوحة التسوية
                    </Link>
                  )}
                  <Button variant="danger" onClick={handleLogout} className="mt-2 w-full">
                    تسجيل الخروج
                  </Button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="mt-2 inline-flex h-11 items-center justify-center rounded-control border border-border-strong px-5 text-small font-bold text-text"
                  >
                    دخول
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex h-11 items-center justify-center rounded-control bg-accent px-5 text-small font-bold text-text-on-accent"
                  >
                    تسجيل جديد
                  </Link>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className={isAuthPage ? 'auth-glow flex min-h-[calc(100vh-64px)] flex-col' : 'flex min-h-[calc(100vh-64px)] flex-col'}>
        <div className="page-shell flex-1 py-4 pb-8 sm:py-8">
          <Outlet />
        </div>

        <footer className="mt-auto border-t border-border bg-surface/60 pb-20 md:pb-0">
          <div className="page-shell flex flex-col items-center gap-4 py-6 text-center md:flex-row md:justify-between md:text-start">
            <div className="flex flex-col items-center gap-1 md:items-start">
              <div className="flex items-center gap-2">
                <img
                  src="/safqaM.jpeg"
                  alt="صفقة"
                  className="h-7 w-auto rounded object-contain"
                />
                <span className="text-[18px] font-extrabold text-accent">منصة صفقة (Safqa)</span>
              </div>
              <p className="text-caption text-text-muted">
                منصة المزادات التفاعلية اللحظية &bull; جميع الحقوق محفوظة &copy; {new Date().getFullYear()}
              </p>
            </div>

            <div className="flex flex-col items-center gap-2 md:items-end">
              <p className="text-caption font-semibold text-text-muted">فريق التطوير</p>
              <div className="flex flex-wrap items-center justify-center gap-2 md:justify-end">
                {[
                  'إسلام أحمد رمضان',
                  'أحمد جبل',
                  'محمد هيثم',
                  'عبد الفتاح',
                  'باهر',
                ].map((name) => (
                  <span
                    key={name}
                    className="rounded-chip border border-border-strong bg-surface-2 px-3 py-1 text-caption font-medium text-text"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </footer>
      </main>

      <nav
        aria-label="التنقل السريع للموبايل"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex h-16 items-center justify-around px-1">
          <Link
            to="/"
            onClick={closeMenus}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors ${
              auctionsActive ? 'text-accent' : 'text-text-muted'
            }`}
          >
            <Gavel aria-hidden="true" size={19} strokeWidth={1.75} />
            <span className="truncate">المزادات</span>
          </Link>

          {isAuthenticated ? (
            <>
              <Link
                to="/wallet"
                onClick={closeMenus}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors ${
                  walletActive ? 'text-accent' : 'text-text-muted'
                }`}
              >
                <Wallet aria-hidden="true" size={19} strokeWidth={1.75} />
                <span className="truncate">المحفظة</span>
              </Link>
              <Link
                to="/auctions/new"
                onClick={closeMenus}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors ${
                  location.pathname === '/auctions/new' ? 'text-accent' : 'text-text-muted'
                }`}
              >
                <Plus aria-hidden="true" size={19} strokeWidth={2} />
                <span className="truncate">إنشاء</span>
              </Link>
              <Link
                to="/my-auctions"
                onClick={closeMenus}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors ${
                  location.pathname === '/my-auctions' ? 'text-accent' : 'text-text-muted'
                }`}
              >
                <LayoutDashboard aria-hidden="true" size={19} strokeWidth={1.75} />
                <span className="truncate">مزاداتي</span>
              </Link>
              <Link
                to="/account"
                onClick={closeMenus}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors ${
                  accountActive ? 'text-accent' : 'text-text-muted'
                }`}
              >
                <UserRound aria-hidden="true" size={19} strokeWidth={1.75} />
                <span className="truncate">حسابي</span>
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                onClick={closeMenus}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors ${
                  location.pathname === '/login' ? 'text-accent' : 'text-text-muted'
                }`}
              >
                <UserRound aria-hidden="true" size={19} strokeWidth={1.75} />
                <span className="truncate">دخول</span>
              </Link>
              <Link
                to="/register"
                onClick={closeMenus}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors ${
                  location.pathname === '/register' ? 'text-accent' : 'text-text-muted'
                }`}
              >
                <Plus aria-hidden="true" size={19} strokeWidth={1.75} />
                <span className="truncate">حساب جديد</span>
              </Link>
            </>
          )}
        </div>
      </nav>
    </div>
  )
}