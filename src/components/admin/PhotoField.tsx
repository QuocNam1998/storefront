'use client'

import { useRef, useState, type ChangeEvent } from 'react'
import { ProductImage } from '@/components/ProductImage'
import { Button } from '@/components/ui/button'
import type { Photo } from '@/lib/admin-forms'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const SIZE_LIMIT = 10 * 1024 * 1024
/** The longest side sent, in pixels: sharp at the product page's image size (admin-image-feature R12). */
const MAX_SIDE = 1000

/** What the next save does with the photo, and the address of the image the form shows meanwhile. */
export interface PhotoChoice {
  send: Photo
  image: string | null
}

/** The photo's center square, upright, at most 1000 px a side, as a JPEG small enough to send. Fails when the file isn't an image. */
async function shrink(file: File): Promise<Blob> {
  const address = URL.createObjectURL(file)
  try {
    const photo = new Image()
    photo.src = address
    await photo.decode()
    const square = Math.min(photo.naturalWidth, photo.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.min(square, MAX_SIDE)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No canvas to draw on')
    // JPEG has no transparency, and see-through parts would otherwise turn black.
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(photo, (photo.naturalWidth - square) / 2, (photo.naturalHeight - square) / 2, square, square, 0, 0, canvas.width, canvas.height)
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85))
    if (!small) throw new Error('The photo could not be made smaller')
    return small
  } finally {
    URL.revokeObjectURL(address)
  }
}

function noteFor(send: Photo, saved: boolean): string {
  if (send instanceof Blob) return 'Ảnh mới, chưa lưu.'
  return send === 'remove' && saved ? 'Ảnh sẽ bị xóa khi lưu.' : ''
}

interface Props {
  /** What the placeholder and the photo's description need. */
  product: { name: string; categorySlug: string; subcategorySlug: string }
  photo: PhotoChoice
  /** Whether the store has a photo for the product now. */
  saved: boolean
  onChange: (photo: PhotoChoice) => void
}

/** The product's photo as the store shows it, with controls to choose, replace and remove it. Nothing changes until the form is saved (admin-image-feature R1 to R5). */
export function PhotoField({ product, photo, saved, onChange }: Props) {
  const picker = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const [problem, setProblem] = useState('')
  const note = noteFor(photo.send, saved)

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // Forget the choice, so choosing the same file again counts as a new one.
    e.target.value = ''
    if (!file) return
    if (!TYPES.includes(file.type)) return setProblem('Chỉ nhận ảnh JPEG, PNG hoặc WebP.')
    if (file.size > SIZE_LIMIT) return setProblem('Ảnh lớn hơn 10 MB. Vui lòng chọn ảnh nhỏ hơn.')
    const small = await shrink(file).catch(() => null)
    if (!small) return setProblem('Không đọc được ảnh này. Vui lòng chọn ảnh khác.')
    setProblem('')
    onChange({ send: small, image: URL.createObjectURL(small) })
  }

  const remove = () => {
    setProblem('')
    onChange({ send: 'remove', image: null })
    // This button is about to go away, and focus would be lost with it.
    chooseButton.current?.focus()
  }

  return (
    <div role="group" aria-labelledby="photo-label">
      <p id="photo-label" className="text-sm leading-none font-medium">
        Ảnh sản phẩm (không bắt buộc)
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-4">
        <div className="w-40 shrink-0">
          <ProductImage product={{ ...product, image: photo.image }} />
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={picker} type="file" accept={TYPES.join(',')} onChange={choose} className="hidden" />
          <Button ref={chooseButton} type="button" variant="outline" size="lg" onClick={() => picker.current?.click()}>
            {photo.image ? 'Đổi ảnh' : 'Chọn ảnh'}
          </Button>
          {photo.image && (
            <Button type="button" variant="outline" size="lg" onClick={remove}>
              Xóa ảnh
            </Button>
          )}
        </div>
      </div>
      {/* Always in the page, so screen readers announce each note and message as it appears. */}
      <div role="status" className="mt-1.5 text-sm font-medium">
        {note && <p>{note}</p>}
        {problem && <p className="text-sea-deep">{problem}</p>}
      </div>
    </div>
  )
}
