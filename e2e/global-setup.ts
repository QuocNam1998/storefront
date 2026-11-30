import { resetDatabase, sql } from './db'

// Every browser test run starts from the starting catalog.
export default async function globalSetup() {
  await resetDatabase()
  await sql.end()
}
