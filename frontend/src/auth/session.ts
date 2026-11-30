import type { AuthResponse, AuthUser } from '../api/types/auth'

const TOKEN_KEY = 'safqa.token'
const USER_KEY = 'safqa.user'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null

  try {
    return JSON.parse(raw) as AuthUser
  } catch {
    localStorage.removeItem(USER_KEY)
    return null
  }
}

export function saveSession(response: AuthResponse): void {
  const user: AuthUser = {
    userId: response.userId,
    email: response.email,
    fullName: response.fullName,
    role: response.role,
  }
  localStorage.setItem(TOKEN_KEY, response.token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

/** The JWT has no refresh token, so expiry is checked from its `exp` claim. */
export function isTokenExpired(token: string): boolean {
  try {
    const segment = token.split('.')[1]
    if (!segment) return true

    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const payload = JSON.parse(atob(padded)) as { exp?: number }

    return !payload.exp || payload.exp * 1000 <= Date.now()
  } catch {
    return true
  }
}
