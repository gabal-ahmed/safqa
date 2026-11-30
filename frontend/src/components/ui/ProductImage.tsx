import { useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { resolveAssetUrl } from '../../api/client'

type ProductImageProps = {
  src?: string | null
  alt?: string
  aspectRatio?: string | number
  className?: string
  framed?: boolean
  radius?: 'card' | 'thumb' | 'control' | 'none'
}

const radiusClasses = {
  card: 'rounded-card',
  thumb: 'rounded-xl',
  control: 'rounded-control',
  none: 'rounded-none',
} as const

export function ProductImage({
  src,
  alt = '',
  aspectRatio = '4 / 3',
  className = '',
  framed = true,
  radius = 'card',
}: ProductImageProps) {
  const [imageState, setImageState] = useState({ src, loaded: false, failed: false })
  const resolvedSrc = resolveAssetUrl(src)
  const isCurrentSource = imageState.src === src
  const loaded = isCurrentSource && imageState.loaded
  const failed = isCurrentSource && imageState.failed
  const showImage = Boolean(resolvedSrc) && !failed

  return (
    <div
      className={`relative overflow-hidden bg-surface-2 ${radiusClasses[radius]} ${framed ? 'border border-border' : ''} ${className}`}
      style={{ aspectRatio }}
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          onLoad={() => setImageState({ src, loaded: true, failed: false })}
          onError={() => setImageState({ src, loaded: false, failed: true })}
          className={`h-full w-full object-cover transition-opacity duration-150 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      ) : (
        <div className="product-image-placeholder flex h-full w-full items-center justify-center">
          <ImageIcon aria-hidden="true" className="text-text-faint" size={20} strokeWidth={1.75} />
        </div>
      )}
    </div>
  )
}
