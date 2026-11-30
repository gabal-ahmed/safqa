import { apiClient } from '../client'
import type { AuthResponse, LoginRequest, RegisterRequest } from '../types/auth'

export const authApi = {
  async login(body: LoginRequest): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/auth/login', body)
    return response.data
  },

  async register(body: RegisterRequest): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/auth/register', body)
    return response.data
  },
}
