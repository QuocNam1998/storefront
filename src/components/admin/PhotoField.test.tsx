import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PhotoField, type PhotoChoice } from '@/components/admin/PhotoField'

const PRODUCT = { name: 'Nước suối', categorySlug: 'nuoc-uong', subcategorySlug: 'nuoc-suoi' }
const JPEG = new File(['ảnh'], 'anh.jpg', { type: 'image/jpeg' })
const decode = vi.fn<() => Promise<void>>()

// jsdom can't open or draw images, so these stand in. The browser tests use real photos.
beforeEach(() => {
  decode.mockResolvedValue()
  HTMLImageElement.prototype.decode = decode
  URL.createObjectURL = () => 'blob:http://localhost/anh'
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: () => {}, drawImage: () => {} } as unknown as RenderingContext)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['nhỏ'])))
})
afterEach(() => {
  vi.restoreAllMocks()
})

/** The section as the product form holds it, starting with this saved photo or none. */
function Section({ image = null }: { image?: string | null }) {
  const [photo, setPhoto] = useState<PhotoChoice>({ send: 'keep', image })
  return <PhotoField product={PRODUCT} photo={photo} saved={image !== null} onChange={setPhoto} />
}

const button = (name: string) => screen.queryByRole('button', { name })
const status = () => screen.getByRole('status').textContent
const picker = (container: HTMLElement) => container.querySelector('input[type="file"]') as HTMLInputElement
const pick = (container: HTMLElement, ...files: File[]) => fireEvent.change(picker(container), { target: { files } })

describe('PhotoField (admin-image-feature R1 to R5, R15, R16)', () => {
  it('shows the category’s placeholder and only Chọn ảnh when there’s no photo', () => {
    const { container } = render(<Section />)
    expect(screen.getByRole('group', { name: 'Ảnh sản phẩm (không bắt buộc)' })).toBeTruthy()
    expect(container.querySelector('.bg-tint-drinks')).not.toBeNull()
    expect(button('Chọn ảnh')).not.toBeNull()
    expect(button('Đổi ảnh')).toBeNull()
    expect(button('Xóa ảnh')).toBeNull()
    expect(picker(container).accept).toBe('image/jpeg,image/png,image/webp')
  })

  it('shows the saved photo with Đổi ảnh and Xóa ảnh, which stay when it fails to load', () => {
    render(<Section image="/photos/cu.webp" />)
    expect(screen.getByRole('img').getAttribute('src')).toBe('/photos/cu.webp')
    fireEvent.error(screen.getByRole('img'))
    expect(screen.queryByRole('img')).toBeNull()
    expect(button('Đổi ảnh')).not.toBeNull()
    expect(button('Xóa ảnh')).not.toBeNull()
  })

  it('shows a chosen photo with its note, and closing the picker without choosing changes nothing', async () => {
    const { container } = render(<Section />)
    pick(container, JPEG)
    expect((await screen.findByRole('img')).getAttribute('src')).toBe('blob:http://localhost/anh')
    expect(status()).toBe('Ảnh mới, chưa lưu.')
    pick(container)
    expect(screen.queryByRole('img')).not.toBeNull()
    expect(status()).toBe('Ảnh mới, chưa lưu.')
  })

  it('removes a saved photo with a note and moves focus to Chọn ảnh', () => {
    render(<Section image="/photos/cu.webp" />)
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh' }))
    expect(screen.queryByRole('img')).toBeNull()
    expect(status()).toBe('Ảnh sẽ bị xóa khi lưu.')
    expect(document.activeElement).toBe(button('Chọn ảnh'))
  })

  it('removes a photo that was never saved without a note', async () => {
    const { container } = render(<Section />)
    pick(container, JPEG)
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa ảnh' }))
    expect(screen.queryByRole('img')).toBeNull()
    expect(status()).toBe('')
  })

  it('refuses another type, a file over 10 MB and one that isn’t an image, until a good one is chosen', async () => {
    const { container } = render(<Section image="/photos/cu.webp" />)
    pick(container, new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }))
    expect(status()).toBe('Chỉ nhận ảnh JPEG, PNG hoặc WebP.')
    pick(container, new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'to.jpg', { type: 'image/jpeg' }))
    expect(status()).toBe('Ảnh lớn hơn 10 MB. Vui lòng chọn ảnh nhỏ hơn.')
    decode.mockRejectedValueOnce(new Error('Not an image'))
    pick(container, JPEG)
    await screen.findByText('Không đọc được ảnh này. Vui lòng chọn ảnh khác.')
    expect(screen.getByRole('img').getAttribute('src')).toBe('/photos/cu.webp')
    pick(container, JPEG)
    await screen.findByText('Ảnh mới, chưa lưu.')
    expect(status()).toBe('Ảnh mới, chưa lưu.')
  })
})
