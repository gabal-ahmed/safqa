import { createContext } from 'react'
import type { AuthUser, LoginRequest, RegisterRequest } from '../api/types/auth'

export type AuthContextValue = {
  token: string | null
  user: AuthUser | null
  isAuthenticated: boolean
  login: (credentials: LoginRequest) => Promise<AuthUser>
  register: (details: RegisterRequest) => Promise<AuthUser>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
