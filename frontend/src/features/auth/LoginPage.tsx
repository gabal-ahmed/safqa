import { useMutation } from '@tanstack/react-query'
import axios from 'axios'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { getErrorMessage } from '../../api/client'
import type { ApiErrorResponse } from '../../api/types/common'
import { useAuth } from '../../auth/useAuth'
import { Alert } from '../../components/Alert'
import { AuthShell } from './AuthShell'
import { DemoAccounts } from './DemoAccounts'
import { Button, Input } from '../../components/ui'

type LocationState = { from?: string; sessionExpired?: boolean }

function validationErrors(error: unknown): Record<string, string> {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return error.response?.data?.validationErrors ?? {}
  }
  return {}
}

function generalError(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const data = error.response?.data
    if (Object.keys(data?.validationErrors ?? {}).length > 0) {
      return 'يرجى تصحيح الحقول المشار إليها.'
    }
    if (data?.message) return data.message
  }
  return getErrorMessage(error)
}

export function LoginPage() {
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state ?? null) as LocationState | null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const mutation = useMutation({
    mutationFn: () => login({ email, password }),
    onSuccess: () => navigate(state?.from ?? '/', { replace: true }),
  })

  // Keep the return URL in sync with onSuccess; otherwise this guard can
  // override the redirect with "/" when the session state updates first.
  if (isAuthenticated) return <Navigate to={state?.from ?? '/'} replace />

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    mutation.mutate()
  }

  const fieldErrors = validationErrors(mutation.error)

  return (
    <AuthShell>
        <h1 className="text-h2 font-bold text-text">تسجيل الدخول</h1>
        <p className="mt-1 text-small text-text-muted">أدخل بيانات حسابك للمتابعة</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {state?.sessionExpired && <Alert tone="info">انتهت جلستك، يرجى تسجيل الدخول مجدداً</Alert>}
          {mutation.isError && <Alert>{generalError(mutation.error)}</Alert>}

          <Input
            label="البريد الإلكتروني"
            type="email"
            dir="ltr"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="user@example.com"
            error={fieldErrors.email}
          />

          <Input
            label="كلمة المرور"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••"
            error={fieldErrors.password}
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-control text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-text"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" size={18} strokeWidth={1.75} />
                ) : (
                  <Eye aria-hidden="true" size={18} strokeWidth={1.75} />
                )}
              </button>
            }
          />

          <Button type="submit" size="lg" loading={mutation.isPending} className="w-full">
            دخول
          </Button>
        </form>

        <DemoAccounts
          onPick={(account) => {
            setEmail(account.email)
            setPassword(account.password)
          }}
        />

        <p className="mt-6 text-small text-text-muted">
          ليس لديك حساب؟{' '}
          <Link to="/register" className="font-medium text-accent hover:text-accent-hover">
            سجّل الآن
          </Link>
        </p>
    </AuthShell>
  )
}
