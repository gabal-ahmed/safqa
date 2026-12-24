type DemoAccount = { label: string; email: string; password: string }

/** Created by scripts/seed-demo.mjs. */
const accounts: DemoAccount[] = [
  { label: 'مدير', email: 'admin@safqa.test', password: 'Test1234' },
  { label: 'بائع', email: 'seller@safqa.test', password: 'Test1234' },
  { label: 'مزايد', email: 'bidder@safqa.test', password: 'Test1234' },
]

export function DemoAccounts({ onPick }: { onPick: (account: DemoAccount) => void }) {
  if (import.meta.env.VITE_DEMO_ACCOUNTS !== 'true') return null

  // A public site keeps the admin password private, so it has no one-click admin.
  const visible = accounts.filter(
    (account) => account.email !== 'admin@safqa.test' || import.meta.env.VITE_DEMO_ADMIN !== 'false',
  )

  return (
    <div className="mt-6 rounded-card border border-gold-line bg-gold-soft p-4">
      <p className="text-small text-text">حسابات تجريبية: اختر حساباً لملء البيانات ثم اضغط «دخول».</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {visible.map((account) => (
          <button
            key={account.email}
            type="button"
            onClick={() => onPick(account)}
            className="h-10 rounded-control border border-gold-line bg-surface px-4 text-small font-bold text-text transition-colors duration-150 hover:border-gold-ink"
          >
            {account.label}
          </button>
        ))}
      </div>
    </div>
  )
}
