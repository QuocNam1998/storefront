import { describe, expect, it } from 'vitest'
import { checkCategory, checkPack, checkProduct, isChanged, parseSize, parseWhole, slugify, slugProblem, type PackForm, type ProductForm } from '@/lib/admin-forms'

describe('slugify (implement-admin-feature R8)', () => {
  it('writes a name in lowercase without accents, with a dash for each run of spaces and punctuation', () => {
    expect(slugify('Nước suối tinh khiết')).toBe('nuoc-suoi-tinh-khiet')
    expect(slugify('Snack & khoai tây chiên')).toBe('snack-khoai-tay-chien')
    expect(slugify('  Đồ đông lạnh!  ')).toBe('do-dong-lanh')
    expect(slugify('Gạo ST25')).toBe('gao-st25')
    expect(slugify('Cà phê & ca cao')).toBe('ca-phe-ca-cao')
  })
})

describe('slugProblem (implement-admin-feature R8)', () => {
  it('accepts lowercase a–z, digits and single dashes between them', () => {
    for (const slug of ['nuoc-suoi', 'gao-st25', 'tra', '7up']) expect(slugProblem(slug), slug).toBeUndefined()
  })

  it('refuses anything else, and an empty slug', () => {
    for (const slug of ['Nuoc Suoi!', 'nuoc--suoi', '-nuoc', 'nuoc-', 'nước', 'nuoc suoi', 'nuoc_suoi']) {
      expect(slugProblem(slug), slug).toBe('Đường dẫn chỉ gồm chữ thường a–z, số và dấu gạch ngang giữa chúng.')
    }
    expect(slugProblem(' ')).toBe('Vui lòng nhập đường dẫn.')
  })
})

describe('parseWhole', () => {
  it('reads whole numbers typed with dots or spaces between thousands', () => {
    expect(['9000', '9.000', '9 000', ' 1.500.000 ', '0', '-1'].map(parseWhole)).toEqual([9000, 9000, 9000, 1500000, 0, -1])
  })

  it('refuses decimals, misplaced separators and words', () => {
    expect(['9,5', '9.5', '9.00', '90.00', '', 'chín', '1e3'].map(parseWhole)).toEqual([null, null, null, null, null, null, null])
  })
})

describe('checkProduct (implement-admin-feature R7, R8)', () => {
  const FORM: ProductForm = { name: 'Trà ô long', slug: 'tra-o-long', subcategory: 'tra', description: '', origin: '', storage: '', brand: '', place: '25' }

  it('accepts a product with only its name, slug, subcategory and place', () => {
    expect(checkProduct(FORM)).toEqual({})
  })

  it('names every field at fault, in the order the form shows them', () => {
    const errors = checkProduct({ ...FORM, name: ' ', slug: 'Tra O Long', subcategory: '', place: '0' })
    expect(Object.entries(errors)).toEqual([
      ['name', 'Vui lòng nhập tên sản phẩm.'],
      ['slug', 'Đường dẫn chỉ gồm chữ thường a–z, số và dấu gạch ngang giữa chúng.'],
      ['subcategory', 'Vui lòng chọn danh mục con.'],
      ['place', 'Thứ tự là một số nguyên từ 1 trở lên.'],
    ])
    expect(checkProduct({ ...FORM, place: '' })).toEqual({ place: 'Thứ tự là một số nguyên từ 1 trở lên.' })
  })
})

describe('parseSize', () => {
  it('reads a size typed with a comma or a dot, and refuses anything else', () => {
    expect(['1500', '1,5', '1.5', ' 0,25 ', '0'].map(parseSize)).toEqual([1500, 1.5, 1.5, 0.25, 0])
    expect(['', 'abc', '-1', '1,5,0', '1 500'].map(parseSize)).toEqual([null, null, null, null, null])
  })
})

describe('checkPack (implement-admin-feature R10, R11)', () => {
  const PACK: PackForm = { label: 'Chai 1,5 lít', size: '1500', unit: 'ml', itemName: '', price: '9.000', dealPrice: '', stock: '20', sku: 'NS-1500', barcode: '', forSale: true }
  const PRICE = 'Giá là số đồng nguyên lớn hơn 0.'

  it('accepts a pack with its required fields, prices and stock typed as 9.000 or 9 000, and a size of 1,5', () => {
    expect(checkPack(PACK)).toEqual({})
    expect(checkPack({ ...PACK, price: '9 000', dealPrice: '8 500', stock: '0', size: '1,5', unit: 'item', itemName: '' })).toEqual({})
  })

  it('refuses a price that isn’t a whole number of đồng above 0', () => {
    for (const price of ['0', '1.5', 'abc', '', '-5000']) expect(checkPack({ ...PACK, price }), price).toEqual({ price: PRICE })
  })

  it('refuses a deal price that isn’t a whole number above 0 and below the price', () => {
    expect(checkPack({ ...PACK, dealPrice: '9.000' })).toEqual({ dealPrice: 'Giá khuyến mãi phải thấp hơn giá.' })
    expect(checkPack({ ...PACK, dealPrice: '10.000' })).toEqual({ dealPrice: 'Giá khuyến mãi phải thấp hơn giá.' })
    for (const dealPrice of ['0', '4,5', 'abc']) expect(checkPack({ ...PACK, dealPrice }), dealPrice).toEqual({ dealPrice: PRICE })
  })

  it('refuses stock below 0 or not whole, and a size of 0 or not a number', () => {
    for (const stock of ['-1', '2,5', '']) expect(checkPack({ ...PACK, stock }), stock).toEqual({ stock: 'Tồn kho là số nguyên từ 0 trở lên.' })
    for (const size of ['0', 'abc', '']) expect(checkPack({ ...PACK, size }), size).toEqual({ size: 'Kích cỡ là một số lớn hơn 0.' })
  })

  it('names every required field left empty, in the order the form shows them', () => {
    const errors = checkPack({ ...PACK, label: ' ', size: '', unit: '', price: '', stock: '', sku: ' ' })
    expect(Object.entries(errors)).toEqual([
      ['label', 'Vui lòng nhập tên gói.'],
      ['size', 'Kích cỡ là một số lớn hơn 0.'],
      ['unit', 'Vui lòng chọn đơn vị.'],
      ['price', PRICE],
      ['stock', 'Tồn kho là số nguyên từ 0 trở lên.'],
      ['sku', 'Vui lòng nhập mã SKU.'],
    ])
    expect(checkPack({ ...PACK, unit: 'kg' })).toEqual({ unit: 'Vui lòng chọn đơn vị.' })
  })
})

describe('checkCategory (implement-admin-feature R21)', () => {
  it('needs a name and a slug that follows the rule, and leaves the parent to the database', () => {
    expect(checkCategory({ name: 'Cà phê', slug: 'ca-phe', parent: '' })).toEqual({})
    expect(checkCategory({ name: ' ', slug: 'Ca Phe', parent: 'anything' })).toEqual({
      name: 'Vui lòng nhập tên danh mục.',
      slug: 'Đường dẫn chỉ gồm chữ thường a–z, số và dấu gạch ngang giữa chúng.',
    })
  })
})

describe('isChanged (unsaved-product-notice R2)', () => {
  const saved = { label: 'Chai 500 ml', forSale: true }

  it('sees any field that differs from the last save, and none once it is put back', () => {
    expect(isChanged({ ...saved, label: 'Chai' }, saved)).toBe(true)
    expect(isChanged({ ...saved, forSale: false }, saved)).toBe(true)
    expect(isChanged({ ...saved }, saved)).toBe(false)
  })
})
