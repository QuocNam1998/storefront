// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { put } from '@vercel/blob'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PackForm, ProductForm } from '@/lib/admin-forms'
import { getCatalog, sql } from '@/lib/db'
import {
  getPackForAdmin,
  getProductForAdmin,
  listPacks,
  listProducts,
  newProductPlace,
  orderPacks,
  savePack,
  saveProduct,
  setProductHidden,
} from '@/lib/products'

vi.mock('next/server', () => ({ connection: async () => {} }))
// Stands in for the photo store, so no test uploads anything.
vi.mock('@vercel/blob', () => ({ put: vi.fn(async (name: string) => ({ url: `https://photos.example.com/${name}` })) }))

type Row = Record<string, string | number | boolean | null>
let starting: Row[] = []
let startingPacks: Row[] = []

beforeAll(async () => {
  starting = [...(await sql<Row[]>`select * from products order by id`)]
  startingPacks = [...(await sql<Row[]>`select * from product_variants order by id`)]
})
// Every test here changes products or packs, so each puts back the starting ones and removes any it added.
afterEach(async () => {
  await sql`delete from products where id > 24`
  await sql`delete from product_variants where id > 32`
  for (const row of starting) await sql`update products set ${sql(row)} where id = ${row.id}`
  for (const row of startingPacks) await sql`update product_variants set ${sql(row)} where id = ${row.id}`
})
afterAll(() => sql.end())

const NUOC_SUOI = 9
const FORM: ProductForm = { name: 'Trà ô long', slug: 'tra-o-long', subcategory: 'tra', description: 'Trà ô long đóng chai.', origin: 'Việt Nam', storage: '', brand: '', place: '25' }

const order = async () => (await sql<{ id: number }[]>`select id from products order by position, id`).map((p) => p.id)
const positions = async () => (await sql<{ position: number }[]>`select position from products order by position, id`).map((p) => p.position)

describe('listProducts (implement-admin-feature R6)', () => {
  it('lists all 24 in popularity order, each with its subcategory, pack count and stock across its packs', async () => {
    const products = await listProducts()
    expect(products).toHaveLength(24)
    expect(products.map((p) => p.id)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1))
    expect(products[NUOC_SUOI - 1]).toEqual({
      id: NUOC_SUOI,
      name: 'Nước suối tinh khiết',
      subcategory: 'Nước suối',
      subcategorySlug: 'nuoc-suoi',
      categorySlug: 'nuoc-uong',
      packs: 3,
      stock: 300,
      hidden: false,
      forSale: true,
    })
  })

  it('keeps a hidden product, marked, and marks a product with no pack for sale as not for sale', async () => {
    await setProductHidden(22, true)
    await sql`update product_variants set is_active = false where product_id = 21`
    const products = await listProducts()
    expect(products).toHaveLength(24)
    expect(products.find((p) => p.id === 22)).toMatchObject({ name: 'Dầu gội', hidden: true, forSale: false })
    expect(products.find((p) => p.id === 21)).toMatchObject({ name: 'Kem đánh răng', hidden: false, forSale: false, packs: 1 })
  })
})

describe('getProductForAdmin', () => {
  it('gives a product as its form shows it, with its place in the order, and null for no such product', async () => {
    expect(await getProductForAdmin(NUOC_SUOI)).toEqual({
      id: NUOC_SUOI,
      hidden: false,
      image: null,
      form: {
        name: 'Nước suối tinh khiết',
        slug: 'nuoc-suoi-tinh-khiet',
        subcategory: 'nuoc-suoi',
        description: 'Nước uống tinh khiết đóng chai, lọc nhiều lớp.',
        origin: '',
        storage: '',
        brand: '',
        place: '9',
      },
    })
    expect(await getProductForAdmin(999999)).toBeNull()
  })
})

