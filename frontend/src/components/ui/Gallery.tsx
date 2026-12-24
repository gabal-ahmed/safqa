import { useState } from 'react'
import { ProductImage } from './ProductImage'

export function Gallery({
  images = [],
  alt = '',
  className = '',
}: {
  images?: string[]
  alt?: string
  className?: string
}) {
  const visible = images.slice(0, 6)
  const [selected, setSelected] = useState(0)

  if (visible.length === 0) {
    return <ProductImage alt={alt} className={className} />
  }

  return (
    <div className={`space-y-3 ${className}`}>
      <ProductImage src={visible[selected]} alt={alt} aspectRatio="4 / 3" />
      <div className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {visible.map((image, index) => (
          <button
            key={`${image}-${index}`}
            type="button"
            onClick={() => setSelected(index)}
            aria-label={`عرض الصورة ${index + 1}`}
            aria-pressed={selected === index}
            className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border transition-colors duration-150 sm:h-[84px] sm:w-[112px] ${
              selected === index ? 'border-accent' : 'border-border hover:border-border-strong'
            }`}
          >
            <ProductImage
              src={image}
              alt=""
              aspectRatio="auto"
              framed={false}
              radius="none"
              className="h-full w-full"
            />
          </button>
        ))}
      </div>
    </div>
  )
}
