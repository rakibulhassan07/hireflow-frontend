import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.tsx'

export function OAuth2CallbackPage() {
  const { completeOAuthToken } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const token = hashParams.get('token')
    if (!token) {
      setError('No authentication token returned from OAuth2 login.')
      return
    }
    completeOAuthToken(token)
      .then((me) => {
        if (me.role === 'ADMIN') navigate('/admin', { replace: true })
        else if (me.role === 'JOB_PROVIDER') navigate('/provider', { replace: true })
        else navigate('/applicant', { replace: true })
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'OAuth2 login failed')
      })
  }, [completeOAuthToken, navigate])

  if (error) {
    return (
      <div className="card stack">
        <div className="alert alert-error">{error}</div>
        <Link to="/login" className="btn btn-primary" style={{ width: 'fit-content' }}>
          Back to Sign in
        </Link>
      </div>
    )
  }

  return <div className="card">Completing Google sign-in...</div>
}
