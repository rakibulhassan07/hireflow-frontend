import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiRequest, buildQueryString, cachedGet } from '../api/client.ts'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type {
  AccountStatus,
  AdminDashboardResponse,
  AuditLogCleanupResponse,
  AuditLogResponse,
  CompanyProviderResponse,
  JobCategoryResponse,
  JobProviderResponse,
  PageResponse,
  ReportResponse,
  ReportStatus,
  RoleType,
  UserResponse,
  VerificationStatus,
} from '../types/api.ts'

type AdminTab = 'overview' | 'users' | 'companies' | 'jobs' | 'reports' | 'audit'

interface PendingConfirm {
  title: string
  description: string
  confirmLabel: string
  danger?: boolean
  action: () => Promise<void>
}

export function AdminDashboardPage() {
  const [tab, setTab] = useState<AdminTab>('overview')
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null)
  const [users, setUsers] = useState<UserResponse[]>([])
  const [companies, setCompanies] = useState<CompanyProviderResponse[]>([])
  const [companyStatusFilter, setCompanyStatusFilter] = useState<VerificationStatus | ''>('')
  const [pendingJobs, setPendingJobs] = useState<JobProviderResponse[]>([])
  const [categories, setCategories] = useState<JobCategoryResponse[]>([])
  const [reports, setReports] = useState<ReportResponse[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogResponse[]>([])

  // Filters & drafts
  const [userKeyword, setUserKeyword] = useState('')
  const [debouncedUserKeyword, setDebouncedUserKeyword] = useState('')
  const [userRole, setUserRole] = useState<RoleType | ''>('')
  const [userStatus, setUserStatus] = useState<AccountStatus | ''>('')
  const [reportFilter, setReportFilter] = useState<ReportStatus | ''>('')
  const [newCategoryName, setNewCategoryName] = useState('')
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({})

  const [companiesLoaded, setCompaniesLoaded] = useState(false)
  const [auditLoaded, setAuditLoaded] = useState(false)

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedUserKeyword(userKeyword.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [userKeyword])

  const loadDashboard = useCallback(async (force = false) => {
    try {
      const dashRes = await cachedGet<AdminDashboardResponse>('/api/v1/admin/dashboard', {
        ttlMs: 15_000,
        force,
      })
      setDashboard(dashRes)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadUsers = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const qs = buildQueryString({
          keyword: debouncedUserKeyword,
          role: userRole,
          status: userStatus,
          page: 0,
          size: 50,
        })
        const res = await cachedGet<PageResponse<UserResponse>>(`/api/v1/admin/users${qs}`, {
          ttlMs: 15_000,
          signal,
        })
        setUsers(res.content)
      } catch (err) {
        if (signal?.aborted) return
        setError(err instanceof Error ? err.message : 'Failed to load users.')
      }
    },
    [debouncedUserKeyword, userRole, userStatus],
  )

  const loadCompanies = useCallback(
    async (force = false) => {
      try {
        const res = await cachedGet<PageResponse<CompanyProviderResponse>>(
          `/api/v1/admin/companies${buildQueryString({ status: companyStatusFilter, page: 0, size: 50 })}`,
          { ttlMs: 15_000, force },
        )
        setCompanies(res?.content ?? [])
        setCompaniesLoaded(true)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load companies.')
      }
    },
    [companyStatusFilter],
  )

  const loadJobsAndCategories = useCallback(async (force = false) => {
    try {
      const [jobsRes, catRes] = await Promise.all([
        cachedGet<PageResponse<JobProviderResponse>>('/api/v1/admin/jobs/pending?page=0&size=50', {
          ttlMs: 15_000,
          force,
        }),
        cachedGet<JobCategoryResponse[]>('/api/v1/admin/jobs/categories', {
          ttlMs: 30_000,
          force,
        }),
      ])
      setPendingJobs(jobsRes?.content ?? [])
      setCategories(Array.isArray(catRes) ? catRes : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load jobs and categories.')
    }
  }, [])

  const loadReports = useCallback(
    async (force = false) => {
      try {
        const repRes = await cachedGet<PageResponse<ReportResponse>>(
          `/api/v1/admin/reports${buildQueryString({ status: reportFilter, page: 0, size: 50 })}`,
          { ttlMs: 15_000, force },
        )
        setReports(repRes?.content ?? [])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load reports.')
      }
    },
    [reportFilter],
  )

  const loadAuditLogs = useCallback(async (force = false) => {
    try {
      const auditRes = await cachedGet<PageResponse<AuditLogResponse>>(
        '/api/v1/admin/audit-logs?page=0&size=20',
        { ttlMs: 15_000, force },
      )
      setAuditLogs(auditRes?.content ?? [])
      setAuditLoaded(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs.')
    }
  }, [])

  const loadCore = useCallback(async () => {
    await loadDashboard(true)
    if (tab === 'audit') {
      await loadAuditLogs(true)
    } else if (tab === 'companies') {
      await loadCompanies(true)
    } else if (tab === 'jobs') {
      await loadJobsAndCategories(true)
    } else if (tab === 'reports') {
      await loadReports(true)
    }
  }, [loadAuditLogs, loadCompanies, loadDashboard, loadJobsAndCategories, loadReports, tab])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  useEffect(() => {
    if (tab !== 'users') return
    const controller = new AbortController()
    void loadUsers(controller.signal)
    return () => controller.abort()
  }, [tab, loadUsers])

  useEffect(() => {
    if (tab === 'companies') void loadCompanies()
    else if (tab === 'jobs') void loadJobsAndCategories()
    else if (tab === 'reports') void loadReports()
    else if (tab === 'audit') void loadAuditLogs()
  }, [tab, loadCompanies, loadJobsAndCategories, loadReports, loadAuditLogs])

  const handleUserStatus = async (userId: number, accountStatus: AccountStatus, reason: string) => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<UserResponse>(`/api/v1/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ accountStatus, reason }),
      })
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
      setFeedback(`User status updated to ${accountStatus}.`)
      void loadCore()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.')
    } finally {
      setBusy(false)
    }
  }

  const handleCompanyDecision = async (companyId: number, status: 'VERIFIED' | 'REJECTED') => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<CompanyProviderResponse>(
        `/api/v1/admin/companies/${companyId}/verification`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            notes: reviewNotes[`company-${companyId}`]?.trim() || null,
          }),
        },
      )
      setCompanies((prev) =>
        companyStatusFilter && companyStatusFilter !== updated.verificationStatus
          ? prev.filter((c) => c.id !== companyId)
          : prev.map((c) => (c.id === companyId ? updated : c)),
      )
      setFeedback(`Company marked ${status}.`)
      void loadCore()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process company decision.')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteAuditLog = async (logId: number) => {
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/api/v1/admin/audit-logs/${logId}`, { method: 'DELETE' })
      setFeedback('Audit log deleted.')
      await loadCore()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete audit log.')
    } finally {
      setBusy(false)
    }
  }

  const handleCleanupAuditLogs = async (params: { olderThanDays?: number; keepLatest?: number }) => {
    setBusy(true)
    setError('')
    try {
      const qs = buildQueryString(params)
      const res = await apiRequest<AuditLogCleanupResponse>(`/api/v1/admin/audit-logs/cleanup${qs}`, {
        method: 'DELETE',
      })
      setFeedback(res.message)
      await loadCore()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clean up audit logs.')
    } finally {
      setBusy(false)
    }
  }

  const handleJobDecision = async (jobId: number, status: 'PUBLISHED' | 'REJECTED') => {
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/api/v1/admin/jobs/${jobId}/moderation`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          moderationNote: reviewNotes[`job-${jobId}`]?.trim() || null,
        }),
      })
      setPendingJobs((prev) => prev.filter((j) => j.id !== jobId))
      setFeedback(`Job moderation status set to ${status}.`)
      void loadCore()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to moderate job.')
    } finally {
      setBusy(false)
    }
  }

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault()
    if (!newCategoryName.trim()) return
    setBusy(true)
    setError('')
    try {
      const created = await apiRequest<JobCategoryResponse>('/api/v1/admin/jobs/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName.trim() }),
      })
      setCategories((prev) => [...prev, created])
      setNewCategoryName('')
      setFeedback(`Category "${created.name}" created.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.')
    } finally {
      setBusy(false)
    }
  }

  const handleToggleCategory = async (cat: JobCategoryResponse) => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<JobCategoryResponse>(
        `/api/v1/admin/jobs/categories/${cat.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !cat.active }),
        },
      )
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
      setFeedback(`Category "${updated.name}" is now ${updated.active ? 'active' : 'inactive'}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update category.')
    } finally {
      setBusy(false)
    }
  }

  const handleReportResolution = async (reportId: number, status: ReportStatus) => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<ReportResponse>(`/api/v1/admin/reports/${reportId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolutionNote: reviewNotes[`report-${reportId}`]?.trim() || null,
        }),
      })
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      setFeedback(`Report updated to ${status}.`)
      void loadCore()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve report.')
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

  return (
    <div className="section stack">
      <div>
        <h1 style={{ margin: 0 }}>Admin Governance Console</h1>
        <p className="muted" style={{ margin: '0.25rem 0 0' }}>
          Platform metrics, user governance, verification approvals, moderation, reports, and audit logs.
        </p>
      </div>

      <div className="tabs" role="tablist" aria-label="Admin sections">
        {(
          [
            ['overview', 'Overview'],
            ['users', `Users (${users.length > 0 ? users.length : (dashboard?.totalUsers ?? 0)})`],
            [
              'companies',
              `Companies (${companiesLoaded ? companies.length : (dashboard?.totalCompanies ?? 0)})`,
            ],
            ['jobs', `Jobs & Categories (${dashboard?.pendingJobs ?? pendingJobs.length})`],
            ['reports', `Reports (${dashboard?.openReports ?? reports.length})`],
            ['audit', auditLoaded ? `Audit Logs (${auditLogs.length})` : 'Audit Logs'],
          ] as [AdminTab, string][]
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
        <div className="card">Loading admin console...</div>
      ) : (
        <>
          {tab === 'overview' && dashboard && (
            <div className="grid-4">
              <div className="card kpi-card">
                <span className="kpi-label">Total Users</span>
                <span className="kpi-value">{dashboard.totalUsers}</span>
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  {dashboard.activeUsers} active · {dashboard.suspendedUsers} suspended
                </span>
              </div>
              <div className="card kpi-card">
                <span className="kpi-label">Pending Companies</span>
                <span className="kpi-value">{dashboard.pendingCompanies}</span>
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  {dashboard.verifiedCompanies} verified / {dashboard.totalCompanies} total
                </span>
              </div>
              <div className="card kpi-card">
                <span className="kpi-label">Pending Jobs</span>
                <span className="kpi-value">{dashboard.pendingJobs}</span>
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  {dashboard.publishedJobs} published / {dashboard.totalJobs} total
                </span>
              </div>
              <div className="card kpi-card">
                <span className="kpi-label">Open Reports</span>
                <span className="kpi-value">{dashboard.openReports}</span>
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  {dashboard.totalApplications} total applications
                </span>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="stack">
              <div className="card grid-3">
                <input
                  className="input"
                  placeholder="Search name or email..."
                  aria-label="Search users"
                  value={userKeyword}
                  onChange={(e) => setUserKeyword(e.target.value)}
                />
                <select
                  className="select"
                  aria-label="Filter by role"
                  value={userRole}
                  onChange={(e) => setUserRole(e.target.value as RoleType | '')}
                >
                  <option value="">All Roles</option>
                  <option value="APPLICANT">Applicant</option>
                  <option value="JOB_PROVIDER">Job Provider</option>
                  <option value="ADMIN">Admin</option>
                </select>
                <select
                  className="select"
                  aria-label="Filter by account status"
                  value={userStatus}
                  onChange={(e) => setUserStatus(e.target.value as AccountStatus | '')}
                >
                  <option value="">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>

              <div className="card table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <strong>
                            {u.firstName} {u.lastName}
                          </strong>
                          <div className="muted" style={{ fontSize: '0.82rem' }}>
                            {u.email}
                          </div>
                        </td>
                        <td>{u.role}</td>
                        <td>
                          <StatusBadge status={u.accountStatus} />
                        </td>
                        <td>
                          {u.role !== 'ADMIN' && (
                            <>
                              {u.accountStatus === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmState({
                                      title: 'Suspend Account',
                                      description: `Suspend ${u.email}? They will no longer be able to sign in or perform actions.`,
                                      confirmLabel: 'Suspend User',
                                      action: () =>
                                        handleUserStatus(u.id, 'SUSPENDED', 'Suspended by admin'),
                                    })
                                  }
                                >
                                  Suspend
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleUserStatus(u.id, 'ACTIVE', 'Reactivated by admin')
                                  }
                                >
                                  Reactivate
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'companies' && (
            <div className="stack">
              <div className="card row">
                <label htmlFor="comp-status-filter" style={{ fontWeight: 600 }}>
                  Filter Status:
                </label>
                <select
                  id="comp-status-filter"
                  className="select"
                  style={{ maxWidth: 220 }}
                  value={companyStatusFilter}
                  onChange={(e) =>
                    setCompanyStatusFilter(e.target.value as VerificationStatus | '')
                  }
                >
                  <option value="">All Companies</option>
                  <option value="PENDING">Pending Review</option>
                  <option value="UNVERIFIED">Unverified</option>
                  <option value="VERIFIED">Verified</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>

              {companies.length === 0 ? (
                <div className="empty-state">No companies match the selected filter.</div>
              ) : (
                companies.map((c) => (
                  <div key={c.id} className="card stack">
                    <div className="row-between">
                      <div>
                        <strong>{c.name}</strong>{' '}
                        <span className="muted" style={{ fontSize: '0.82rem' }}>
                          ({c.slug})
                        </span>
                        <div className="muted" style={{ fontSize: '0.88rem' }}>
                          {c.industry || 'General'} · {c.headquarters || 'No HQ'} ·{' '}
                          {c.contactEmail || 'No email'}
                        </div>
                      </div>
                      <StatusBadge status={c.verificationStatus} />
                    </div>
                    {c.description && <p style={{ margin: 0 }}>{c.description}</p>}
                    {c.rejectionReason && (
                      <div className="muted" style={{ fontSize: '0.84rem' }}>
                        Previous rejection note: {c.rejectionReason}
                      </div>
                    )}
                    <input
                      className="input"
                      placeholder="Review note / reason (required if rejecting)..."
                      value={reviewNotes[`company-${c.id}`] ?? ''}
                      onChange={(e) =>
                        setReviewNotes((n) => ({ ...n, [`company-${c.id}`]: e.target.value }))
                      }
                    />
                    <div className="row">
                      {c.verificationStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => void handleCompanyDecision(c.id, 'VERIFIED')}
                        >
                          Approve & Verify
                        </button>
                      )}
                      {c.verificationStatus !== 'REJECTED' && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() =>
                            setConfirmState({
                              title: 'Reject Company Verification',
                              description: `Reject verification for "${c.name}"? Make sure a review note is entered.`,
                              confirmLabel: 'Reject Company',
                              action: () => handleCompanyDecision(c.id, 'REJECTED'),
                            })
                          }
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'jobs' && (
            <div className="stack">
              <div className="card stack">
                <h2 style={{ margin: 0 }}>Job Moderation Queue</h2>
                {pendingJobs.length === 0 ? (
                  <div className="empty-state">No jobs awaiting moderation.</div>
                ) : (
                  pendingJobs.map((job) => (
                    <div key={job.id} className="card stack" style={{ background: 'var(--bg)' }}>
                      <div className="row-between">
                        <div>
                          <strong>{job.title}</strong> · {job.companyName}
                          <div className="muted" style={{ fontSize: '0.86rem' }}>
                            {job.location} · {job.employmentType} · {job.workplaceType}
                          </div>
                        </div>
                        <StatusBadge status={job.status} />
                      </div>
                      <input
                        className="input"
                        placeholder="Moderation note..."
                        value={reviewNotes[`job-${job.id}`] ?? ''}
                        onChange={(e) =>
                          setReviewNotes((n) => ({ ...n, [`job-${job.id}`]: e.target.value }))
                        }
                      />
                      <div className="row">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => void handleJobDecision(job.id, 'PUBLISHED')}
                        >
                          Approve & Publish
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() =>
                            setConfirmState({
                              title: 'Reject Job Posting',
                              description: `Reject "${job.title}" by ${job.companyName}?`,
                              confirmLabel: 'Reject Job',
                              action: () => handleJobDecision(job.id, 'REJECTED'),
                            })
                          }
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="card stack">
                <h2 style={{ margin: 0 }}>Job Categories</h2>
                <form className="row" onSubmit={handleCreateCategory}>
                  <input
                    className="input"
                    required
                    placeholder="New category name (e.g. Cloud Engineering)"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    Add Category
                  </button>
                </form>
                <div className="stack">
                  {categories.map((cat) => (
                    <div key={cat.id} className="row-between">
                      <div>
                        <strong>{cat.name}</strong>{' '}
                        <span className="muted" style={{ fontSize: '0.84rem' }}>
                          ({cat.slug})
                        </span>
                      </div>
                      <div className="row">
                        <StatusBadge status={cat.active ? 'ACTIVE' : 'INACTIVE'} />
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy}
                          onClick={() => void handleToggleCategory(cat)}
                        >
                          {cat.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="stack">
              <div className="card row">
                <label htmlFor="rep-filter" style={{ fontWeight: 600 }}>
                  Filter Status:
                </label>
                <select
                  id="rep-filter"
                  className="select"
                  style={{ maxWidth: 220 }}
                  value={reportFilter}
                  onChange={(e) => setReportFilter(e.target.value as ReportStatus | '')}
                >
                  <option value="">All Reports</option>
                  <option value="OPEN">Open</option>
                  <option value="UNDER_REVIEW">Under Review</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="DISMISSED">Dismissed</option>
                </select>
              </div>

              {reports.length === 0 ? (
                <div className="empty-state">No reports found.</div>
              ) : (
                reports.map((rep) => (
                  <div key={rep.id} className="card stack">
                    <div className="row-between">
                      <div>
                        <strong>
                          {rep.targetType} #{rep.targetId} — {rep.reason}
                        </strong>
                        <div className="muted" style={{ fontSize: '0.86rem' }}>
                          Reported by {rep.reporterEmail} ·{' '}
                          {new Date(rep.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <StatusBadge status={rep.status} />
                    </div>
                    {rep.details && <p style={{ margin: 0 }}>{rep.details}</p>}
                    <input
                      className="input"
                      placeholder="Resolution note..."
                      value={reviewNotes[`report-${rep.id}`] ?? rep.resolutionNote ?? ''}
                      onChange={(e) =>
                        setReviewNotes((n) => ({ ...n, [`report-${rep.id}`]: e.target.value }))
                      }
                    />
                    <div className="row">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => void handleReportResolution(rep.id, 'UNDER_REVIEW')}
                      >
                        Mark Under Review
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void handleReportResolution(rep.id, 'RESOLVED')}
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => void handleReportResolution(rep.id, 'DISMISSED')}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'audit' && (
            <div className="stack">
              <div className="card row-between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
                <span className="muted" style={{ fontSize: '0.88rem' }}>
                  Showing latest 20 audit logs. Entries older than 10 days are purged automatically.
                </span>
                <div className="row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={() =>
                      setConfirmState({
                        title: 'Delete Logs Older Than 10 Days',
                        description:
                          'Delete all audit log entries created more than 10 days ago from the database?',
                        confirmLabel: 'Delete Expired Logs',
                        action: () => handleCleanupAuditLogs({ olderThanDays: 10 }),
                      })
                    }
                  >
                    Delete &gt; 10 Days
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busy}
                    onClick={() =>
                      setConfirmState({
                        title: 'Keep Only Latest 20 Logs',
                        description:
                          'Keep only the newest 20 audit log entries and permanently delete all older entries from the database?',
                        confirmLabel: 'Prune Older Logs',
                        action: () => handleCleanupAuditLogs({ keepLatest: 20 }),
                      })
                    }
                  >
                    Keep Latest 20 (Delete Others)
                  </button>
                </div>
              </div>

              <div className="card table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Target</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{new Date(log.createdAt).toLocaleString()}</td>
                        <td>
                          {log.actorEmail}{' '}
                          <span className="muted" style={{ fontSize: '0.8rem' }}>
                            ({log.actorRole})
                          </span>
                        </td>
                        <td>
                          <code>{log.action}</code>
                        </td>
                        <td>
                          {log.targetType}
                          {log.targetId != null ? ` #${log.targetId}` : ''}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={busy}
                            onClick={() =>
                              setConfirmState({
                                title: 'Delete Audit Log',
                                description: `Delete audit log #${log.id} (${log.action})?`,
                                confirmLabel: 'Delete Log',
                                action: () => handleDeleteAuditLog(log.id),
                              })
                            }
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        danger={confirmState?.danger ?? true}
        busy={busy}
        onConfirm={() => void runConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  )
}
