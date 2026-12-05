// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { reset } from './db.mjs'

describe('reset', () => {
  it('refuses a database that is not on this machine (R2)', async () => {
    await expect(reset('postgres://user:secret@ep-example.neon.tech/neondb')).rejects.toThrow(
      'reset only runs on a local database',
    )
  })
})
