import type { Role } from './enums'

export type AuthUser = {
  userId: number
  email: string
  fullName: string
  role: Role
}

export type AuthResponse = {
  token: string
} & AuthUser

export type LoginRequest = {
  email: string
  password: string
}

/** The backend accepts a role, but the UI deliberately never sends it. */
export type RegisterRequest = {
  fullName: string
  email: string
  password: string
  phoneNumber: string
  address?: string
}
