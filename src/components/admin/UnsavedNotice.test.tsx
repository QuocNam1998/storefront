import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, describe, it, vi } from 'vitest'
import { UnsavedNotice } from '@/components/admin/UnsavedNotice'

/** A page with a link, a link to a place on it, a control that leaves and one that doesn't. `went` hears each press that gets through. */
function setUp(unsaved = true) {
  const went = vi.fn<(name: string) => void>()
  const press = (name: string) => (e: React.MouseEvent) => {
    e.preventDefault()
    went(name)
  }
  render(
    <>
      <a href="/" onClick={press('link')}>
        <span>Cửa hàng</span>
      </a>
      <a href="#main" onClick={press('skip')}>
        Bỏ qua
      </a>
      <button type="button" data-leaves onClick={press('leaves')}>
        Đăng xuất
      </button>
      <button type="button" onClick={press('stays')}>
        Lưu
      </button>
      <UnsavedNotice unsaved={unsaved} />
    </>,
  )
  return went
}

const notice = () => screen.queryByRole('alertdialog', { name: 'Bạn chưa lưu thay đổi' })
const button = (name: string) => screen.getByRole('button', { name })

/** Whether the browser would ask before unloading the page. */
function browserAsks() {
  const event = createEvent('beforeunload', window, { cancelable: true })
  fireEvent(window, event)
  return event.defaultPrevented
}

describe('UnsavedNotice (unsaved-product-notice R3 to R6)', () => {
  it('opens instead of following a link or a control that leaves, with focus on Ở lại', async () => {
    const went = setUp()
    fireEvent.click(screen.getByText('Cửa hàng'))
    expect(notice()).not.toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(button('Ở lại')))
    fireEvent.click(button('Ở lại'))
    fireEvent.click(button('Đăng xuất'))
    expect(notice()).not.toBeNull()
    expect(went).not.toHaveBeenCalled()
  })

  it('closes with Ở lại or Esc, gives focus back to what was pressed, and asks again next time', async () => {
    const went = setUp()
    const link = screen.getByRole('link', { name: 'Cửa hàng' })
    const ways = [() => fireEvent.click(button('Ở lại')), () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })]
    for (const close of ways) {
      fireEvent.click(link)
      expect(notice()).not.toBeNull()
      close()
      expect(notice()).toBeNull()
      await waitFor(() => expect(document.activeElement).toBe(link))
    }
    expect(went).not.toHaveBeenCalled()
  })

  it('presses the same control once on Rời đi, and the browser doesn’t ask as well', () => {
    const went = setUp()
    expect(browserAsks()).toBe(true)
    fireEvent.click(button('Đăng xuất'))
    fireEvent.click(button('Rời đi'))
    expect(went.mock.calls).toEqual([['leaves']])
    expect(browserAsks()).toBe(false)
  })

  it('lets through a new tab, a link to a place on the page, and controls that stay', () => {
    const went = setUp()
    for (const key of ['ctrlKey', 'metaKey', 'shiftKey']) fireEvent.click(screen.getByText('Cửa hàng'), { [key]: true })
    fireEvent.click(screen.getByText('Bỏ qua'))
    fireEvent.click(button('Lưu'))
    expect(went.mock.calls.flat()).toEqual(['link', 'link', 'link', 'skip', 'stays'])
    expect(notice()).toBeNull()
  })

  it('asks nothing when nothing is unsaved', () => {
    const went = setUp(false)
    fireEvent.click(screen.getByText('Cửa hàng'))
    expect(went).toHaveBeenCalledOnce()
    expect(notice()).toBeNull()
    expect(browserAsks()).toBe(false)
  })
})
