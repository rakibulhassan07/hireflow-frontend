import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiDownloadBlob, apiRequest, cachedGet } from '../api/client.ts'
import { useAuth } from '../auth/AuthContext.tsx'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { StatusBadge } from '../components/StatusBadge.tsx'
import { safeExternalUrl } from '../utils/url.ts'
import type {
  ApplicantProfileResponse,
  ApplicationApplicantResponse,
  AvailabilityStatus,
  InterviewResponse,
  MessageResponse,
  PageResponse,
  ProficiencyLevel,
  ResumeResponse,
  SavedJobResponse,
} from '../types/api.ts'

type ApplicantTab =
  | 'overview'
  | 'profile'
  | 'resumes'
  | 'applications'
  | 'saved'
  | 'interviews'
  | 'account'

interface PendingConfirm {
  title: string
  description: string
  confirmLabel: string
  action: () => Promise<void>
}

export function ApplicantDashboardPage() {
  const { user, refreshUser } = useAuth()
  const [tab, setTab] = useState<ApplicantTab>('overview')

  const [profile, setProfile] = useState<ApplicantProfileResponse | null>(null)
  const [resumes, setResumes] = useState<ResumeResponse[]>([])
  const [applications, setApplications] = useState<ApplicationApplicantResponse[]>([])
  const [savedJobs, setSavedJobs] = useState<SavedJobResponse[]>([])
  const [interviews, setInterviews] = useState<InterviewResponse[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null)

  // Profile form fields
  const [headline, setHeadline] = useState('')
  const [summary, setSummary] = useState('')
  const [location, setLocation] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [expectedSalary, setExpectedSalary] = useState('')
  const [yearsOfExperience, setYearsOfExperience] = useState('')
  const [availability, setAvailability] = useState<AvailabilityStatus>('IMMEDIATELY_AVAILABLE')
  const [portfolioUrl, setPortfolioUrl] = useState('')
  const [linkedinUrl, setLinkedinUrl] = useState('')
  const [githubUrl, setGithubUrl] = useState('')

  // Sub-section forms
  const [eduForm, setEduForm] = useState({
    institution: '',
    degree: '',
    fieldOfStudy: '',
    startDate: '',
    endDate: '',
    isCurrent: false,
    grade: '',
  })
  const [expForm, setExpForm] = useState({
    companyName: '',
    jobTitle: '',
    location: '',
    employmentType: 'FULL_TIME',
    startDate: '',
    endDate: '',
    isCurrent: false,
    description: '',
  })
  const [skillForm, setSkillForm] = useState<{
    skillName: string
    proficiencyLevel: ProficiencyLevel
    yearsOfExperience: string
  }>({
    skillName: '',
    proficiencyLevel: 'INTERMEDIATE',
    yearsOfExperience: '',
  })
  const [certForm, setCertForm] = useState({
    name: '',
    issuingOrganization: '',
    issueDate: '',
    credentialId: '',
    credentialUrl: '',
  })

  // Resume upload
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [makeDefaultResume, setMakeDefaultResume] = useState(true)

  // Account settings
  const [firstName, setFirstName] = useState(user?.firstName ?? '')
  const [lastName, setLastName] = useState(user?.lastName ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  const syncProfileForm = useCallback((p: ApplicantProfileResponse | null) => {
    if (!p) {
      setHeadline('')
      setSummary('')
      setLocation('')
      setDateOfBirth('')
      setExpectedSalary('')
      setYearsOfExperience('')
      setAvailability('IMMEDIATELY_AVAILABLE')
      setPortfolioUrl('')
      setLinkedinUrl('')
      setGithubUrl('')
      return
    }
    setHeadline(p.headline ?? '')
    setSummary(p.summary ?? '')
    setLocation(p.location ?? '')
    setDateOfBirth(p.dateOfBirth ?? '')
    setExpectedSalary(p.expectedSalary != null ? String(p.expectedSalary) : '')
    setYearsOfExperience(p.yearsOfExperience != null ? String(p.yearsOfExperience) : '')
    setAvailability(p.availability ?? 'IMMEDIATELY_AVAILABLE')
    setPortfolioUrl(p.portfolioUrl ?? '')
    setLinkedinUrl(p.linkedinUrl ?? '')
    setGithubUrl(p.githubUrl ?? '')
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [profileRes, resumesRes, appsRes, savedRes, interviewsRes] = await Promise.all([
        cachedGet<ApplicantProfileResponse>('/api/v1/applicants/me/profile', { ttlMs: 15_000 }).catch(
          (err: unknown) => {
            if (err instanceof ApiError && err.status === 404) {
              return null
            }
            throw err
          },
        ),
        cachedGet<ResumeResponse[]>('/api/v1/applicants/me/resumes', { ttlMs: 15_000 }).catch(
          () => [],
        ),
        cachedGet<PageResponse<ApplicationApplicantResponse>>(
          '/api/v1/applicants/me/applications?page=0&size=50',
          { ttlMs: 15_000 },
        ),
        cachedGet<PageResponse<SavedJobResponse>>(
          '/api/v1/applicants/me/saved-jobs?page=0&size=50',
          { ttlMs: 15_000 },
        ),
        cachedGet<InterviewResponse[]>('/api/v1/applicants/me/interviews', { ttlMs: 15_000 }),
      ])
      setProfile(profileRes)
      syncProfileForm(profileRes)
      setResumes(Array.isArray(resumesRes) ? resumesRes : [])
      setApplications(appsRes?.content ?? [])
      setSavedJobs(savedRes?.content ?? [])
      setInterviews(Array.isArray(interviewsRes) ? interviewsRes : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applicant workspace.')
    } finally {
      setLoading(false)
    }
  }, [syncProfileForm])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName)
      setLastName(user.lastName)
      setPhone(user.phone ?? '')
    }
  }, [user])

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const payload = {
        headline: headline.trim() || null,
        summary: summary.trim() || null,
        location: location.trim() || null,
        dateOfBirth: dateOfBirth || null,
        expectedSalary: expectedSalary ? Number(expectedSalary) : null,
        yearsOfExperience: yearsOfExperience ? Number(yearsOfExperience) : null,
        availability,
        portfolioUrl: portfolioUrl.trim() || null,
        linkedinUrl: linkedinUrl.trim() || null,
        githubUrl: githubUrl.trim() || null,
      }
      const saved = await apiRequest<ApplicantProfileResponse>('/api/v1/applicants/me/profile', {
        method: profile ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      })
      setProfile(saved)
      syncProfileForm(saved)
      setFeedback(profile ? 'Profile updated.' : 'Profile created.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.')
    } finally {
      setBusy(false)
    }
  }

  const refreshProfile = useCallback(async () => {
    const updated = await apiRequest<ApplicantProfileResponse>('/api/v1/applicants/me/profile')
    setProfile(updated)
    syncProfileForm(updated)
    return updated
  }, [syncProfileForm])

  const handleAddEducation = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/v1/applicants/me/profile/educations', {
        method: 'POST',
        body: JSON.stringify({
          institution: eduForm.institution.trim(),
          degree: eduForm.degree.trim(),
          fieldOfStudy: eduForm.fieldOfStudy.trim() || null,
          startDate: eduForm.startDate,
          endDate: eduForm.isCurrent || !eduForm.endDate ? null : eduForm.endDate,
          isCurrent: eduForm.isCurrent,
          grade: eduForm.grade.trim() || null,
        }),
      })
      await refreshProfile()
      setEduForm({
        institution: '',
        degree: '',
        fieldOfStudy: '',
        startDate: '',
        endDate: '',
        isCurrent: false,
        grade: '',
      })
      setFeedback('Education added.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add education.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddExperience = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/v1/applicants/me/profile/experiences', {
        method: 'POST',
        body: JSON.stringify({
          companyName: expForm.companyName.trim(),
          jobTitle: expForm.jobTitle.trim(),
          location: expForm.location.trim() || null,
          employmentType: expForm.employmentType || null,
          startDate: expForm.startDate,
          endDate: expForm.isCurrent || !expForm.endDate ? null : expForm.endDate,
          isCurrent: expForm.isCurrent,
          description: expForm.description.trim() || null,
        }),
      })
      await refreshProfile()
      setExpForm({
        companyName: '',
        jobTitle: '',
        location: '',
        employmentType: 'FULL_TIME',
        startDate: '',
        endDate: '',
        isCurrent: false,
        description: '',
      })
      setFeedback('Experience added.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add experience.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddSkill = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/v1/applicants/me/profile/skills', {
        method: 'POST',
        body: JSON.stringify({
          skillName: skillForm.skillName.trim(),
          proficiencyLevel: skillForm.proficiencyLevel,
          yearsOfExperience: skillForm.yearsOfExperience
            ? Number(skillForm.yearsOfExperience)
            : null,
        }),
      })
      await refreshProfile()
      setSkillForm({ skillName: '', proficiencyLevel: 'INTERMEDIATE', yearsOfExperience: '' })
      setFeedback('Skill added.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add skill.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddCertification = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/v1/applicants/me/profile/certifications', {
        method: 'POST',
        body: JSON.stringify({
          name: certForm.name.trim(),
          issuingOrganization: certForm.issuingOrganization.trim(),
          issueDate: certForm.issueDate || null,
          credentialId: certForm.credentialId.trim() || null,
          credentialUrl: certForm.credentialUrl.trim() || null,
        }),
      })
      await refreshProfile()
      setCertForm({
        name: '',
        issuingOrganization: '',
        issueDate: '',
        credentialId: '',
        credentialUrl: '',
      })
      setFeedback('Certification added.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add certification.')
    } finally {
      setBusy(false)
    }
  }

  const removeSubItem = (label: string, path: string) => {
    setConfirmState({
      title: `Remove ${label}`,
      description: `Are you sure you want to remove this ${label.toLowerCase()} entry from your profile?`,
      confirmLabel: 'Remove',
      action: async () => {
        await apiRequest(path, { method: 'DELETE' })
        await refreshProfile()
        setFeedback(`${label} removed.`)
      },
    })
  }

  const handleUploadResume = async (e: FormEvent) => {
    e.preventDefault()
    if (!resumeFile) {
      setError('Select a PDF or DOCX resume file first.')
      return
    }
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const formData = new FormData()
      formData.append('file', resumeFile)
      const uploaded = await apiRequest<ResumeResponse>(
        `/api/v1/applicants/me/resumes?isDefault=${String(makeDefaultResume)}`,
        {
          method: 'POST',
          body: formData,
        },
      )
      setResumes((prev) =>
        uploaded.isDefault
          ? [uploaded, ...prev.map((r) => ({ ...r, isDefault: false }))]
          : [uploaded, ...prev],
      )
      setResumeFile(null)
      setFeedback('Resume uploaded.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resume upload failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleSetDefaultResume = async (resumeId: number) => {
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest<ResumeResponse>(
        `/api/v1/applicants/me/resumes/${resumeId}/default`,
        { method: 'PATCH' },
      )
      setResumes((prev) => prev.map((r) => ({ ...r, isDefault: r.id === updated.id })))
      setFeedback('Default resume updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update default resume.')
    } finally {
      setBusy(false)
    }
  }

  const handleDownloadResume = async (resume: ResumeResponse) => {
    try {
      await apiDownloadBlob(`/api/v1/resumes/${resume.id}/download`, resume.originalFilename)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download resume.')
    }
  }

  const handleSaveAccount = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await apiRequest('/api/v1/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim() || null,
        }),
      })
      await refreshUser()
      setFeedback('Account details updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account.')
    } finally {
      setBusy(false)
    }
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const res = await apiRequest<MessageResponse>('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setFeedback(res.message || 'Password updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password.')
    } finally {
      setBusy(false)
    }
  }

  const runConfirm = async () => {
    if (!confirmState) return
    setBusy(true)
    setError('')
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

  const completeness = profile?.completenessScore ?? 0

  return (
    <div className="section stack">
      <div className="row-between">
        <div>
          <h1 style={{ margin: 0 }}>Candidate Workspace</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Manage your profile, resumes, applications, saved jobs, and upcoming interviews.
          </p>
        </div>
        <Link to="/jobs" className="btn btn-primary">
          Browse Jobs
        </Link>
      </div>

      <div className="tabs" role="tablist" aria-label="Applicant workspace sections">
        {(
          [
            ['overview', 'Overview'],
            ['profile', 'Profile & Skills'],
            ['resumes', `Resumes (${resumes.length})`],
            ['applications', `Applications (${applications.length})`],
            ['saved', `Saved Jobs (${savedJobs.length})`],
            ['interviews', `Interviews (${interviews.length})`],
            ['account', 'Account'],
          ] as [ApplicantTab, string][]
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
        <div className="card">Loading your workspace...</div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="stack">
              <div className="card stack">
                <div className="row-between">
                  <div>
                    <h2 style={{ margin: 0 }}>Profile Completeness</h2>
                    <p className="muted" style={{ margin: '0.2rem 0 0' }}>
                      {profile
                        ? `${completeness}% complete — complete your headline, summary, education, experience, and skills.`
                        : 'You have not created your applicant profile yet.'}
                    </p>
                  </div>
                  <strong>{completeness}%</strong>
                </div>
                <div className="progress-track" aria-label="Profile completeness">
                  <div className="progress-fill" style={{ width: `${completeness}%` }} />
                </div>
                {!profile && (
                  <div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setTab('profile')}
                    >
                      Create Applicant Profile
                    </button>
                  </div>
                )}
              </div>

              <div className="grid-4">
                <div className="card kpi-card">
                  <span className="kpi-label">Applications</span>
                  <span className="kpi-value">{applications.length}</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-label">Interviews</span>
                  <span className="kpi-value">{interviews.length}</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-label">Saved Jobs</span>
                  <span className="kpi-value">{savedJobs.length}</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-label">Resumes</span>
                  <span className="kpi-value">{resumes.length}</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="stack">
              <form className="card stack" onSubmit={handleSaveProfile}>
                <h2 style={{ margin: 0 }}>
                  {profile ? 'Edit Applicant Profile' : 'Create Applicant Profile'}
                </h2>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="prof-headline">Professional Headline</label>
                    <input
                      id="prof-headline"
                      className="input"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g. Senior Java & Spring Boot Engineer"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prof-location">Location</label>
                    <input
                      id="prof-location"
                      className="input"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Dhaka, Bangladesh"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prof-exp">Years of Experience</label>
                    <input
                      id="prof-exp"
                      type="number"
                      min="0"
                      className="input"
                      value={yearsOfExperience}
                      onChange={(e) => setYearsOfExperience(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prof-salary">Expected Salary (Annual)</label>
                    <input
                      id="prof-salary"
                      type="number"
                      min="0"
                      className="input"
                      value={expectedSalary}
                      onChange={(e) => setExpectedSalary(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prof-avail">Availability</label>
                    <select
                      id="prof-avail"
                      className="select"
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                    >
                      <option value="IMMEDIATELY_AVAILABLE">Immediately Available</option>
                      <option value="AVAILABLE_WITHIN_TWO_WEEKS">Within Two Weeks</option>
                      <option value="AVAILABLE_WITHIN_ONE_MONTH">Within One Month</option>
                      <option value="NOT_AVAILABLE">Not Available</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="prof-dob">Date of Birth</label>
                    <input
                      id="prof-dob"
                      type="date"
                      className="input"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prof-linkedin">LinkedIn URL</label>
                    <input
                      id="prof-linkedin"
                      type="url"
                      className="input"
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prof-github">GitHub / Portfolio URL</label>
                    <input
                      id="prof-github"
                      type="url"
                      className="input"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="prof-summary">Summary</label>
                  <textarea
                    id="prof-summary"
                    className="textarea"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                  />
                </div>
                <div className="row">
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? 'Saving...' : profile ? 'Update Profile' : 'Create Profile'}
                  </button>
                </div>
              </form>

              {profile && (
                <div className="grid-2">
                  {/* Skills */}
                  <div className="card stack">
                    <h3 style={{ margin: 0 }}>Skills</h3>
                    <form className="stack" onSubmit={handleAddSkill}>
                      <div className="grid-2">
                        <input
                          className="input"
                          required
                          placeholder="Skill name (e.g. Spring Boot)"
                          value={skillForm.skillName}
                          onChange={(e) =>
                            setSkillForm((f) => ({ ...f, skillName: e.target.value }))
                          }
                        />
                        <select
                          className="select"
                          value={skillForm.proficiencyLevel}
                          onChange={(e) =>
                            setSkillForm((f) => ({
                              ...f,
                              proficiencyLevel: e.target.value as ProficiencyLevel,
                            }))
                          }
                        >
                          <option value="BEGINNER">Beginner</option>
                          <option value="INTERMEDIATE">Intermediate</option>
                          <option value="ADVANCED">Advanced</option>
                          <option value="EXPERT">Expert</option>
                        </select>
                      </div>
                      <div className="row">
                        <input
                          type="number"
                          min="0"
                          className="input"
                          style={{ maxWidth: 140 }}
                          placeholder="Years"
                          value={skillForm.yearsOfExperience}
                          onChange={(e) =>
                            setSkillForm((f) => ({ ...f, yearsOfExperience: e.target.value }))
                          }
                        />
                        <button type="submit" className="btn btn-secondary" disabled={busy}>
                          Add Skill
                        </button>
                      </div>
                    </form>
                    <div className="stack">
                      {profile.skills.map((skill) => (
                        <div key={skill.id} className="row-between">
                          <span>
                            <strong>{skill.skillName}</strong> · {skill.proficiencyLevel}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              removeSubItem(
                                'Skill',
                                `/api/v1/applicants/me/profile/skills/${skill.id}`,
                              )
                            }
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Education */}
                  <div className="card stack">
                    <h3 style={{ margin: 0 }}>Education</h3>
                    <form className="stack" onSubmit={handleAddEducation}>
                      <input
                        className="input"
                        required
                        placeholder="Institution"
                        value={eduForm.institution}
                        onChange={(e) => setEduForm((f) => ({ ...f, institution: e.target.value }))}
                      />
                      <div className="grid-2">
                        <input
                          className="input"
                          required
                          placeholder="Degree (e.g. B.Sc. in CS)"
                          value={eduForm.degree}
                          onChange={(e) => setEduForm((f) => ({ ...f, degree: e.target.value }))}
                        />
                        <input
                          className="input"
                          placeholder="Field of study"
                          value={eduForm.fieldOfStudy}
                          onChange={(e) =>
                            setEduForm((f) => ({ ...f, fieldOfStudy: e.target.value }))
                          }
                        />
                        <input
                          type="date"
                          required
                          className="input"
                          value={eduForm.startDate}
                          onChange={(e) => setEduForm((f) => ({ ...f, startDate: e.target.value }))}
                        />
                        <input
                          type="date"
                          className="input"
                          disabled={eduForm.isCurrent}
                          value={eduForm.endDate}
                          onChange={(e) => setEduForm((f) => ({ ...f, endDate: e.target.value }))}
                        />
                      </div>
                      <label className="row">
                        <input
                          type="checkbox"
                          checked={eduForm.isCurrent}
                          onChange={(e) =>
                            setEduForm((f) => ({ ...f, isCurrent: e.target.checked }))
                          }
                        />
                        Currently studying here
                      </label>
                      <button type="submit" className="btn btn-secondary" disabled={busy}>
                        Add Education
                      </button>
                    </form>
                    {profile.educations.map((edu) => (
                      <div key={edu.id} className="row-between">
                        <div>
                          <strong>{edu.degree}</strong> — {edu.institution}
                          <div className="muted" style={{ fontSize: '0.82rem' }}>
                            {edu.startDate} to {edu.isCurrent ? 'Present' : edu.endDate ?? '—'}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            removeSubItem(
                              'Education',
                              `/api/v1/applicants/me/profile/educations/${edu.id}`,
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Experience */}
                  <div className="card stack">
                    <h3 style={{ margin: 0 }}>Experience</h3>
                    <form className="stack" onSubmit={handleAddExperience}>
                      <div className="grid-2">
                        <input
                          className="input"
                          required
                          placeholder="Company name"
                          value={expForm.companyName}
                          onChange={(e) =>
                            setExpForm((f) => ({ ...f, companyName: e.target.value }))
                          }
                        />
                        <input
                          className="input"
                          required
                          placeholder="Job title"
                          value={expForm.jobTitle}
                          onChange={(e) => setExpForm((f) => ({ ...f, jobTitle: e.target.value }))}
                        />
                        <input
                          type="date"
                          required
                          className="input"
                          value={expForm.startDate}
                          onChange={(e) => setExpForm((f) => ({ ...f, startDate: e.target.value }))}
                        />
                        <input
                          type="date"
                          className="input"
                          disabled={expForm.isCurrent}
                          value={expForm.endDate}
                          onChange={(e) => setExpForm((f) => ({ ...f, endDate: e.target.value }))}
                        />
                      </div>
                      <label className="row">
                        <input
                          type="checkbox"
                          checked={expForm.isCurrent}
                          onChange={(e) =>
                            setExpForm((f) => ({ ...f, isCurrent: e.target.checked }))
                          }
                        />
                        Currently working here
                      </label>
                      <button type="submit" className="btn btn-secondary" disabled={busy}>
                        Add Experience
                      </button>
                    </form>
                    {profile.experiences.map((exp) => (
                      <div key={exp.id} className="row-between">
                        <div>
                          <strong>{exp.jobTitle}</strong> · {exp.companyName}
                          <div className="muted" style={{ fontSize: '0.82rem' }}>
                            {exp.startDate} to {exp.isCurrent ? 'Present' : exp.endDate ?? '—'}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            removeSubItem(
                              'Experience',
                              `/api/v1/applicants/me/profile/experiences/${exp.id}`,
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Certifications */}
                  <div className="card stack">
                    <h3 style={{ margin: 0 }}>Certifications</h3>
                    <form className="stack" onSubmit={handleAddCertification}>
                      <input
                        className="input"
                        required
                        placeholder="Certification name"
                        value={certForm.name}
                        onChange={(e) => setCertForm((f) => ({ ...f, name: e.target.value }))}
                      />
                      <input
                        className="input"
                        required
                        placeholder="Issuing organization"
                        value={certForm.issuingOrganization}
                        onChange={(e) =>
                          setCertForm((f) => ({ ...f, issuingOrganization: e.target.value }))
                        }
                      />
                      <input
                        type="date"
                        className="input"
                        value={certForm.issueDate}
                        onChange={(e) => setCertForm((f) => ({ ...f, issueDate: e.target.value }))}
                      />
                      <button type="submit" className="btn btn-secondary" disabled={busy}>
                        Add Certification
                      </button>
                    </form>
                    {profile.certifications.map((cert) => (
                      <div key={cert.id} className="row-between">
                        <div>
                          <strong>{cert.name}</strong> — {cert.issuingOrganization}
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            removeSubItem(
                              'Certification',
                              `/api/v1/applicants/me/profile/certifications/${cert.id}`,
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'resumes' && (
            <div className="stack">
              <form className="card stack" onSubmit={handleUploadResume}>
                <h2 style={{ margin: 0 }}>Upload Private Resume (PDF / DOCX)</h2>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
                />
                <label className="row">
                  <input
                    type="checkbox"
                    checked={makeDefaultResume}
                    onChange={(e) => setMakeDefaultResume(e.target.checked)}
                  />
                  Set as default resume
                </label>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? 'Uploading...' : 'Upload Resume'}
                  </button>
                </div>
              </form>

              {resumes.length === 0 ? (
                <div className="empty-state">No resumes uploaded yet.</div>
              ) : (
                <div className="stack">
                  {resumes.map((resume) => (
                    <div key={resume.id} className="card row-between">
                      <div>
                        <strong>{resume.originalFilename}</strong>{' '}
                        {resume.isDefault && <StatusBadge status="DEFAULT" />}
                        <div className="muted" style={{ fontSize: '0.85rem' }}>
                          {Math.max(1, Math.round(resume.fileSizeBytes / 1024))} KB · Uploaded{' '}
                          {new Date(resume.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="row">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void handleDownloadResume(resume)}
                        >
                          Download
                        </button>
                        {!resume.isDefault && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => void handleSetDefaultResume(resume.id)}
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() =>
                            setConfirmState({
                              title: 'Delete Resume',
                              description: `Delete "${resume.originalFilename}" permanently? Existing submitted applications keep their filename snapshot.`,
                              confirmLabel: 'Delete Resume',
                              action: async () => {
                                await apiRequest(`/api/v1/applicants/me/resumes/${resume.id}`, {
                                  method: 'DELETE',
                                })
                                setResumes((prev) => prev.filter((r) => r.id !== resume.id))
                                setFeedback('Resume deleted.')
                              },
                            })
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'applications' && (
            <div className="stack">
              {applications.length === 0 ? (
                <div className="empty-state">
                  <p style={{ margin: '0 0 0.75rem' }}>You have not applied to any jobs yet.</p>
                  <Link to="/jobs" className="btn btn-primary">
                    Explore Open Roles
                  </Link>
                </div>
              ) : (
                applications.map((app) => (
                  <div key={app.id} className="card stack">
                    <div className="row-between">
                      <div>
                        <Link to={`/jobs/${app.jobSlug}`} style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                          {app.jobTitle}
                        </Link>
                        <div className="muted" style={{ fontSize: '0.88rem' }}>
                          {app.companyName} · Resume: {app.resumeFilenameSnapshot} · Applied{' '}
                          {new Date(app.appliedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="row">
                        <StatusBadge status={app.status} />
                        {!['HIRED', 'REJECTED', 'WITHDRAWN'].includes(app.status) && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() =>
                              setConfirmState({
                                title: 'Withdraw Application',
                                description: `Withdraw your application for ${app.jobTitle} at ${app.companyName}? This action cannot be undone.`,
                                confirmLabel: 'Withdraw',
                                action: async () => {
                                  const updated = await apiRequest<ApplicationApplicantResponse>(
                                    `/api/v1/applicants/me/applications/${app.id}/withdraw`,
                                    {
                                      method: 'POST',
                                      body: JSON.stringify({ reason: 'Withdrawn by candidate' }),
                                    },
                                  )
                                  setApplications((prev) =>
                                    prev.map((a) => (a.id === updated.id ? updated : a)),
                                  )
                                  setFeedback('Application withdrawn.')
                                },
                              })
                            }
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </div>

                    {app.history.length > 0 && (
                      <div className="stack" style={{ gap: '0.35rem' }}>
                        <strong style={{ fontSize: '0.85rem' }}>Status Timeline</strong>
                        {app.history.map((h) => (
                          <div key={h.id} className="muted" style={{ fontSize: '0.83rem' }}>
                            {new Date(h.changedAt).toLocaleString()} —{' '}
                            {h.fromStatus ? `${h.fromStatus} -> ` : ''}
                            <strong>{h.toStatus}</strong>
                            {h.reason ? ` (${h.reason})` : ''}
                          </div>
                        ))}
                      </div>
                    )}

                    {interviews
                      .filter((iv) => iv.applicationId === app.id && iv.status !== 'CANCELLED')
                      .map((iv) => {
                        const safeLink = safeExternalUrl(iv.meetingLocationOrLink)
                        return (
                          <div key={iv.id} className="alert alert-info">
                            <strong>
                              {iv.interviewType} Interview ({iv.status})
                            </strong>{' '}
                            · {new Date(iv.scheduledStart).toLocaleString()} ({iv.timezone}) —{' '}
                            {safeLink ? (
                              <a href={safeLink} target="_blank" rel="noopener noreferrer">
                                {safeLink}
                              </a>
                            ) : (
                              iv.meetingLocationOrLink
                            )}
                          </div>
                        )
                      })}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'saved' && (
            <div className="stack">
              {savedJobs.length === 0 ? (
                <div className="empty-state">No saved jobs yet.</div>
              ) : (
                savedJobs.map((item) => (
                  <div key={item.id} className="card row-between">
                    <div>
                      <Link to={`/jobs/${item.job.slug}`} style={{ fontWeight: 700 }}>
                        {item.job.title}
                      </Link>
                      <div className="muted" style={{ fontSize: '0.88rem' }}>
                        {item.job.companyName} · {item.job.location}
                      </div>
                    </div>
                    <div className="row">
                      <Link to={`/jobs/${item.job.slug}`} className="btn btn-primary btn-sm">
                        View & Apply
                      </Link>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={async () => {
                          await apiRequest(`/api/v1/applicants/me/saved-jobs/${item.job.id}`, {
                            method: 'DELETE',
                          })
                          setSavedJobs((prev) => prev.filter((s) => s.id !== item.id))
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'interviews' && (
            <div className="stack">
              {interviews.length === 0 ? (
                <div className="empty-state">No interviews scheduled yet.</div>
              ) : (
                interviews.map((iv) => (
                  <div key={iv.id} className="card stack">
                    <div className="row-between">
                      <div>
                        <strong>{iv.jobTitle}</strong> · {iv.companyName}
                        <div className="muted" style={{ fontSize: '0.88rem' }}>
                          {iv.interviewType} · {new Date(iv.scheduledStart).toLocaleString()} –{' '}
                          {new Date(iv.scheduledEnd).toLocaleTimeString()} ({iv.timezone})
                        </div>
                      </div>
                      <StatusBadge status={iv.status} />
                    </div>
                    <div>
                      <strong>Location / Link:</strong>{' '}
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
                    </div>
                    {iv.notes && <p className="muted" style={{ margin: 0 }}>{iv.notes}</p>}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'account' && (
            <div className="grid-2">
              <form className="card stack" onSubmit={handleSaveAccount}>
                <h2 style={{ margin: 0 }}>Account Details</h2>
                <div className="field">
                  <label htmlFor="acc-fn">First Name</label>
                  <input
                    id="acc-fn"
                    className="input"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="acc-ln">Last Name</label>
                  <input
                    id="acc-ln"
                    className="input"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="acc-phone">Phone</label>
                  <input
                    id="acc-phone"
                    className="input"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Save Account
                </button>
              </form>

              <form className="card stack" onSubmit={handleChangePassword}>
                <h2 style={{ margin: 0 }}>Change Password</h2>
                <div className="field">
                  <label htmlFor="cur-pw">Current Password</label>
                  <input
                    id="cur-pw"
                    type="password"
                    className="input"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-pw">New Password</label>
                  <input
                    id="new-pw"
                    type="password"
                    className="input"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-secondary" disabled={busy}>
                  Update Password
                </button>
              </form>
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
