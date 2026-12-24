import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiDownloadBlob, apiRequest, buildQueryString, cachedGet } from '../api/client.ts'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { StatusBadge } from '../components/StatusBadge.tsx'
import { safeExternalUrl } from '../utils/url.ts'
import type {
  ApplicationProviderResponse,
  ApplicationStatus,
  CompanyProviderResponse,
  CompanyVerificationResponse,
  EmploymentType,
  InterviewResponse,
  InterviewStatus,
  InterviewType,
  JobCategoryResponse,
  JobProviderResponse,
  PageResponse,
  WorkplaceType,
} from '../types/api.ts'

type ProviderTab = 'overview' | 'company' | 'jobs' | 'applications'

interface PendingConfirm {
  title: string
  description: string
  confirmLabel: string
  action: () => Promise<void>
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ProviderDashboardPage() {
  const [tab, setTab] = useState<ProviderTab>('overview')
  const [company, setCompany] = useState<CompanyProviderResponse | null>(null)
  const [verifications, setVerifications] = useState<CompanyVerificationResponse[]>([])
  const [categories, setCategories] = useState<JobCategoryResponse[]>([])
  const [jobs, setJobs] = useState<JobProviderResponse[]>([])
  const [selectedJobId, setSelectedJobId] = useState<number | ''>('')
  const [appStatusFilter, setAppStatusFilter] = useState<ApplicationStatus | ''>('')
  const [applications, setApplications] = useState<ApplicationProviderResponse[]>([])
  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({})
  const [interviewsByApp, setInterviewsByApp] = useState<Record<number, InterviewResponse[]>>({})
  const [expandedInterviewAppId, setExpandedInterviewAppId] = useState<number | null>(null)

  const [loading, setLoading] = useState(true)
  const [appsLoading, setAppsLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null)

  // Company form
  const [companyForm, setCompanyForm] = useState({
    name: '',
    industry: '',
    companySize: '',
    headquarters: '',
    website: '',
    contactEmail: '',
    contactPhone: '',
    description: '',
  })
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [verificationNotes, setVerificationNotes] = useState('')

  // Job editor state
  const [editingJobId, setEditingJobId] = useState<number | null>(null)
  const [jobForm, setJobForm] = useState({
    title: '',
    categoryId: '',
    employmentType: 'FULL_TIME' as EmploymentType,
    workplaceType: 'HYBRID' as WorkplaceType,
    location: '',
    vacancies: '1',
    minExperienceYears: '0',
    maxExperienceYears: '',
    salaryMin: '',
    salaryMax: '',
    salaryCurrency: 'USD',
    salaryVisible: true,
    applicationDeadline: '',
    skillsText: '',
    description: '',
    responsibilities: '',
    requirements: '',
    qualifications: '',
  })

  // Interview creation state
  const [interviewForm, setInterviewForm] = useState({
    interviewType: 'ONLINE' as InterviewType,
    scheduledStart: '',
    scheduledEnd: '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    meetingLocationOrLink: '',
    notes: '',
  })

  const syncCompanyForm = useCallback((c: CompanyProviderResponse | null) => {
    if (!c) return
    setCompanyForm({
      name: c.name,
      industry: c.industry ?? '',
      companySize: c.companySize ?? '',
      headquarters: c.headquarters ?? '',
      website: c.website ?? '',
      contactEmail: c.contactEmail ?? '',
      contactPhone: c.contactPhone ?? '',
      description: c.description ?? '',
    })
  }, [])

  const loadWorkspace = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [companiesRes, catsRes, jobsRes] = await Promise.all([
        cachedGet<CompanyProviderResponse[]>('/api/v1/provider/companies', { ttlMs: 15_000 }),
        cachedGet<JobCategoryResponse[]>('/api/v1/jobs/categories', { ttlMs: 60_000 }),
        cachedGet<PageResponse<JobProviderResponse>>('/api/v1/provider/jobs?page=0&size=50', {
          ttlMs: 15_000,
        }),
      ])
      const companyList = Array.isArray(companiesRes) ? companiesRes : []
      const jobList = jobsRes?.content ?? []
      const primary = companyList[0] ?? null
      setCompany(primary)
      syncCompanyForm(primary)
      if (primary && primary.verificationStatus !== 'UNVERIFIED') {
        const hist = await cachedGet<CompanyVerificationResponse[]>(
          `/api/v1/provider/companies/${primary.id}/verifications`,
          { ttlMs: 15_000 },
        ).catch(() => [])
        setVerifications(Array.isArray(hist) ? hist : [])
      } else {
        setVerifications([])
      }
      setCategories(Array.isArray(catsRes) ? catsRes.filter((c) => c.active) : [])
      setJobs(jobList)
      if (jobList.length > 0) {
        setSelectedJobId((prev) => (prev === '' ? jobList[0].id : prev))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load provider workspace.')
    } finally {
      setLoading(false)
    }
  }, [syncCompanyForm])

  useEffect(() => {
    void loadWorkspace()
  }, [loadWorkspace])

  const loadApplications = useCallback(async () => {
    if (!selectedJobId) {
      setApplications([])
      return
    }
    setAppsLoading(true)
    setError('')
    try {
      const qs = buildQueryString({ status: appStatusFilter, page: 0, size: 50 })
      const res = await apiRequest<PageResponse<ApplicationProviderResponse>>(
        `/api/v1/provider/jobs/${selectedJobId}/applications${qs}`,
      )
      setApplications(res.content)
      const drafts: Record<number, string> = {}
      for (const app of res.content) {
        drafts[app.id] = app.providerInternalNotes ?? ''
      }
      setNotesDraft(drafts)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications.')
    } finally {
      setAppsLoading(false)
    }
  }, [appStatusFilter, selectedJobId])

  useEffect(() => {
    if (tab === 'applications') {
      void loadApplications()
    }
  }, [tab, loadApplications])

  const handleSaveCompany = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const payload = {
        name: companyForm.name.trim(),
        industry: companyForm.industry.trim() || null,
        companySize: companyForm.companySize.trim() || null,
        headquarters: companyForm.headquarters.trim() || null,
        website: companyForm.website.trim() || null,
        contactEmail: companyForm.contactEmail.trim() || null,
        contactPhone: companyForm.contactPhone.trim() || null,
        description: companyForm.description.trim() || null,
      }
      const saved = company
        ? await apiRequest<CompanyProviderResponse>(`/api/v1/provider/companies/${company.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<CompanyProviderResponse>('/api/v1/provider/companies', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
      setCompany(saved)
      syncCompanyForm(saved)
      setFeedback(company ? 'Company profile updated.' : 'Company profile created.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save company.')
    } finally {
      setBusy(false)
    }
  }

  const handleUploadLogo = async (e: FormEvent) => {
    e.preventDefault()
    if (!company || !logoFile) return
    setBusy(true)
    setError('')
    try {
      const formData = new FormData()
      formData.append('file', logoFile)
      const updated = await apiRequest<CompanyProviderResponse>(
        `/api/v1/provider/companies/${company.id}/logo`,
        {
          method: 'POST',
          body: formData,
        },
      )
      setCompany(updated)
      setLogoFile(null)
      setFeedback('Company logo uploaded.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload company logo.')
    } finally {
      setBusy(false)
    }
  }

  const handleSubmitVerification = async () => {
    if (!company) return
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<CompanyProviderResponse>(
        `/api/v1/provider/companies/${company.id}/submit-verification`,
        {
          method: 'POST',
          body: JSON.stringify({ notes: verificationNotes.trim() || null }),
        },
      )
      setCompany(updated)
      setVerificationNotes('')
      const hist = await apiRequest<CompanyVerificationResponse[]>(
        `/api/v1/provider/companies/${updated.id}/verifications`,
      ).catch(() => [])
      setVerifications(Array.isArray(hist) ? hist : [])
      setFeedback('Company verification submitted for admin review.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification submission failed.')
    } finally {
      setBusy(false)
    }
  }

  const resetJobForm = () => {
    setEditingJobId(null)
    setJobForm({
      title: '',
      categoryId: '',
      employmentType: 'FULL_TIME',
      workplaceType: 'HYBRID',
      location: '',
      vacancies: '1',
      minExperienceYears: '0',
      maxExperienceYears: '',
      salaryMin: '',
      salaryMax: '',
      salaryCurrency: 'USD',
      salaryVisible: true,
      applicationDeadline: '',
      skillsText: '',
      description: '',
      responsibilities: '',
      requirements: '',
      qualifications: '',
    })
  }

  const startEditJob = (job: JobProviderResponse) => {
    setEditingJobId(job.id)
    setJobForm({
      title: job.title,
      categoryId: job.categoryId ? String(job.categoryId) : '',
      employmentType: job.employmentType,
      workplaceType: job.workplaceType,
      location: job.location,
      vacancies: String(job.vacancies),
      minExperienceYears: job.minExperienceYears != null ? String(job.minExperienceYears) : '',
      maxExperienceYears: job.maxExperienceYears != null ? String(job.maxExperienceYears) : '',
      salaryMin: job.salaryMin != null ? String(job.salaryMin) : '',
      salaryMax: job.salaryMax != null ? String(job.salaryMax) : '',
      salaryCurrency: job.salaryCurrency ?? 'USD',
      salaryVisible: job.salaryVisible,
      applicationDeadline: toDatetimeLocal(job.applicationDeadline),
      skillsText: job.skills.join(', '),
      description: job.description,
      responsibilities: job.responsibilities ?? '',
      requirements: job.requirements ?? '',
      qualifications: job.qualifications ?? '',
    })
  }

  const handleSaveJob = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const skills = jobForm.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      const payload = {
        title: jobForm.title.trim(),
        categoryId: jobForm.categoryId ? Number(jobForm.categoryId) : null,
        description: jobForm.description.trim(),
        responsibilities: jobForm.responsibilities.trim() || null,
        requirements: jobForm.requirements.trim() || null,
        qualifications: jobForm.qualifications.trim() || null,
        employmentType: jobForm.employmentType,
        workplaceType: jobForm.workplaceType,
        minExperienceYears: jobForm.minExperienceYears
          ? Number(jobForm.minExperienceYears)
          : null,
        maxExperienceYears: jobForm.maxExperienceYears
          ? Number(jobForm.maxExperienceYears)
          : null,
        salaryMin: jobForm.salaryMin ? Number(jobForm.salaryMin) : null,
        salaryMax: jobForm.salaryMax ? Number(jobForm.salaryMax) : null,
        salaryCurrency: jobForm.salaryCurrency.trim() || 'USD',
        salaryVisible: jobForm.salaryVisible,
        location: jobForm.location.trim(),
        vacancies: jobForm.vacancies ? Number(jobForm.vacancies) : 1,
        applicationDeadline: jobForm.applicationDeadline
          ? new Date(jobForm.applicationDeadline).toISOString()
          : null,
        skills,
      }

      const saved = editingJobId
        ? await apiRequest<JobProviderResponse>(`/api/v1/provider/jobs/${editingJobId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<JobProviderResponse>('/api/v1/provider/jobs', {
            method: 'POST',
            body: JSON.stringify(payload),
          })

      setJobs((prev) =>
        editingJobId
          ? prev.map((j) => (j.id === saved.id ? saved : j))
          : [saved, ...prev],
      )
      if (selectedJobId === '') {
        setSelectedJobId(saved.id)
      }
      resetJobForm()
      setFeedback(editingJobId ? 'Job updated.' : 'Job draft created.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save job.')
    } finally {
      setBusy(false)
    }
  }

  const handleJobLifecycle = async (jobId: number, action: 'publish' | 'pause' | 'close') => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<JobProviderResponse>(
        `/api/v1/provider/jobs/${jobId}/${action}`,
        { method: 'POST' },
      )
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)))
      setFeedback(`Job ${action} action completed (${updated.status}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to ${action} job.`)
    } finally {
      setBusy(false)
    }
  }

  const handleStageChange = async (appId: number, status: ApplicationStatus, reason?: string) => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<ApplicationProviderResponse>(
        `/api/v1/provider/applications/${appId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, reason: reason || null }),
        },
      )
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      setFeedback(`Candidate moved to ${status}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status transition failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleSaveNotes = async (appId: number) => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<ApplicationProviderResponse>(
        `/api/v1/provider/applications/${appId}/notes`,
        {
          method: 'PATCH',
          body: JSON.stringify({ internalNotes: notesDraft[appId] ?? '' }),
        },
      )
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      setFeedback('Internal notes saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save internal notes.')
    } finally {
      setBusy(false)
    }
  }

  const handleDownloadCandidateResume = async (app: ApplicationProviderResponse) => {
    try {
      await apiDownloadBlob(
        `/api/v1/resumes/${app.resumeId}/download`,
        app.resumeFilenameSnapshot,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download candidate resume.')
    }
  }

  const toggleInterviewsPanel = async (appId: number) => {
    if (expandedInterviewAppId === appId) {
      setExpandedInterviewAppId(null)
      return
    }
    setExpandedInterviewAppId(appId)
    try {
      const list = await apiRequest<InterviewResponse[]>(
        `/api/v1/provider/applications/${appId}/interviews`,
      )
      setInterviewsByApp((prev) => ({ ...prev, [appId]: list }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load application interviews.')
    }
  }

  const handleScheduleInterview = async (e: FormEvent, appId: number) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const created = await apiRequest<InterviewResponse>(
        `/api/v1/provider/applications/${appId}/interviews`,
        {
          method: 'POST',
          body: JSON.stringify({
            interviewType: interviewForm.interviewType,
            scheduledStart: new Date(interviewForm.scheduledStart).toISOString(),
            scheduledEnd: new Date(interviewForm.scheduledEnd).toISOString(),
            timezone: interviewForm.timezone.trim() || 'UTC',
            meetingLocationOrLink: interviewForm.meetingLocationOrLink.trim(),
            notes: interviewForm.notes.trim() || null,
          }),
        },
      )
      setInterviewsByApp((prev) => ({
        ...prev,
        [appId]: [created, ...(prev[appId] ?? [])],
      }))
      setInterviewForm((f) => ({
        ...f,
        scheduledStart: '',
        scheduledEnd: '',
        meetingLocationOrLink: '',
        notes: '',
      }))
      setFeedback('Interview scheduled.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule interview.')
    } finally {
      setBusy(false)
    }
  }

  const handleInterviewStatus = async (
    appId: number,
    interviewId: number,
    status: InterviewStatus,
  ) => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<InterviewResponse>(
        `/api/v1/provider/interviews/${interviewId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      )
      setInterviewsByApp((prev) => ({
        ...prev,
        [appId]: (prev[appId] ?? []).map((iv) => (iv.id === updated.id ? updated : iv)),
      }))
      setFeedback(`Interview marked ${status}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update interview.')
    } finally {
      setBusy(false)
    }
  }

  const runConfirm = async () => {
    if (!confirmState) return
    setBusy(true)
    try {
      await confirmState.action()
      setConfirmState(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.')
      setConfirmState(null)
    } finally {
      setBusy(false)
    }
  }

  const publishedCount = jobs.filter((j) => j.status === 'PUBLISHED').length
  const pendingCount = jobs.filter((j) => j.status === 'PENDING_REVIEW').length

  return (
    <div className="section stack">
      <div className="row-between">
        <div>
          <h1 style={{ margin: 0 }}>Employer Workspace</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Manage your company verification, job postings, and applicant hiring pipeline.
          </p>
        </div>
        {company && <StatusBadge status={company.verificationStatus} />}
      </div>

      <div className="tabs" role="tablist" aria-label="Employer workspace sections">
        {(
          [
            ['overview', 'Overview'],
            ['company', 'Company & Verification'],
            ['jobs', `Job Postings (${jobs.length})`],
            ['applications', 'Applicant Pipeline'],
          ] as [ProviderTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`tab-btn ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {feedback && (
        <div className="alert alert-success" role="status">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="card">Loading employer workspace...</div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="stack">
              <div className="grid-4">
                <div className="card kpi-card">
                  <span className="kpi-label">Company Status</span>
                  <span className="kpi-value" style={{ fontSize: '1.2rem' }}>
                    {company ? company.verificationStatus : 'Not Created'}
                  </span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-label">Total Jobs</span>
                  <span className="kpi-value">{jobs.length}</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-label">Published Jobs</span>
                  <span className="kpi-value">{publishedCount}</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-label">Pending Review</span>
                  <span className="kpi-value">{pendingCount}</span>
                </div>
              </div>

              {!company && (
                <div className="alert alert-info">
                  Create your company profile and submit it for verification before publishing roles.
                </div>
              )}

              {company &&
                (company.verificationStatus === 'UNVERIFIED' ||
                  company.verificationStatus === 'REJECTED') && (
                  <div className="card row-between">
                    <div>
                      <strong>Company Verification Required</strong>
                      <div className="muted" style={{ fontSize: '0.88rem' }}>
                        Your company "{company.name}" is currently {company.verificationStatus}. Submit
                        verification so an admin can approve your company.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setTab('company')}
                    >
                      Verify Company
                    </button>
                  </div>
                )}
            </div>
          )}

          {tab === 'company' && (
            <div className="stack">
              {company && (
                <div className="card stack">
                  <div className="row-between">
                    <div>
                      <h2 style={{ margin: 0 }}>Verification Status</h2>
                      <p className="muted" style={{ margin: '0.2rem 0 0', fontSize: '0.88rem' }}>
                        Submit your company for admin verification to display the Verified Employer badge.
                      </p>
                    </div>
                    <StatusBadge status={company.verificationStatus} />
                  </div>

                  {company.rejectionReason && (
                    <div className="alert alert-warning">
                      Verification feedback: {company.rejectionReason}
                    </div>
                  )}

                  {(company.verificationStatus === 'UNVERIFIED' ||
                    company.verificationStatus === 'REJECTED') && (
                    <div className="stack">
                      <textarea
                        className="textarea"
                        placeholder="Verification notes or business registration reference..."
                        value={verificationNotes}
                        onChange={(e) => setVerificationNotes(e.target.value)}
                      />
                      <div>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() => void handleSubmitVerification()}
                        >
                          Submit for Verification
                        </button>
                      </div>
                    </div>
                  )}

                  {company.verificationStatus === 'PENDING' && (
                    <div className="alert alert-info">
                      Your verification request is currently in the admin queue.
                    </div>
                  )}
                  {company.verificationStatus === 'VERIFIED' && (
                    <div className="alert alert-success">
                      Verified on{' '}
                      {company.verifiedAt
                        ? new Date(company.verifiedAt).toLocaleString()
                        : 'record'}
                      . Your company displays the Verified badge on public job listings.
                    </div>
                  )}

                  {verifications.length > 0 && (
                    <div className="stack" style={{ gap: '0.35rem' }}>
                      <strong style={{ fontSize: '0.88rem' }}>Verification History</strong>
                      {verifications.map((v) => (
                        <div key={v.id} className="muted" style={{ fontSize: '0.84rem' }}>
                          {new Date(v.createdAt).toLocaleString()} —{' '}
                          {v.previousStatus ? `${v.previousStatus} -> ` : ''}
                          <strong>{v.newStatus}</strong>
                          {v.notes ? ` (${v.notes})` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <form className="card stack" onSubmit={handleSaveCompany}>
                <div className="row-between">
                  <h2 style={{ margin: 0 }}>
                    {company ? 'Edit Company Profile' : 'Create Company Profile'}
                  </h2>
                  {company && (
                    <Link to={`/companies/${company.slug}`} className="btn btn-secondary btn-sm">
                      Public View
                    </Link>
                  )}
                </div>

                {company?.rejectionReason && (
                  <div className="alert alert-warning">
                    Verification feedback: {company.rejectionReason}
                  </div>
                )}

                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="comp-name">Company Name</label>
                    <input
                      id="comp-name"
                      className="input"
                      required
                      value={companyForm.name}
                      onChange={(e) =>
                        setCompanyForm((f) => ({ ...f, name: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="comp-industry">Industry</label>
                    <input
                      id="comp-industry"
                      className="input"
                      value={companyForm.industry}
                      onChange={(e) =>
                        setCompanyForm((f) => ({ ...f, industry: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="comp-size">Company Size</label>
                    <input
                      id="comp-size"
                      className="input"
                      placeholder="e.g. 50-200"
                      value={companyForm.companySize}
                      onChange={(e) =>
                        setCompanyForm((f) => ({ ...f, companySize: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="comp-hq">Headquarters</label>
                    <input
                      id="comp-hq"
                      className="input"
                      value={companyForm.headquarters}
                      onChange={(e) =>
                        setCompanyForm((f) => ({ ...f, headquarters: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="comp-web">Website</label>
                    <input
                      id="comp-web"
                      type="url"
                      className="input"
                      value={companyForm.website}
                      onChange={(e) =>
                        setCompanyForm((f) => ({ ...f, website: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="comp-email">Contact Email</label>
                    <input
                      id="comp-email"
                      type="email"
                      className="input"
                      value={companyForm.contactEmail}
                      onChange={(e) =>
                        setCompanyForm((f) => ({ ...f, contactEmail: e.target.value }))
                      }
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="comp-desc">Description</label>
                  <textarea
                    id="comp-desc"
                    className="textarea"
                    value={companyForm.description}
                    onChange={(e) =>
                      setCompanyForm((f) => ({ ...f, description: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? 'Saving...' : company ? 'Update Company' : 'Create Company'}
                  </button>
                </div>
              </form>

              {company && (
                <form className="card stack" onSubmit={handleUploadLogo}>
                  <h3 style={{ margin: 0 }}>Company Logo</h3>
                  {company.logoUrl && (
                    <div className="row">
                      <img
                        src={company.logoUrl}
                        alt={`${company.name} logo`}
                        style={{
                          width: 48,
                          height: 48,
                          objectFit: 'cover',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                        }}
                      />
                      <span className="muted" style={{ fontSize: '0.85rem' }}>
                        {company.logoUrl}
                      </span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                  />
                  <div>
                    <button type="submit" className="btn btn-secondary" disabled={busy || !logoFile}>
                      Upload Logo
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {tab === 'jobs' && (
            <div className="stack">
              <form className="card stack" onSubmit={handleSaveJob}>
                <div className="row-between">
                  <h2 style={{ margin: 0 }}>
                    {editingJobId ? 'Edit Job Posting' : 'Create Job Posting'}
                  </h2>
                  {editingJobId && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={resetJobForm}>
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="job-title">Job Title</label>
                    <input
                      id="job-title"
                      className="input"
                      required
                      value={jobForm.title}
                      onChange={(e) => setJobForm((f) => ({ ...f, title: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="job-cat">Category</label>
                    <select
                      id="job-cat"
                      className="select"
                      value={jobForm.categoryId}
                      onChange={(e) => setJobForm((f) => ({ ...f, categoryId: e.target.value }))}
                    >
                      <option value="">Select category</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="job-emp">Employment Type</label>
                    <select
                      id="job-emp"
                      className="select"
                      value={jobForm.employmentType}
                      onChange={(e) =>
                        setJobForm((f) => ({
                          ...f,
                          employmentType: e.target.value as EmploymentType,
                        }))
                      }
                    >
                      <option value="FULL_TIME">Full Time</option>
                      <option value="PART_TIME">Part Time</option>
                      <option value="CONTRACT">Contract</option>
                      <option value="INTERNSHIP">Internship</option>
                      <option value="FREELANCE">Freelance</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="job-wp">Workplace Type</label>
                    <select
                      id="job-wp"
                      className="select"
                      value={jobForm.workplaceType}
                      onChange={(e) =>
                        setJobForm((f) => ({
                          ...f,
                          workplaceType: e.target.value as WorkplaceType,
                        }))
                      }
                    >
                      <option value="ONSITE">Onsite</option>
                      <option value="REMOTE">Remote</option>
                      <option value="HYBRID">Hybrid</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="job-loc">Location</label>
                    <input
                      id="job-loc"
                      className="input"
                      required
                      value={jobForm.location}
                      onChange={(e) => setJobForm((f) => ({ ...f, location: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="job-vac">Vacancies</label>
                    <input
                      id="job-vac"
                      type="number"
                      min="1"
                      className="input"
                      value={jobForm.vacancies}
                      onChange={(e) => setJobForm((f) => ({ ...f, vacancies: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="job-smin">Salary Min</label>
                    <input
                      id="job-smin"
                      type="number"
                      min="0"
                      className="input"
                      value={jobForm.salaryMin}
                      onChange={(e) => setJobForm((f) => ({ ...f, salaryMin: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="job-smax">Salary Max</label>
                    <input
                      id="job-smax"
                      type="number"
                      min="0"
                      className="input"
                      value={jobForm.salaryMax}
                      onChange={(e) => setJobForm((f) => ({ ...f, salaryMax: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="job-deadline">Application Deadline</label>
                    <input
                      id="job-deadline"
                      type="datetime-local"
                      className="input"
                      value={jobForm.applicationDeadline}
                      onChange={(e) =>
                        setJobForm((f) => ({ ...f, applicationDeadline: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="job-skills">Skills (comma separated)</label>
                    <input
                      id="job-skills"
                      className="input"
                      placeholder="Java, Spring Boot, PostgreSQL"
                      value={jobForm.skillsText}
                      onChange={(e) => setJobForm((f) => ({ ...f, skillsText: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="job-desc">Description</label>
                  <textarea
                    id="job-desc"
                    className="textarea"
                    required
                    value={jobForm.description}
                    onChange={(e) => setJobForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="job-resp">Responsibilities</label>
                    <textarea
                      id="job-resp"
                      className="textarea"
                      value={jobForm.responsibilities}
                      onChange={(e) =>
                        setJobForm((f) => ({ ...f, responsibilities: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="job-req">Requirements</label>
                    <textarea
                      id="job-req"
                      className="textarea"
                      value={jobForm.requirements}
                      onChange={(e) =>
                        setJobForm((f) => ({ ...f, requirements: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <label className="row">
                  <input
                    type="checkbox"
                    checked={jobForm.salaryVisible}
                    onChange={(e) =>
                      setJobForm((f) => ({ ...f, salaryVisible: e.target.checked }))
                    }
                  />
                  Show salary range publicly
                </label>

                <div>
                  <button type="submit" className="btn btn-primary" disabled={busy || !company}>
                    {editingJobId ? 'Save Changes' : 'Create Job Draft'}
                  </button>
                </div>
              </form>

              <div className="stack">
                {jobs.map((job) => (
                  <div key={job.id} className="card stack">
                    <div className="row-between">
                      <div>
                        <strong>{job.title}</strong>
                        <div className="muted" style={{ fontSize: '0.88rem' }}>
                          {job.location} · {job.employmentType} · {job.workplaceType}
                        </div>
                        {job.moderationNote && (
                          <div className="muted" style={{ fontSize: '0.84rem' }}>
                            Moderation note: {job.moderationNote}
                          </div>
                        )}
                      </div>
                      <StatusBadge status={job.status} />
                    </div>
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => startEditJob(job)}
                      >
                        Edit
                      </button>
                      {(job.status === 'DRAFT' ||
                        job.status === 'PAUSED' ||
                        job.status === 'REJECTED') && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => void handleJobLifecycle(job.id, 'publish')}
                        >
                          Publish / Submit
                        </button>
                      )}
                      {job.status === 'PUBLISHED' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy}
                          onClick={() => void handleJobLifecycle(job.id, 'pause')}
                        >
                          Pause
                        </button>
                      )}
                      {(job.status === 'PUBLISHED' || job.status === 'PAUSED') && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() =>
                            setConfirmState({
                              title: 'Close Job Posting',
                              description: `Close "${job.title}" so no new applications can be submitted?`,
                              confirmLabel: 'Close Job',
                              action: () => handleJobLifecycle(job.id, 'close'),
                            })
                          }
                        >
                          Close
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setSelectedJobId(job.id)
                          setTab('applications')
                        }}
                      >
                        View Applicants
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setConfirmState({
                            title: 'Archive Job Posting',
                            description: `Archive "${job.title}"?`,
                            confirmLabel: 'Archive',
                            action: async () => {
                              await apiRequest(`/api/v1/provider/jobs/${job.id}`, {
                                method: 'DELETE',
                              })
                              setJobs((prev) => prev.filter((j) => j.id !== job.id))
                              setFeedback('Job archived.')
                            },
                          })
                        }
                      >
                        Archive
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'applications' && (
            <div className="stack">
              <div className="card grid-2">
                <div className="field">
                  <label htmlFor="pipe-job">Job Posting</label>
                  <select
                    id="pipe-job"
                    className="select"
                    value={selectedJobId}
                    onChange={(e) =>
                      setSelectedJobId(e.target.value ? Number(e.target.value) : '')
                    }
                  >
                    <option value="">Select a job</option>
                    {jobs.map((job) => (
                      <option key={job.id} value={job.id}>
                        {job.title} ({job.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pipe-status">Stage Filter</label>
                  <select
                    id="pipe-status"
                    className="select"
                    value={appStatusFilter}
                    onChange={(e) =>
                      setAppStatusFilter(e.target.value as ApplicationStatus | '')
                    }
                  >
                    <option value="">All Stages</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="UNDER_REVIEW">Under Review</option>
                    <option value="SHORTLISTED">Shortlisted</option>
                    <option value="INTERVIEW">Interview</option>
                    <option value="OFFERED">Offered</option>
                    <option value="HIRED">Hired</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>
              </div>

              {appsLoading ? (
                <div className="card">Loading applicant pipeline...</div>
              ) : applications.length === 0 ? (
                <div className="empty-state">No applications match the selected job and filter.</div>
              ) : (
                applications.map((app) => (
                  <div key={app.id} className="card stack">
                    <div className="row-between">
                      <div>
                        <strong>{app.applicantName}</strong> ({app.applicantEmail})
                        <div className="muted" style={{ fontSize: '0.88rem' }}>
                          {app.applicantHeadline || 'Candidate'} ·{' '}
                          {app.applicantLocation || 'Location not listed'} · Resume:{' '}
                          {app.resumeFilenameSnapshot}
                        </div>
                      </div>
                      <StatusBadge status={app.status} />
                    </div>

                    {app.coverLetter && (
                      <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{app.coverLetter}</p>
                    )}

                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handleDownloadCandidateResume(app)}
                      >
                        Download Resume
                      </button>
                      {(
                        [
                          'UNDER_REVIEW',
                          'SHORTLISTED',
                          'INTERVIEW',
                          'OFFERED',
                          'HIRED',
                        ] as ApplicationStatus[]
                      ).map((target) => (
                        <button
                          key={target}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy || app.status === target || app.status === 'WITHDRAWN'}
                          onClick={() => void handleStageChange(app.id, target)}
                        >
                          {target.replace(/_/g, ' ')}
                        </button>
                      ))}
                      {app.status !== 'REJECTED' && app.status !== 'WITHDRAWN' && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() =>
                            setConfirmState({
                              title: 'Reject Candidate',
                              description: `Reject ${app.applicantName} for ${app.jobTitle}?`,
                              confirmLabel: 'Reject Candidate',
                              action: () => handleStageChange(app.id, 'REJECTED'),
                            })
                          }
                        >
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void toggleInterviewsPanel(app.id)}
                      >
                        {expandedInterviewAppId === app.id ? 'Hide Interviews' : 'Interviews'}
                      </button>
                    </div>

                    <div className="row">
                      <input
                        className="input"
                        placeholder="Private recruiter notes..."
                        value={notesDraft[app.id] ?? ''}
                        onChange={(e) =>
                          setNotesDraft((d) => ({ ...d, [app.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => void handleSaveNotes(app.id)}
                      >
                        Save Note
                      </button>
                    </div>

                    {expandedInterviewAppId === app.id && (
                      <div className="card stack" style={{ background: 'var(--bg)' }}>
                        <h4 style={{ margin: 0 }}>Interviews for {app.applicantName}</h4>
                        <form
                          className="stack"
                          onSubmit={(e) => void handleScheduleInterview(e, app.id)}
                        >
                          <div className="grid-2">
                            <select
                              className="select"
                              value={interviewForm.interviewType}
                              onChange={(e) =>
                                setInterviewForm((f) => ({
                                  ...f,
                                  interviewType: e.target.value as InterviewType,
                                }))
                              }
                            >
                              <option value="ONLINE">Online</option>
                              <option value="PHONE">Phone</option>
                              <option value="ONSITE">Onsite</option>
                            </select>
                            <input
                              className="input"
                              required
                              placeholder="Meeting link or address"
                              value={interviewForm.meetingLocationOrLink}
                              onChange={(e) =>
                                setInterviewForm((f) => ({
                                  ...f,
                                  meetingLocationOrLink: e.target.value,
                                }))
                              }
                            />
                            <input
                              type="datetime-local"
                              required
                              className="input"
                              aria-label="Start time"
                              value={interviewForm.scheduledStart}
                              onChange={(e) =>
                                setInterviewForm((f) => ({ ...f, scheduledStart: e.target.value }))
                              }
                            />
                            <input
                              type="datetime-local"
                              required
                              className="input"
                              aria-label="End time"
                              value={interviewForm.scheduledEnd}
                              onChange={(e) =>
                                setInterviewForm((f) => ({ ...f, scheduledEnd: e.target.value }))
                              }
                            />
                          </div>
                          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                            Schedule Interview
                          </button>
                        </form>

                        {(interviewsByApp[app.id] ?? []).map((iv) => (
                          <div key={iv.id} className="row-between">
                            <div>
                              <strong>{iv.interviewType}</strong> ·{' '}
                              {new Date(iv.scheduledStart).toLocaleString()} (
                              {(() => {
                                const safeLink = safeExternalUrl(iv.meetingLocationOrLink)
                                return safeLink ? (
                                  <a href={safeLink} target="_blank" rel="noopener noreferrer">
                                    {safeLink}
                                  </a>
                                ) : (
                                  iv.meetingLocationOrLink
                                )
                              })()}
                              )
                            </div>
                            <div className="row">
                              <StatusBadge status={iv.status} />
                              {iv.status !== 'COMPLETED' && iv.status !== 'CANCELLED' && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() =>
                                      void handleInterviewStatus(app.id, iv.id, 'COMPLETED')
                                    }
                                  >
                                    Complete
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={() =>
                                      void handleInterviewStatus(app.id, iv.id, 'CANCELLED')
                                    }
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        busy={busy}
        onConfirm={() => void runConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  )
}
