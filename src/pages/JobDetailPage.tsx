import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, apiRequest, cachedGet, peekCachedGet } from '../api/client.ts'
import { useAuth } from '../auth/AuthContext.tsx'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type {
  ApplicationApplicantResponse,
  JobPublicResponse,
  ResumeResponse,
} from '../types/api.ts'

export function JobDetailPage() {
  const { jobIdOrSlug } = useParams<{ jobIdOrSlug: string }>()
  const { user, isAuthenticated } = useAuth()

  const jobPath = jobIdOrSlug ? `/api/v1/jobs/${encodeURIComponent(jobIdOrSlug)}` : ''
  const [job, setJob] = useState<JobPublicResponse | null>(() =>
    jobPath ? peekCachedGet<JobPublicResponse>(jobPath) : null,
  )
  const [resumes, setResumes] = useState<ResumeResponse[]>([])
  const [selectedResumeId, setSelectedResumeId] = useState<string>('')
  const [coverLetter, setCoverLetter] = useState('')
  const [saved, setSaved] = useState(false)
  const [alreadyApplied, setAlreadyApplied] = useState(false)

  const [loading, setLoading] = useState(() => (jobPath ? peekCachedGet(jobPath) === null : true))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    if (!jobPath) return
    const controller = new AbortController()
    let active = true
    if (!peekCachedGet(jobPath)) {
      setLoading(true)
    }
    cachedGet<JobPublicResponse>(jobPath, { ttlMs: 20_000, signal: controller.signal })
      .then((res) => {
        if (!active) return
        setJob(res)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Job not found')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [jobPath])

  useEffect(() => {
    if (!job || user?.role !== 'APPLICANT') return
    const controller = new AbortController()
    Promise.all([
      cachedGet<ResumeResponse[]>('/api/v1/applicants/me/resumes', {
        ttlMs: 15_000,
        signal: controller.signal,
      }).catch(() => [] as ResumeResponse[]),
      cachedGet<{ content: ApplicationApplicantResponse[] }>(
        '/api/v1/applicants/me/applications?size=50',
        { ttlMs: 15_000, signal: controller.signal },
      ).catch(() => ({ content: [] as ApplicationApplicantResponse[] })),
      cachedGet<{ content: Array<{ job: { id: number } }> }>(
        '/api/v1/applicants/me/saved-jobs?size=50',
        { ttlMs: 15_000, signal: controller.signal },
      ).catch(() => ({ content: [] as Array<{ job: { id: number } }> })),
    ]).then(([list, appsPage, savedPage]) => {
      if (controller.signal.aborted) return
      setResumes(list)
      const def = list.find((r) => r.isDefault) ?? list[0]
      if (def) setSelectedResumeId(String(def.id))
      if (appsPage.content.some((a) => a.jobId === job.id)) {
        setAlreadyApplied(true)
      }
      if (savedPage.content.some((s) => s.job?.id === job.id)) {
        setSaved(true)
      }
    })
    return () => controller.abort()
  }, [job, user?.role])

  async function toggleSave() {
    if (!job) return
    setError(null)
    try {
      if (saved) {
        await apiRequest(`/api/v1/applicants/me/saved-jobs/${job.id}`, { method: 'DELETE' })
        setSaved(false)
        setFeedback('Removed from saved jobs.')
      } else {
        await apiRequest(`/api/v1/applicants/me/saved-jobs/${job.id}`, { method: 'PUT' })
        setSaved(true)
        setFeedback('Job saved to your dashboard.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update saved job')
    }
  }

  async function handleApply(e: FormEvent) {
    e.preventDefault()
    if (!job) return
    setSubmitting(true)
    setError(null)
    setFeedback(null)
    try {
      await apiRequest<ApplicationApplicantResponse>('/api/v1/applicants/me/applications', {
        method: 'POST',
        body: JSON.stringify({
          jobId: job.id,
          resumeId: selectedResumeId ? Number(selectedResumeId) : null,
          coverLetter: coverLetter.trim() || null,
        }),
      })
      setAlreadyApplied(true)
      setFeedback('Application submitted successfully! Track progress in your Applicant Workspace.')
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setAlreadyApplied(true)
      }
      setError(err instanceof Error ? err.message : 'Failed to submit application')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="card">Loading job details...</div>
  }
  if (error && !job) {
    return <div className="alert alert-error">{error}</div>
  }
  if (!job) {
    return <div className="card">Job not found.</div>
  }

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row-between">
          <div>
            <h1 style={{ margin: '0 0 0.3rem' }}>{job.title}</h1>
            <div className="row">
              <Link to={`/companies/${job.companySlug}`}>{job.companyName}</Link>
              {job.companyVerified && <span className="badge badge-success">Verified Employer</span>}
              <span className="muted">• {job.location}</span>
              {job.categoryName && <span className="muted">• {job.categoryName}</span>}
            </div>
          </div>
          <div className="row">
            <StatusBadge status={job.workplaceType} />
            <span className="badge badge-neutral">{job.employmentType.replace('_', ' ')}</span>
            {user?.role === 'APPLICANT' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={toggleSave}>
                {saved ? 'Unsave Job' : 'Save Job'}
              </button>
            )}
          </div>
        </div>

        <div className="grid-4">
          <div>
            <span className="muted">Salary</span>
            <div>
              <strong>
                {job.salaryVisible && (job.salaryMin != null || job.salaryMax != null)
                  ? `${job.salaryCurrency ?? ''} ${job.salaryMin ?? '—'} – ${job.salaryMax ?? '—'}`
                  : 'Not disclosed'}
              </strong>
            </div>
          </div>
          <div>
            <span className="muted">Experience</span>
            <div>
              <strong>
                {job.minExperienceYears != null || job.maxExperienceYears != null
                  ? `${job.minExperienceYears ?? 0} – ${job.maxExperienceYears ?? '+'} years`
                  : 'Flexible'}
              </strong>
            </div>
          </div>
          <div>
            <span className="muted">Vacancies</span>
            <div>
              <strong>{job.vacancies}</strong>
            </div>
          </div>
          <div>
            <span className="muted">Deadline</span>
            <div>
              <strong>
                {job.applicationDeadline ? new Date(job.applicationDeadline).toLocaleDateString() : 'Open until filled'}
              </strong>
            </div>
          </div>
        </div>

        {job.skills.length > 0 && (
          <div className="row">
            {job.skills.map((s) => (
              <span key={s} className="badge badge-info">
                {s}
              </span>
            ))}
          </div>
        )}
      </div>

      {feedback && <div className="alert alert-success">{feedback}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-2">
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Role Details</h2>
          <div>
            <h3>Description</h3>
            <p style={{ whiteSpace: 'pre-wrap' }}>{job.description}</p>
          </div>
          {job.responsibilities && (
            <div>
              <h3>Responsibilities</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{job.responsibilities}</p>
            </div>
          )}
          {job.requirements && (
            <div>
              <h3>Requirements</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{job.requirements}</p>
            </div>
          )}
          {job.qualifications && (
            <div>
              <h3>Qualifications</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{job.qualifications}</p>
            </div>
          )}
        </div>

        <aside className="card stack" style={{ alignSelf: 'start' }}>
          <h2 style={{ margin: 0 }}>Apply for this Position</h2>

          {!isAuthenticated && (
            <div className="stack">
              <p className="muted">Sign in with an Applicant account to submit your application.</p>
              <Link to="/login" className="btn btn-primary">
                Sign in to Apply
              </Link>
            </div>
          )}

          {isAuthenticated && user?.role !== 'APPLICANT' && (
            <p className="muted">Only applicant accounts can submit job applications.</p>
          )}

          {user?.role === 'APPLICANT' && alreadyApplied && (
            <div className="alert alert-info" style={{ marginBottom: 0 }}>
              You have already applied to this position. View status updates in your{' '}
              <Link to="/applicant">Applicant Workspace</Link>.
            </div>
          )}

          {user?.role === 'APPLICANT' && !alreadyApplied && (
            <form className="form-grid" onSubmit={handleApply}>
              {resumes.length === 0 ? (
                <div className="alert alert-info">
                  Upload a PDF or DOCX resume in your <Link to="/applicant">Applicant Workspace</Link> before applying.
                </div>
              ) : (
                <label className="form-field">
                  <span className="form-label">Select Resume</span>
                  <select
                    className="select"
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    required
                  >
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.originalFilename} {r.isDefault ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="form-field">
                <span className="form-label">Cover Letter (Optional)</span>
                <textarea
                  className="textarea"
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  placeholder="Briefly explain why you are a great fit..."
                />
              </label>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || resumes.length === 0}
              >
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  )
}
