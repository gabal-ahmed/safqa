import { apiClient } from '../client'
import type { PageParams } from '../queryKeys'
import type { Page } from '../types/common'
import type {
  ImageUploadResponse,
  ProductRequest,
  ProductResponse,
} from '../types/product'

export const productsApi = {
  getCategories(): Promise<string[]> {
    return apiClient
      .get<string[]>('/products/categories')
      .then((response) => response.data)
  },

  getMy({ page, size }: PageParams): Promise<Page<ProductResponse>> {
    return apiClient
      .get<Page<ProductResponse>>('/products/my', { params: { page, size } })
      .then((response) => response.data)
  },

  create(body: ProductRequest): Promise<ProductResponse> {
    return apiClient
      .post<ProductResponse>('/products', body)
      .then((response) => response.data)
  },

  /** Axios selects multipart/form-data automatically for FormData. */
  uploadImage(file: File): Promise<ImageUploadResponse> {
    const body = new FormData()
    body.append('file', file)
    return apiClient
      .post<ImageUploadResponse>('/images/upload', body)
      .then((response) => response.data)
  },
}
