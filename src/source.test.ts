// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, expect, it } from 'vitest'
import { sql } from '@/lib/db'

afterAll(() => sql.end())

// The store's own description starts with a category's name, and is kept word for word on every page.
const STORE_DESCRIPTION = 'Đồ ăn vặt, nước uống và nhu yếu phẩm. Giao hàng trong 2 giờ.'

// Tests and their hand-made catalog may name products; the store's own code may not.
const siteFiles = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.(ts|tsx|css)$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.startsWith(`test${path.sep}`))
  .map((file) => ({ file, text: readFileSync(path.join(import.meta.dirname, file), 'utf8').replaceAll(STORE_DESCRIPTION, '') }))

it('names no category or product and holds no product description, now that the catalog lives in the database (R3)', async () => {
  const rows = await sql<{ text: string }[]>`
    select name as text from categories
    union select name from products
    union select description from products where description <> ''`
  const found = rows.flatMap(({ text }) => siteFiles.filter((f) => f.text.includes(text)).map((f) => `${f.file}: ${text}`))
  expect(rows.length).toBeGreaterThan(24)
  expect(found).toEqual([])
})
