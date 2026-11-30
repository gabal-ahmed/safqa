import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { SESSION_EXPIRED_EVENT } from '../api/client'
import { authApi } from '../api/endpoints/auth'
import type { AuthResponse, AuthUser, LoginRequest, RegisterRequest } from '../api/types/auth'
import { AuthContext } from './authContext'
import type { AuthContextValue } from './authContext'
import { clearSession, getStoredUser, getToken, isTokenExpired, saveSession } from './session'

type Session = { token: string | null; user: AuthUser | null }

function readInitialSession(): Session {
  const token = getToken()
  const user = getStoredUser()

  if (!token || !user || isTokenExpired(token)) {
    clearSession()
    return { token: null, user: null }
  }

  return { token, user }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [session, setSession] = useState<Session>(readInitialSession)

  const establish = useCallback((response: AuthResponse) => {
    saveSession(response)
    const user: AuthUser = {
      userId: response.userId,
      email: response.email,
      fullName: response.fullName,
      role: response.role,
    }
    setSession({ token: response.token, user })
    return user
  }, [])

  const login = useCallback(
    async (credentials: LoginRequest) => establish(await authApi.login(credentials)),
    [establish],
  )

  const register = useCallback(
    async (details: RegisterRequest) => establish(await authApi.register(details)),
    [establish],
  )

  const logout = useCallback(() => {
    clearSession()
    setSession({ token: null, user: null })
    navigate('/login', { replace: true })
  }, [navigate])

  useEffect(() => {
    const handleSessionExpired = () => {
      setSession({ token: null, user: null })
      navigate('/login', { replace: true, state: { sessionExpired: true } })
    }

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [navigate])

  const value = useMemo<AuthContextValue>(
    () => ({
      ...session,
      isAuthenticated: Boolean(session.token && session.user),
      login,
      register,
      logout,
    }),
    [session, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
