import { NavLink, Outlet } from 'react-router-dom'

const tabs = [
  { to: '/admin', label: 'نظرة عامة', end: true },
  { to: '/admin/settle', label: 'المزادات والتسوية', end: false },
  { to: '/admin/users', label: 'المستخدمون', end: false },
]

export function AdminLayout() {
  return (
    <section>
      <h1 className="text-h1 font-bold text-text">لوحة التحكم</h1>
      <nav
        aria-label="أقسام لوحة التحكم"
        className="no-scrollbar mb-7 mt-4 flex gap-6 overflow-x-auto border-b border-border-strong"
      >
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `-mb-px shrink-0 border-b-2 pb-2.5 text-[16px] transition-colors duration-150 ${
                isActive
                  ? 'border-gold-pressed font-bold text-text'
                  : 'border-transparent font-medium text-text-muted hover:text-text'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </section>
  )
}
