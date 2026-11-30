/** Spring Data's Page JSON. We only rely on the stable top-level fields. */
export type Page<T> = {
  content: T[]
  empty: boolean
  first: boolean
  last: boolean
  number: number
  numberOfElements: number
  size: number
  totalElements: number
  totalPages: number
  sort?: unknown
  pageable?: unknown
}

export type ApiErrorResponse = {
  timestamp?: string
  status: number
  error: string
  message?: string
  validationErrors?: Record<string, string>
}
