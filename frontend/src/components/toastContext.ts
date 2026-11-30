import { createContext } from 'react'

export type ToastTone = 'info' | 'success' | 'error'
export type ToastInput = {
  title: string
  message?: string
  href?: string
  tone?: ToastTone
}
export type Toast = ToastInput & { id: number }

export type ToastContextValue = { showToast: (toast: ToastInput) => void }

export const ToastContext = createContext<ToastContextValue | null>(null)
