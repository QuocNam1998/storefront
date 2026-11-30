import { reset, TEST_DATABASE_URL } from '../../db/db.mjs'

// Every test run starts from a freshly migrated test database.
export default () => reset(TEST_DATABASE_URL)
