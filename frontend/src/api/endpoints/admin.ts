import { apiClient } from '../client'
import type { PageParams } from '../queryKeys'
import type { AdminDashboard, AdminUser } from '../types/admin'
import type { Page } from '../types/common'

export const adminApi = {
  getDashboard(days: number): Promise<AdminDashboard> {
    return apiClient
      .get<AdminDashboard>('/admin/dashboard', { params: { days } })
      .then((response) => response.data)
  },

  getUsers({ page, size }: PageParams, search: string): Promise<Page<AdminUser>> {
    return apiClient
      .get<Page<AdminUser>>('/admin/users', {
        params: { page, size, ...(search ? { search } : {}) },
      })
      .then((response) => response.data)
  },
}