describe('saveProduct (implement-admin-feature R7, R8, R9, R13, R22)', () => {
  it('adds a product last by default, and the store lists it once it has a pack', async () => {
    expect(await newProductPlace()).toBe(25)
    const result = await saveProduct(null, FORM)
    if (!('id' in result)) throw new Error(JSON.stringify(result))
    expect(await getProductForAdmin(result.id)).toEqual({ id: result.id, hidden: false, image: null, form: FORM })
    expect(await positions()).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
    await sql`insert into product_variants (product_id, sku, pack_size, pack_unit, label, price, stock, position)
      values (${result.id}, 'TOL-450', 450, 'ml', 'Chai 450 ml', 12000, 10, 1)`
    expect((await getCatalog()).products.map((p) => p.slug)).toContain('tra-o-long')
  })

  it('saves every field of an existing product, trimmed, and an empty brand as none', async () => {
    const form = { ...FORM, name: ' Nước suối ', slug: 'nuoc-suoi', subcategory: 'nuoc-suoi', description: 'Mới.', storage: 'Nơi khô ráo', brand: ' ', place: '9' }
    expect(await saveProduct(NUOC_SUOI, form)).toEqual({ id: NUOC_SUOI })
    expect((await getProductForAdmin(NUOC_SUOI))?.form).toEqual({ ...form, name: 'Nước suối', brand: '' })
    const [row] = await sql`select brand from products where id = ${NUOC_SUOI}`
    expect(row.brand).toBeNull()
  })

  it('moves a product to its new place and renumbers the rest 1 to 24', async () => {
    await saveProduct(NUOC_SUOI, { ...FORM, slug: 'nuoc-suoi-tinh-khiet', subcategory: 'nuoc-suoi', place: '1' })
    expect((await order()).slice(0, 3)).toEqual([NUOC_SUOI, 1, 2])
    await saveProduct(NUOC_SUOI, { ...FORM, slug: 'nuoc-suoi-tinh-khiet', subcategory: 'nuoc-suoi', place: '99' })
    expect((await order()).at(-1)).toBe(NUOC_SUOI)
    expect(await positions()).toEqual(Array.from({ length: 24 }, (_, i) => i + 1))
  })

  it('refuses a broken form, a slug another product has, and a store category in place of a subcategory, changing nothing', async () => {
    const before = await sql`select * from products order by id`
    expect(await saveProduct(NUOC_SUOI, { ...FORM, name: '' })).toEqual({ errors: { name: 'Vui lòng nhập tên sản phẩm.' } })
    expect(await saveProduct(NUOC_SUOI, { ...FORM, slug: 'dau-goi' })).toEqual({ errors: { slug: 'Đường dẫn này đã có sản phẩm khác dùng.' } })
    expect(await saveProduct(null, { ...FORM, slug: 'dau-goi' })).toEqual({ errors: { slug: 'Đường dẫn này đã có sản phẩm khác dùng.' } })
    expect(await saveProduct(NUOC_SUOI, { ...FORM, subcategory: 'nuoc-uong' })).toEqual({ errors: { subcategory: 'Vui lòng chọn danh mục con.' } })
    expect(await sql`select * from products order by id`).toEqual(before)
  })
})

describe('saveProduct with a photo (admin-image-feature R6, R7, R8, R9, R11, R12, R13)', () => {
  const SAVED = 'https://photos.example.com/products/cu.webp'
  const NUOC_SUOI_FORM: ProductForm = { ...FORM, name: 'Nước suối', slug: 'nuoc-suoi-tinh-khiet', subcategory: 'nuoc-suoi', place: '9' }
  const image = async (id = NUOC_SUOI) => (await getProductForAdmin(id))?.image
  const blob = (file: Buffer) => new Blob([new Uint8Array(file)])
  const plain = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#2e7d32' } })
  /** The file last sent to the photo store. */
  const uploaded = () => vi.mocked(put).mock.lastCall?.[1] as Buffer

  beforeEach(async () => {
    vi.mocked(put).mockClear()
    await sql`update products set image_url = ${SAVED} where id = ${NUOC_SUOI}`
  })

  it('keeps the photo unless told otherwise, and removes it when asked, uploading nothing', async () => {
    await saveProduct(NUOC_SUOI, NUOC_SUOI_FORM)
    expect(await image()).toBe(SAVED)
    await setProductHidden(NUOC_SUOI, true)
    await setProductHidden(NUOC_SUOI, false)
    expect(await image()).toBe(SAVED)
    await saveProduct(NUOC_SUOI, NUOC_SUOI_FORM, 'remove')
    expect(await image()).toBeNull()
    expect(put).not.toHaveBeenCalled()
  })

  it('stores a new photo under a name made from its content, for a new product and an existing one', async () => {
    const photo = blob(await plain(400, 400).jpeg().toBuffer())
    expect(await saveProduct(NUOC_SUOI, NUOC_SUOI_FORM, photo)).toEqual({ id: NUOC_SUOI })
    const first = await image()
    expect(first).toMatch(/^https:\/\/photos\.example\.com\/products\/[0-9a-f]{64}\.webp$/)
    const added = await saveProduct(null, FORM, photo)
    if (!('id' in added)) throw new Error(JSON.stringify(added))
    expect(await image(added.id)).toBe(first)
    await saveProduct(NUOC_SUOI, NUOC_SUOI_FORM, blob(await plain(300, 300).png().toBuffer()))
    expect(await image()).not.toBe(first)
  })

  it('sends shoppers a detailed photo at 1000 px and 300 KB or less, with no location', async () => {
    const noise = sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 30 } } })
    const photo = await noise.jpeg({ quality: 85 }).withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 46/1 0/1' } }).toBuffer()
    expect((await sharp(photo).metadata()).exif).toBeDefined()
    await saveProduct(NUOC_SUOI, NUOC_SUOI_FORM, blob(photo))
    expect(uploaded().length).toBeLessThanOrEqual(300_000)
    const stored = await sharp(uploaded()).metadata()
    expect(stored).toMatchObject({ format: 'webp', width: 1000, height: 1000 })
    expect([stored.exif, stored.xmp, stored.iptc]).toEqual([undefined, undefined, undefined])
  })

  it('turns a photo stored sideways upright', async () => {
    await saveProduct(NUOC_SUOI, NUOC_SUOI_FORM, blob(await plain(200, 100).jpeg().withMetadata({ orientation: 6 }).toBuffer()))
    expect(await sharp(uploaded()).metadata()).toMatchObject({ width: 100, height: 200 })
  })

  it('refuses a PDF, an SVG and a cut-off JPEG before uploading, changing nothing', async () => {
    const before = await sql`select * from products order by id`
    const jpeg = await plain(400, 400).jpeg().toBuffer()
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')
    for (const file of [Buffer.from('%PDF-1.7\n%%EOF'), svg, jpeg.subarray(0, jpeg.length / 2)]) {
      await expect(saveProduct(NUOC_SUOI, NUOC_SUOI_FORM, blob(file))).rejects.toThrow()
    }
    expect(put).not.toHaveBeenCalled()
    expect(await sql`select * from products order by id`).toEqual(before)
  })

  it('changes nothing when the upload fails, and uploads nothing for a form with a problem', async () => {
    const before = await sql`select * from products order by id`
    const photo = blob(await plain(400, 400).jpeg().toBuffer())
    expect(await saveProduct(NUOC_SUOI, { ...NUOC_SUOI_FORM, name: '' }, photo)).toHaveProperty('errors.name')
    expect(put).not.toHaveBeenCalled()
    vi.mocked(put).mockRejectedValueOnce(new Error('The photo store is down'))
    await expect(saveProduct(NUOC_SUOI, NUOC_SUOI_FORM, photo)).rejects.toThrow('The photo store is down')
    expect(await sql`select * from products order by id`).toEqual(before)
  })
})

