import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.tsx'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password) {
      setError('Email and password are required.')
      return
    }
    setSubmitting(true)
    try {
      const me = await login(email.trim(), password)
      if (from) {
        navigate(from, { replace: true })
      } else if (me.role === 'ADMIN') {
        navigate('/admin', { replace: true })
      } else if (me.role === 'JOB_PROVIDER') {
        navigate('/provider', { replace: true })
      } else {
        navigate('/applicant', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ maxWidth: 460, margin: '1rem auto' }} className="card stack">
      <h1 style={{ margin: 0 }}>Sign in to HireFlow</h1>
      <p className="muted" style={{ margin: 0 }}>
        Access your applicant profile, employer dashboard, or admin console.
      </p>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form className="form-grid" onSubmit={handleSubmit} noValidate>
        <label className="form-field">
          <span className="form-label">Email</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>

        <label className="form-field">
          <span className="form-label">Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <a className="btn btn-secondary" href="/oauth2/authorization/google">
        Continue with Google
      </a>

      <p className="muted" style={{ margin: 0 }}>
        New to HireFlow? <Link to="/register">Create an account</Link>
      </p>
    </div>
  )
}
