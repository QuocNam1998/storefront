import { resetDatabase, sql } from './db'
import { seedOrder } from './seed'

// Every browser test run starts from the starting catalog and one known order.
export default async function globalSetup() {
  await resetDatabase()
  await seedOrder()
  await sql.end()
}
