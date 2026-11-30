import { useMutation } from '@tanstack/react-query'
import axios from 'axios'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { getErrorMessage } from '../../api/client'
import type { ApiErrorResponse } from '../../api/types/common'
import { useAuth } from '../../auth/useAuth'
import { Alert } from '../../components/Alert'
import { Button, Card, Input } from '../../components/ui'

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

export function RegisterPage() {
  const { register, isAuthenticated } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [address, setAddress] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const mutation = useMutation({
    mutationFn: () =>
      register({ fullName, email, phoneNumber, password, address: address || undefined }),
    onSuccess: () => navigate('/', { replace: true }),
  })

  if (isAuthenticated) return <Navigate to="/" replace />

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    mutation.mutate()
  }

  const fieldErrors = validationErrors(mutation.error)

  return (
    <div className="mx-auto w-full max-w-[600px]">
      <div className="mb-6 text-center">
        <Link to="/" className="text-[32px] font-extrabold text-accent">
          صفقة
        </Link>
      </div>

      <Card>
        <h2 className="text-h2 font-bold text-text">إنشاء حساب جديد</h2>
        <p className="mt-1 text-small text-text-muted">انضم إلى صفقة للمشاركة في المزادات</p>

        <form onSubmit={handleSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
          {mutation.isError && (
            <div className="sm:col-span-2">
              <Alert>{generalError(mutation.error)}</Alert>
            </div>
          )}

          <Input
            label="الاسم الكامل"
            autoComplete="name"
            required
            minLength={3}
            maxLength={50}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            error={fieldErrors.fullName}
          />

          <Input
            label="رقم الهاتف"
            required
            minLength={10}
            maxLength={15}
            dir="ltr"
            autoComplete="tel"
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
            placeholder="05xxxxxxxx"
            error={fieldErrors.phoneNumber}
          />

          <Input
            label="البريد الإلكتروني"
            type="email"
            dir="ltr"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="user@example.com"
            className="sm:col-span-2"
            error={fieldErrors.email}
          />

          <Input
            label="العنوان (اختياري)"
            autoComplete="street-address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            error={fieldErrors.address}
          />

          <Input
            label="كلمة المرور"
            hint="6 أحرف على الأقل"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={6}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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

          <Button
            type="submit"
            size="lg"
            loading={mutation.isPending}
            className="w-full sm:col-span-2"
          >
            إنشاء الحساب
          </Button>
        </form>

        <p className="mt-4 text-center text-small text-text-muted">
          لديك حساب بالفعل؟{' '}
          <Link to="/login" className="font-medium text-accent hover:text-accent-hover">
            سجّل الدخول
          </Link>
        </p>
      </Card>
    </div>
  )
}