describe('setProductHidden (implement-admin-feature R17, R18)', () => {
  it('hides a product from the store and shows it again with everything as it was', async () => {
    const before = await getProductForAdmin(22)
    expect(await setProductHidden(22, true)).toBe(true)
    expect((await getCatalog()).products.map((p) => p.slug)).not.toContain('dau-goi')
    expect(await setProductHidden(22, false)).toBe(false)
    expect(await getProductForAdmin(22)).toEqual(before)
    expect((await getCatalog()).products.map((p) => p.slug)).toContain('dau-goi')
  })
})

// Nước suối tinh khiết's packs: Chai 500 ml, Lốc 6 chai and Thùng 24 chai, in that order.
const [CHAI, LOC, THUNG] = [11, 12, 13]
/** A pack of Nước suối tinh khiết as its form shows it. */
async function packForm(packId: number): Promise<PackForm> {
  const page = await getPackForAdmin(NUOC_SUOI, packId)
  if (!page) throw new Error(`No pack ${packId}`)
  return page.form
}

const PACK: PackForm = { label: 'Chai 1,5 lít', size: '1,5', unit: 'ml', itemName: 'chai', price: '9.000', dealPrice: '', stock: '20', sku: 'NS-1500', barcode: '8930000000015', forSale: true }

describe('listPacks and getPackForAdmin (implement-admin-feature R10, R19)', () => {
  it('lists a product’s packs in their order with prices and stock, those not for sale included', async () => {
    await sql`update product_variants set is_active = false where id = ${THUNG}`
    expect(await listPacks(NUOC_SUOI)).toEqual([
      { id: CHAI, label: 'Chai 500 ml', price: 5000, dealPrice: null, stock: 100, active: true },
      { id: LOC, label: 'Lốc 6 chai', price: 28000, dealPrice: null, stock: 100, active: true },
      { id: THUNG, label: 'Thùng 24 chai', price: 115000, dealPrice: 99000, stock: 100, active: false },
    ])
  })

  it('gives a pack as its form shows it, an empty form for a new pack, and null for a pack of another product', async () => {
    const product = { id: NUOC_SUOI, name: 'Nước suối tinh khiết' }
    expect(await getPackForAdmin(NUOC_SUOI, THUNG)).toEqual({
      product,
      id: THUNG,
      form: { label: 'Thùng 24 chai', size: '12000', unit: 'ml', itemName: '', price: '115000', dealPrice: '99000', stock: '100', sku: 'nuoc-suoi-tinh-khiet-thung-24-chai', barcode: '', forSale: true },
    })
    expect(await getPackForAdmin(17, 25)).toMatchObject({ form: { unit: 'item', itemName: 'cuộn', size: '10' } })
    expect(await getPackForAdmin(NUOC_SUOI, null)).toMatchObject({ product, id: null, form: { label: '', forSale: true } })
    expect(await getPackForAdmin(NUOC_SUOI, 25)).toBeNull()
    expect(await getPackForAdmin(999999, null)).toBeNull()
  })
})

