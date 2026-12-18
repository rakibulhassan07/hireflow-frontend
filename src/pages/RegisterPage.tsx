import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.tsx'

export function RegisterPage() {
  const { register } = useAuth()
  const [role, setRole] = useState<'APPLICANT' | 'JOB_PROVIDER'>('APPLICANT')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      setError('First name, last name, and email are required.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setSubmitting(true)
    try {
      const res = await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        role,
      })
      setSuccessMsg(`${res.message} Account created for ${res.email} (${res.role}).`)
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ maxWidth: 520, margin: '1rem auto' }} className="card stack">
      <h1 style={{ margin: 0 }}>Create your HireFlow account</h1>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success" role="status">
          {successMsg} <Link to="/login">Sign in now</Link>
        </div>
      )}

      <form className="form-grid" onSubmit={handleSubmit} noValidate>
        <label className="form-field">
          <span className="form-label">I am registering as</span>
          <select
            className="select"
            value={role}
            onChange={(e) => setRole(e.target.value as 'APPLICANT' | 'JOB_PROVIDER')}
          >
            <option value="APPLICANT">Job Seeker (Applicant)</option>
            <option value="JOB_PROVIDER">Employer / Recruiter (Job Provider)</option>
          </select>
        </label>

        <div className="grid-2">
          <label className="form-field">
            <span className="form-label">First Name</span>
            <input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          </label>
          <label className="form-field">
            <span className="form-label">Last Name</span>
            <input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
          </label>
        </div>

        <label className="form-field">
          <span className="form-label">Email</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>

        <label className="form-field">
          <span className="form-label">Phone (Optional)</span>
          <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>

        <label className="form-field">
          <span className="form-label">Password (8+ characters)</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="muted" style={{ margin: 0 }}>
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </div>
  )
}
