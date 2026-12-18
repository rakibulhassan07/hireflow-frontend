import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { setAuthToken } from '../api/client.ts'

afterEach(() => {
  cleanup()
  setAuthToken(null)
  sessionStorage.clear()
  vi.restoreAllMocks()
})