describe('savePack (implement-admin-feature R10, R11, R13, R14, R19)', () => {
  it('adds a pack last in its product’s order, and the store sells it', async () => {
    const result = await savePack(NUOC_SUOI, null, PACK)
    if (!('id' in result)) throw new Error(JSON.stringify(result))
    // The item name is kept only for unit item, and the size reads back with a comma.
    expect((await getPackForAdmin(NUOC_SUOI, result.id))?.form).toEqual({ ...PACK, size: '1,5', itemName: '', price: '9000' })
    expect((await listPacks(NUOC_SUOI)).map((p) => p.id)).toEqual([CHAI, LOC, THUNG, result.id])
    const store = (await getCatalog()).products.find((p) => p.id === NUOC_SUOI)
    expect(store?.packs.at(-1)).toMatchObject({ label: 'Chai 1,5 lít', price: 9000, amount: 1.5, unit: 'ml', stock: 20 })
  })

  it('saves a deal, a new stock and not for sale, and the store follows', async () => {
    const form = { ...(await packForm(CHAI)), dealPrice: '4.000', stock: '3' }
    expect(await savePack(NUOC_SUOI, CHAI, form)).toEqual({ id: CHAI })
    const store = (await getCatalog()).products.find((p) => p.id === NUOC_SUOI)
    expect(store?.packs[0]).toMatchObject({ label: 'Chai 500 ml', price: 4000, wasPrice: 5000, stock: 3 })

    expect(await savePack(NUOC_SUOI, THUNG, { ...(await packForm(THUNG)), forSale: false })).toEqual({ id: THUNG })
    expect((await getCatalog()).products.find((p) => p.id === NUOC_SUOI)?.packs.map((p) => p.label)).toEqual(['Chai 500 ml', 'Lốc 6 chai'])
  })

  it('leaves a cart holding more than the new stock as it was (R14)', async () => {
    const shopper = randomUUID()
    await sql`insert into cart_items (shopper_id, variant_id, qty) values (${shopper}, ${CHAI}, 5)`
    await savePack(NUOC_SUOI, CHAI, { ...(await packForm(CHAI)), stock: '3' })
    const [line] = await sql`select qty from cart_items where shopper_id = ${shopper}`
    expect(line.qty).toBe(5)
    await sql`delete from cart_items where shopper_id = ${shopper}`
  })

  it('refuses a broken form or another pack’s SKU, changing nothing', async () => {
    const before = await sql`select * from product_variants order by id`
    const form = await packForm(CHAI)
    expect(await savePack(NUOC_SUOI, CHAI, { ...form, price: '0' })).toEqual({ errors: { price: 'Giá là số đồng nguyên lớn hơn 0.' } })
    expect(await savePack(NUOC_SUOI, CHAI, { ...form, sku: 'nuoc-suoi-tinh-khiet-loc-6-chai' })).toEqual({ errors: { sku: 'Mã SKU này đã có gói khác dùng.' } })
    expect(await savePack(NUOC_SUOI, null, { ...PACK, sku: 'nuoc-suoi-tinh-khiet-loc-6-chai' })).toEqual({ errors: { sku: 'Mã SKU này đã có gói khác dùng.' } })
    await expect(savePack(NUOC_SUOI, 25, form)).rejects.toThrow('No pack 25 of product 9')
    expect(await sql`select * from product_variants order by id`).toEqual(before)
  })
})

describe('orderPacks (implement-admin-feature R12)', () => {
  it('puts the packs in the order given, and the store’s first pack follows', async () => {
    expect((await orderPacks(NUOC_SUOI, [LOC, CHAI, THUNG])).map((p) => p.id)).toEqual([LOC, CHAI, THUNG])
    expect((await getCatalog()).products.find((p) => p.id === NUOC_SUOI)?.packs[0].label).toBe('Lốc 6 chai')
  })

  it('changes nothing when the page’s list is out of date or holds another product’s pack', async () => {
    for (const ids of [[LOC, CHAI], [LOC, CHAI, THUNG, 25], [LOC, CHAI, 25]]) {
      expect((await orderPacks(NUOC_SUOI, ids)).map((p) => p.id), String(ids)).toEqual([CHAI, LOC, THUNG])
    }
  })
})
