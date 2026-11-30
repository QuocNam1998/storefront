import { describe, expect, it } from 'vitest'
import { EMPTY, problemText, validate } from '@/lib/checkout'

describe('validate', () => {
  it('names every required field of an empty form, and nothing for a filled one', () => {
    expect(Object.keys(validate(EMPTY))).toEqual(['name', 'phone', 'street', 'ward', 'province'])
    const filled = { ...EMPTY, name: 'Lan', phone: '0901234567', street: '12 Lê Lợi', ward: 'Bến Nghé', province: 'Đà Nẵng' }
    expect(validate(filled)).toEqual({})
  })

  it('asks for the province name only when Khác is chosen', () => {
    const other = { ...EMPTY, name: 'Lan', phone: '+84901234567', street: '12 Lê Lợi', ward: 'Bến Nghé', province: 'Khác' }
    expect(validate(other)).toEqual({ otherProvince: 'Vui lòng nhập tên tỉnh/thành phố.' })
    expect(validate({ ...other, otherProvince: 'Huế' })).toEqual({})
  })
})

describe('problemText', () => {
  const line = { name: 'Nước suối tinh khiết', label: 'Thùng 24 chai' }

  it('says how many are left (R7), that a pack is no longer sold (R25) and a new price (R29)', () => {
    expect(problemText({ kind: 'short', ...line, left: 2 })).toBe('Nước suối tinh khiết – Thùng 24 chai: chỉ còn 2')
    expect(problemText({ kind: 'gone', ...line })).toBe('Nước suối tinh khiết – Thùng 24 chai: không còn bán')
    expect(problemText({ kind: 'price', ...line, price: 115000, was: 99000 })).toMatch(
      /^Nước suối tinh khiết – Thùng 24 chai: giá mới 115\.000\s₫ \(trước đây 99\.000\s₫\)$/,
    )
  })
})
