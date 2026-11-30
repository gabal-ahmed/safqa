import axios, { AxiosError } from 'axios'
import { clearSession, getToken } from '../auth/session'
import type { ApiErrorResponse } from './types/common'

export const SESSION_EXPIRED_EVENT = 'safqa:session-expired'

const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim()
const baseURL = configuredBase || 'http://127.0.0.1:8081/api/v1'

export const apiClient = axios.create({ baseURL })

apiClient.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/**
 * Uploaded files are stored by the backend under /uploads, while seeded demo
 * artwork is served by Vite under /demo. Keep frontend-owned paths relative and
 * point backend-owned paths at the configured API origin.
 */
export function resolveAssetUrl(value?: string | null): string | undefined {
  if (!value) return undefined
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) return value
  if (!value.startsWith('/uploads/')) return value

  try {
    const origin = new URL(baseURL, window.location.origin).origin
    return `${origin}${value}`
  } catch {
    return value
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorResponse>) => {
    const status = error.response?.status
    const url = error.config?.url ?? ''
    // A failed login returns 401 but must not be treated as an expired session.
    const isAuthRequest = url.includes('/auth/')

    if ((status === 401 || status === 403) && !isAuthRequest) {
      clearSession()
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT))
    }

    return Promise.reject(error)
  },
)

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const data = error.response?.data
    const fields = Object.values(data?.validationErrors ?? {})

    if (data?.message) {
      return fields.length > 0 ? `${data.message} (${fields.join('، ')})` : data.message
    }
    if (error.response?.status === 403) return 'ليس لديك صلاحية لتنفيذ هذا الإجراء'
    if (error.response?.status === 401) return 'انتهت جلستك، يرجى تسجيل الدخول مجدداً'
    if (error.code === 'ERR_NETWORK') return 'تعذر الاتصال بالخادم، تأكد من تشغيل الواجهة الخلفية'
  }

  return 'حدث خطأ غير متوقع، يرجى المحاولة لاحقاً'
}
