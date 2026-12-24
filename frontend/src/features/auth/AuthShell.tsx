import type { ReactNode } from 'react'

const steps = [
  'اشحن محفظتك بالمبلغ الذي يناسبك.',
  'زايد، ويُحجز التأمين تلقائياً من رصيدك.',
  'إن فزت تكتمل التسوية، وإن لم تفز يعود تأمينك كاملاً.',
]

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-[calc(100vh-64px)] lg:grid-cols-[1fr_1.1fr]">
      <div className="flex items-center justify-center bg-surface px-4 py-10 sm:px-10">
        <div className="w-full max-w-[520px]">{children}</div>
      </div>
      <aside className="navy-panel hidden items-center justify-center px-12 text-white lg:flex">
        <div className="max-w-md">
          <img src="/safqa-logo.webp" alt="" width={560} height={284} className="w-72" />
          <h2 className="mt-10 text-h2 font-bold">كيف تعمل صفقة؟</h2>
          <ol className="mt-4 list-inside list-decimal space-y-3 text-[17px] text-navy-text marker:font-bold marker:text-gold">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  )
}
