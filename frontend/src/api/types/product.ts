export type ProductResponse = {
  id: number
  sellerId: number
  sellerName: string | null
  title: string
  description: string | null
  category: string
  images: string[]
  createdAt: string
}

export type ProductRequest = {
  title: string
  description: string | null
  category: string
  images: string[]
}

export type ImageUploadResponse = {
  url: string
  fileName: string
  size: number
}
