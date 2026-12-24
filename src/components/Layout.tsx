import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { cachedGet } from '../api/client.ts'
import { useAuth } from '../auth/AuthContext.tsx'

export function Layout({ children }: { children?: ReactNode }) {
  const { user, isAuthenticated, logout } = useAuth()
  const navigate = useNavigate()
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    let active = true
    if (!isAuthenticated) {
      setUnreadCount(0)
      return
    }
    const controller = new AbortController()
    cachedGet<{ unreadCount: number }>('/api/v1/notifications/unread-count', {
      ttlMs: 30_000,
      signal: controller.signal,
    })
      .then((res) => {
        if (active) {
          setUnreadCount(res.unreadCount)
        }
      })
      .catch(() => {
        // Ignore transient count failure
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [isAuthenticated, user?.id])

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand-link">
            <span className="brand-mark" aria-hidden="true">
              HF
            </span>
            <span>HireFlow</span>
          </Link>

          <nav className="nav-links" aria-label="Main navigation">
            <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              Home
            </NavLink>
            <NavLink to="/jobs" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              Browse Jobs
            </NavLink>

            {user?.role === 'APPLICANT' && (
              <NavLink to="/applicant" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Applicant Workspace
              </NavLink>
            )}
            {user?.role === 'JOB_PROVIDER' && (
              <NavLink to="/provider" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Employer Workspace
              </NavLink>
            )}
            {user?.role === 'ADMIN' && (
              <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Admin Console
              </NavLink>
            )}
          </nav>

          <div className="header-actions">
            {isAuthenticated && user ? (
              <>
                <NavLink to="/notifications" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  Inbox {unreadCount > 0 ? `(${unreadCount})` : ''}
                </NavLink>
                <span className="muted">
                  {user.firstName} ({(user.role ?? '').replace('_', ' ')})
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary btn-sm">
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">
        <div className="container">{children ?? <Outlet />}</div>
      </main>

      <footer className="site-footer">
        <div className="container row-between">
          <span>HireFlow Recruitment Marketplace</span>
          <span>Powered by Spring Boot &amp; Lakebase Postgres</span>
        </div>
      </footer>
    </div>
  )
}
