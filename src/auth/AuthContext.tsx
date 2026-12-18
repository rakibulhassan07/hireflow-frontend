import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  apiRequest,
  getAuthToken,
  registerUnauthorizedHandler,
  setAuthToken,
} from '../api/client.ts'
import type { LoginResponse, RegisterResponse, RoleType, UserResponse } from '../types/api.ts'

interface RegisterPayload {
  email: string
  password: string
  firstName: string
  lastName: string
  phone?: string
  role: 'APPLICANT' | 'JOB_PROVIDER'
}

interface AuthContextValue {
  user: UserResponse | null
  loading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<UserResponse>
  register: (payload: RegisterPayload) => Promise<RegisterResponse>
  completeOAuthToken: (token: string) => Promise<UserResponse>
  refreshUser: () => Promise<UserResponse | null>
  logout: () => Promise<void>
  hasRole: (roles: RoleType[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(() => Boolean(getAuthToken()))

  const refreshUser = useCallback(async (): Promise<UserResponse | null> => {
    const token = getAuthToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return null
    }
    try {
      const me = await apiRequest<UserResponse>('/api/v1/users/me')
      setUser(me)
      return me
    } catch {
      setAuthToken(null)
      setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null)
    })
    if (getAuthToken()) {
      void refreshUser()
    }
    return () => registerUnauthorizedHandler(null)
  }, [refreshUser])

  const login = useCallback(async (email: string, password: string): Promise<UserResponse> => {
    const res = await apiRequest<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setAuthToken(res.accessToken)
    const me = await apiRequest<UserResponse>('/api/v1/users/me')
    setUser(me)
    return me
  }, [])

  const register = useCallback(async (payload: RegisterPayload): Promise<RegisterResponse> => {
    return apiRequest<RegisterResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }, [])

  const completeOAuthToken = useCallback(async (token: string): Promise<UserResponse> => {
    setAuthToken(token)
    const me = await apiRequest<UserResponse>('/api/v1/users/me')
    setUser(me)
    return me
  }, [])

  const logout = useCallback(async () => {
    try {
      if (getAuthToken()) {
        await apiRequest('/api/v1/auth/logout', { method: 'POST' })
      }
    } catch {
      // Clear local session regardless
    } finally {
      setAuthToken(null)
      setUser(null)
    }
  }, [])

  const hasRole = useCallback(
    (roles: RoleType[]) => Boolean(user && roles.includes(user.role)),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      completeOAuthToken,
      refreshUser,
      logout,
      hasRole,
    }),
    [user, loading, login, register, completeOAuthToken, refreshUser, logout, hasRole],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
