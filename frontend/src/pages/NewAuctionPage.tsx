import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { getErrorMessage } from '../api/client'
import { auctionsApi } from '../api/endpoints/auctions'
import { productsApi } from '../api/endpoints/products'
import { queryKeys } from '../api/queryKeys'
import { Alert } from '../components/Alert'
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  ProductImage,
  Select,
  Skeleton,
  Textarea,
} from '../components/ui'
import { categoryLabel, fallbackCategories } from '../lib/categories'

const PRODUCT_PAGE_SIZE = 50

function toLocalInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function toBackendDateTime(value: string): string {
  return value.length === 16 ? `${value}:00` : value
}

export function NewAuctionPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null)
  const [startingPrice, setStartingPrice] = useState('1000')
  const [minBidIncrement, setMinBidIncrement] = useState('100')
  const [depositAmount, setDepositAmount] = useState('')
  const [startTime, setStartTime] = useState(() => toLocalInput(new Date(Date.now() + 10 * 60_000)))
  const [endTime, setEndTime] = useState(() => toLocalInput(new Date(Date.now() + 60 * 60_000)))
  const [formError, setFormError] = useState<string | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [productTitle, setProductTitle] = useState('')
  const [productCategory, setProductCategory] = useState('Electronics')
  const [productDescription, setProductDescription] = useState('')
  const [productImage, setProductImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [productError, setProductError] = useState<string | null>(null)

  const productsQuery = useQuery({
    queryKey: queryKeys.products.my({ page: 0, size: PRODUCT_PAGE_SIZE }),
    queryFn: () => productsApi.getMy({ page: 0, size: PRODUCT_PAGE_SIZE }),
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.products.categories,
    queryFn: productsApi.getCategories,
    staleTime: Infinity,
  })

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const categories = categoriesQuery.data ?? fallbackCategories
  const products = productsQuery.data?.content ?? []
  const effectiveProductId = selectedProductId ?? products[0]?.id ?? null

  const productMutation = useMutation({
    mutationFn: async () => {
      let images: string[] = []
      if (productImage) {
        const uploaded = await productsApi.uploadImage(productImage)
        images = [uploaded.url]
      }
      return productsApi.create({
        title: productTitle.trim(),
        description: productDescription.trim() || null,
        category: productCategory,
        images,
      })
    },
    onSuccess: async (product) => {
      setSelectedProductId(product.id)
      setDialogOpen(false)
      setProductTitle('')
      setProductDescription('')
      setProductImage(null)
      setPreviewUrl(null)
      setProductError(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.myPrefix })
    },
    onError: (error) => setProductError(getErrorMessage(error)),
  })

  const auctionMutation = useMutation({
    mutationFn: () =>
      auctionsApi.create({
        productId: Number(effectiveProductId),
        startingPrice: Number(startingPrice),
        minBidIncrement: Number(minBidIncrement),
        depositAmount: depositAmount.trim() === '' ? null : Number(depositAmount),
        startTime: toBackendDateTime(startTime),
        endTime: toBackendDateTime(endTime),
      }),
    onSuccess: async (auction) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.activePrefix }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auctions.myPrefix }),
      ])
      navigate(`/auctions/${auction.id}`)
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  })

  const handleProductSubmit = () => {
    setProductError(null)
    if (productTitle.trim().length < 3) {
      setProductError('عنوان المنتج يجب أن يكون 3 أحرف على الأقل')
      return
    }
    if (!productImage) {
      setProductError('يرجى اختيار صورة للمنتج')
      return
    }
    productMutation.mutate()
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    if (!effectiveProductId) {
      setFormError('يرجى اختيار منتج أو إضافة منتج جديد')
      return
    }
    if (Number(startingPrice) < 1 || Number(minBidIncrement) < 1) {
      setFormError('السعر الابتدائي والزيادة الدنيا يجب أن يكونا أكبر من صفر')
      return
    }
    if (depositAmount.trim() !== '' && Number(depositAmount) < 0) {
      setFormError('مبلغ التأمين لا يمكن أن يكون سالباً')
      return
    }
    const startMs = new Date(startTime).getTime()
    const endMs = new Date(endTime).getTime()
    if (!Number.isFinite(startMs) || startMs <= Date.now()) {
      setFormError('وقت البداية يجب أن يكون في المستقبل')
      return
    }
    if (!Number.isFinite(endMs) || endMs <= startMs) {
      setFormError('وقت النهاية يجب أن يكون بعد وقت البداية')
      return
    }

    auctionMutation.mutate()
  }

  return (
    <section className="mx-auto max-w-4xl">
      <nav aria-label="مسار التنقل" className="mb-5 flex gap-2 text-small text-text-muted">
        <Link to="/my-auctions" className="font-medium text-accent hover:text-accent-hover">
          مزاداتي
        </Link>
        <span aria-hidden="true">‹</span>
        <span>إنشاء مزاد جديد</span>
      </nav>

      <div className="mb-7">
        <h1 className="text-h1 font-bold text-text">إنشاء مزاد جديد</h1>
        <p className="mt-1 text-small text-text-muted">
          اختر منتجاً تملكه، ثم حدد الأسعار وموعدي البداية والنهاية.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5" data-testid="new-auction-form">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-h2 font-bold text-text">المنتج</h2>
            <Button
              size="sm"
              variant="secondary"
              data-testid="open-product-dialog"
              onClick={() => {
                setProductError(null)
                setDialogOpen(true)
              }}
            >
              <Plus aria-hidden="true" size={16} strokeWidth={1.75} />
              منتج جديد
            </Button>
          </div>

          {productsQuery.isPending ? (
            <Skeleton className="mt-4 h-11" />
          ) : productsQuery.isError ? (
            <div className="mt-4">
              <ErrorState
                title="تعذر تحميل منتجاتك"
                description={getErrorMessage(productsQuery.error)}
                onRetry={() => void productsQuery.refetch()}
              />
            </div>
          ) : products.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="لا تملك منتجات بعد"
                description="أضف منتجاً مع صورة قبل إنشاء المزاد."
                action={
                  <Button data-testid="open-product-dialog" onClick={() => setDialogOpen(true)}>
                    إضافة منتج
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="mt-4">
              <Select
                label="اختر المنتج"
                data-testid="product-select"
                value={effectiveProductId ?? ''}
                onChange={(event) => setSelectedProductId(Number(event.target.value))}
              >
                <option value="">— اختر منتجاً —</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.title} ({categoryLabel(product.category)})
                  </option>
                ))}
              </Select>
              {effectiveProductId && (
                <div className="mt-3 flex items-center gap-3">
                  <ProductImage
                    src={
                      products.find((product) => product.id === effectiveProductId)?.images?.[0]
                    }
                    alt="صورة المنتج المختار"
                    className="!h-16 !w-20"
                    radius="thumb"
                  />
                  <p className="text-caption text-text-muted">
                    يمكنك إضافة منتجات إضافية من نافذة «منتج جديد».
                  </p>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-h2 font-bold text-text">تفاصيل المزاد</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Input
              label="السعر الابتدائي"
              type="number"
              min="1"
              step="any"
              dir="ltr"
              required
              data-testid="starting-price"
              value={startingPrice}
              onChange={(event) => setStartingPrice(event.target.value)}
            />
            <Input
              label="الحد الأدنى للزيادة"
              type="number"
              min="1"
              step="any"
              dir="ltr"
              required
              data-testid="min-increment"
              value={minBidIncrement}
              onChange={(event) => setMinBidIncrement(event.target.value)}
            />
            <Input
              label="مبلغ التأمين (اختياري)"
              type="number"
              min="0"
              step="any"
              dir="ltr"
              data-testid="deposit-amount"
              hint="اتركه فارغاً لاستخدام النسبة الافتراضية."
              value={depositAmount}
              onChange={(event) => setDepositAmount(event.target.value)}
            />
            <div className="hidden sm:block" />
            <Input
              label="وقت البداية"
              type="datetime-local"
              dir="ltr"
              required
              data-testid="start-time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
            />
            <Input
              label="وقت النهاية"
              type="datetime-local"
              dir="ltr"
              required
              data-testid="end-time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
            />
          </div>

          {formError && (
            <div className="mt-4" role="alert">
              <Alert>{formError}</Alert>
            </div>
          )}

          <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link to="/my-auctions" className="w-full sm:w-auto">
              <Button as="span" variant="secondary" className="w-full sm:w-auto">
                إلغاء
              </Button>
            </Link>
            <Button
              type="submit"
              loading={auctionMutation.isPending}
              disabled={products.length === 0}
              data-testid="submit-auction"
              className="w-full sm:w-auto"
            >
              إنشاء المزاد
            </Button>
          </div>
        </Card>
      </form>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="إضافة منتج جديد"
        description="ارفع صورة حقيقية للمنتج، وستظهر في بطاقة المزاد وصفحته."
      >
        <div className="space-y-4" data-testid="product-dialog">
          <Input
            label="عنوان المنتج"
            data-testid="product-title"
            value={productTitle}
            onChange={(event) => setProductTitle(event.target.value)}
          />
          <Select
            label="الفئة"
            data-testid="product-category"
            value={productCategory}
            onChange={(event) => setProductCategory(event.target.value)}
          >
            {categories.map((item) => (
              <option key={item} value={item}>
                {categoryLabel(item)}
              </option>
            ))}
          </Select>
          <Textarea
            label="الوصف"
            data-testid="product-description"
            value={productDescription}
            onChange={(event) => setProductDescription(event.target.value)}
          />
          <div>
            <Input
              label="صورة المنتج"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              data-testid="product-image"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null
                setProductImage(file)
                setPreviewUrl(file ? URL.createObjectURL(file) : null)
              }}
            />
            {previewUrl && (
              <ProductImage
                src={previewUrl}
                alt="معاينة صورة المنتج"
                aspectRatio="16 / 9"
                className="mt-3"
                radius="thumb"
              />
            )}
          </div>

          {productError && <Alert>{productError}</Alert>}

          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              إلغاء
            </Button>
            <Button
              onClick={handleProductSubmit}
              loading={productMutation.isPending}
              data-testid="submit-product"
            >
              حفظ المنتج
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  )
}
