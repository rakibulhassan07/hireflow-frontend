const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

const TOKEN_KEY = 'hireflow_access_token'
let inMemoryToken: string | null = null

interface CacheRecord {
  value: unknown
  expiresAt: number
}

const MAX_CACHE_ENTRIES = 120
const responseCache = new Map<string, CacheRecord>()
const inflightRequests = new Map<string, Promise<unknown>>()

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getAuthToken(): string | null {
  if (inMemoryToken) {
    return inMemoryToken
  }
  try {
    const stored = sessionStorage.getItem(TOKEN_KEY)
    inMemoryToken = stored
    return stored
  } catch {
    return null
  }
}

export function invalidateApiCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear()
    return
  }
  for (const key of responseCache.keys()) {
    const pathPart = key.includes('::') ? key.split('::')[1] : key
    if (pathPart.startsWith(prefix)) {
      responseCache.delete(key)
    }
  }
}

export function setAuthToken(token: string | null): void {
  inMemoryToken = token
  responseCache.clear()
  inflightRequests.clear()
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token)
    } else {
      sessionStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // ignore storage restriction
  }
}

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { message?: string; error?: string }
    if (data?.message) {
      return data.message
    }
    if (data?.error) {
      return data.error
    }
  } catch {
    // fallback to status text
  }
  return `Request failed with status ${response.status}`
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getAuthToken()
  const headers = new Headers(options.headers)

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (response.status === 401 && token) {
    setAuthToken(null)
    onUnauthorized?.()
  }

  if (!response.ok) {
    const msg = await parseErrorMessage(response)
    throw new ApiError(response.status, msg)
  }

  const method = (options.method ?? 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    responseCache.clear()
  }

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    return (await response.json()) as T
  }
  return (await response.text()) as unknown as T
}

function cacheKey(path: string): string {
  const token = getAuthToken()
  const scope = token ? token.slice(-12) : 'anon'
  return `${scope}::${path}`
}

export function peekCachedGet<T>(path: string): T | null {
  const key = cacheKey(path)
  const hit = responseCache.get(key)
  if (!hit || hit.expiresAt <= Date.now()) {
    return null
  }
  return hit.value as T
}

function withCallerSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException('Request aborted', 'AbortError'))
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('Request aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort)
        resolve(val)
      },
      (err) => {
        signal.removeEventListener('abort', onAbort)
        reject(err)
      },
    )
  })
}

export async function cachedGet<T>(
  path: string,
  options: { ttlMs?: number; force?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  const ttlMs = options.ttlMs ?? 30_000
  const key = cacheKey(path)

  if (!options.force) {
    const hit = responseCache.get(key)
    if (hit && hit.expiresAt > Date.now()) {
      return withCallerSignal(Promise.resolve(hit.value as T), options.signal)
    }
    const pending = inflightRequests.get(key)
    if (pending) {
      return withCallerSignal(pending as Promise<T>, options.signal)
    }
  }

  // Keep the shared fetch independent of individual component AbortSignals so
  // React StrictMode unmount/remount or sibling callers do not abort each other.
  const promise = apiRequest<T>(path)
    .then((data) => {
      if (responseCache.size >= MAX_CACHE_ENTRIES) {
        responseCache.clear()
      }
      responseCache.set(key, {
        value: data,
        expiresAt: Date.now() + ttlMs,
      })
      return data
    })
    .finally(() => {
      inflightRequests.delete(key)
    })

  if (!options.force) {
    inflightRequests.set(key, promise)
  }
  return withCallerSignal(promise, options.signal)
}

export async function apiDownloadBlob(path: string, fallbackFilename: string): Promise<void> {
  const token = getAuthToken()
  const headers = new Headers()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${path}`, { headers })
  if (!response.ok) {
    const msg = await parseErrorMessage(response)
    throw new ApiError(response.status, msg)
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fallbackFilename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value))
    }
  })
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}
