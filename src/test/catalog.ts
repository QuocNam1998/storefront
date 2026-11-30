import type { Catalog, Product } from '@/data/catalog'

/**
 * A small catalog for unit and component tests: the categories and twelve of the starting products, as the database
 * returns them. Ids match the starting catalog's.
 */
export const catalog: Catalog = {
  categories: [
    { slug: 'do-an-vat', name: 'Đồ ăn vặt', subcategories: [{ slug: 'snack-khoai-tay', name: 'Snack & khoai tây chiên' }, { slug: 'banh-quy-banh-gao', name: 'Bánh quy & bánh gạo' }, { slug: 'hat-trai-cay-say', name: 'Hạt & trái cây sấy' }, { slug: 'keo', name: 'Kẹo' }] },
    { slug: 'nuoc-uong', name: 'Nước uống', subcategories: [{ slug: 'nuoc-suoi', name: 'Nước suối' }, { slug: 'nuoc-co-ga', name: 'Nước có ga' }, { slug: 'nuoc-ep-sua', name: 'Nước ép & sữa' }, { slug: 'tra', name: 'Trà' }] },
    { slug: 'nhu-yeu-pham', name: 'Nhu yếu phẩm', subcategories: [{ slug: 'giay-khan-giay', name: 'Giấy & khăn giấy' }, { slug: 've-sinh-nha-cua', name: 'Vệ sinh nhà cửa' }, { slug: 'cham-soc-ca-nhan', name: 'Chăm sóc cá nhân' }, { slug: 'gao-gia-vi', name: 'Gạo & gia vị' }] },
  ],
  products: [
    {
      id: 1, slug: 'khoai-tay-chien-vi-tao-bien', name: 'Khoai tây chiên vị tảo biển', categorySlug: 'do-an-vat', subcategorySlug: 'snack-khoai-tay', description: 'Lát khoai tây mỏng, chiên giòn, rắc tảo biển thơm nhẹ.', image: null,
      packs: [
        { id: 1, label: 'Gói 52 g', price: 12000, amount: 52, unit: 'g', stock: 100 },
        { id: 2, label: 'Lốc 5 gói', price: 55000, amount: 260, unit: 'g', stock: 100 },
      ],
    },
    {
      id: 2, slug: 'snack-rong-bien-say-gion', name: 'Snack rong biển sấy giòn', categorySlug: 'do-an-vat', subcategorySlug: 'snack-khoai-tay', description: 'Rong biển sấy giòn, vị mặn nhẹ, gói nhỏ tiện mang theo.', image: null,
      packs: [
        { id: 3, label: 'Lốc 3 gói × 5 g', price: 25000, amount: 15, unit: 'g', stock: 100 },
      ],
    },
    {
      id: 3, slug: 'banh-quy-bo', name: 'Bánh quy bơ', categorySlug: 'do-an-vat', subcategorySlug: 'banh-quy-banh-gao', description: 'Bánh quy bơ giòn xốp trong hộp thiếc, hợp làm quà.', image: null,
      packs: [
        { id: 4, label: 'Hộp 454 g', price: 89000, amount: 454, unit: 'g', stock: 100 },
      ],
    },
    {
      id: 4, slug: 'banh-gao-nuong-vi-ngot', name: 'Bánh gạo nướng vị ngọt', categorySlug: 'do-an-vat', subcategorySlug: 'banh-quy-banh-gao', description: 'Bánh gạo nướng giòn, phủ lớp đường mỏng.', image: null,
      packs: [
        { id: 5, label: 'Gói 150 g', price: 28000, amount: 150, unit: 'g', stock: 100 },
      ],
    },
    {
      id: 5, slug: 'hat-dieu-rang-muoi', name: 'Hạt điều rang muối', categorySlug: 'do-an-vat', subcategorySlug: 'hat-trai-cay-say', description: 'Hạt điều Bình Phước rang muối, còn vỏ lụa, đựng trong hũ kín.', image: null,
      packs: [
        { id: 6, label: 'Hũ 250 g', price: 115000, amount: 250, unit: 'g', stock: 100, wasPrice: 135000 },
        { id: 7, label: 'Hũ 500 g', price: 220000, amount: 500, unit: 'g', stock: 100 },
      ],
    },
    {
      id: 6, slug: 'dau-phong-da-ca', name: 'Đậu phộng da cá', categorySlug: 'do-an-vat', subcategorySlug: 'hat-trai-cay-say', description: 'Đậu phộng bọc bột giòn, vị béo, ăn kèm nước ngọt rất hợp.', image: null,
      packs: [
        { id: 8, label: 'Gói 200 g', price: 32000, amount: 200, unit: 'g', stock: 100 },
      ],
    },
    {
      id: 7, slug: 'mit-say-gion', name: 'Mít sấy giòn', categorySlug: 'do-an-vat', subcategorySlug: 'hat-trai-cay-say', description: 'Mít chín sấy giòn, giữ vị ngọt tự nhiên, không thêm đường.', image: null,
      packs: [
        { id: 9, label: 'Gói 100 g', price: 35000, amount: 100, unit: 'g', stock: 100 },
      ],
    },
    {
      id: 9, slug: 'nuoc-suoi-tinh-khiet', name: 'Nước suối tinh khiết', categorySlug: 'nuoc-uong', subcategorySlug: 'nuoc-suoi', description: 'Nước uống tinh khiết đóng chai, lọc nhiều lớp.', image: null,
      packs: [
        { id: 11, label: 'Chai 500 ml', price: 5000, amount: 500, unit: 'ml', stock: 100 },
        { id: 12, label: 'Lốc 6 chai', price: 28000, amount: 3000, unit: 'ml', stock: 100 },
        { id: 13, label: 'Thùng 24 chai', price: 99000, amount: 12000, unit: 'ml', stock: 100, wasPrice: 115000 },
      ],
    },
    {
      id: 10, slug: 'nuoc-khoang-thien-nhien', name: 'Nước khoáng thiên nhiên', categorySlug: 'nuoc-uong', subcategorySlug: 'nuoc-suoi', description: 'Nước khoáng từ nguồn suối tự nhiên, vị thanh nhẹ.', image: null,
      packs: [
        { id: 14, label: 'Chai 1,5 L', price: 12000, amount: 1500, unit: 'ml', stock: 100 },
        { id: 15, label: 'Lốc 6 chai', price: 68000, amount: 9000, unit: 'ml', stock: 100 },
      ],
    },
    {
      id: 16, slug: 'nuoc-dua-dong-hop', name: 'Nước dừa đóng hộp', categorySlug: 'nuoc-uong', subcategorySlug: 'nuoc-ep-sua', description: 'Nước dừa xiêm Bến Tre, ngọt mát tự nhiên.', image: null,
      packs: [
        { id: 24, label: 'Hộp 330 ml', price: 18000, amount: 330, unit: 'ml', stock: 5 },
      ],
    },
    {
      id: 17, slug: 'giay-ve-sinh-3-lop', name: 'Giấy vệ sinh 3 lớp', categorySlug: 'nhu-yeu-pham', subcategorySlug: 'giay-khan-giay', description: 'Giấy vệ sinh 3 lớp mềm, dai, không mùi.', image: null,
      packs: [
        { id: 25, label: 'Lốc 10 cuộn', price: 79000, amount: 10, unit: 'item', stock: 100, itemLabel: 'cuộn' },
      ],
    },
    {
      id: 22, slug: 'dau-goi', name: 'Dầu gội', categorySlug: 'nhu-yeu-pham', subcategorySlug: 'cham-soc-ca-nhan', description: 'Dầu gội dịu nhẹ cho mọi loại tóc, dùng hằng ngày.', image: null,
      packs: [
        { id: 30, label: 'Chai 650 ml', price: 129000, amount: 650, unit: 'ml', stock: 0 },
      ],
    },
  ],
}

/** A product of the test catalog. Fails the test if it isn't there. */
export function testProduct(slug: string): Product {
  const product = catalog.products.find((p) => p.slug === slug)
  if (!product) throw new Error(`The test catalog has no ${slug}`)
  return product
}
