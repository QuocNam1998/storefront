import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

// Every test starts with nothing saved in the browser and nothing on screen from the test before it.
beforeEach(() => {
  // Database tests run in Node, which has no browser storage.
  globalThis.localStorage?.clear()
})

afterEach(() => {
  cleanup()
})
