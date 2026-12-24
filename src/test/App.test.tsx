import { StrictMode } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext.tsx'
import { cachedGet, setAuthToken } from '../api/client.ts'
import { AppRoutes } from '../App.tsx'

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderApp(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('HireFlow Frontend', () => {
  it('renders public jobs and error fallback properly', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/jobs/categories')) {
        return mockJsonResponse([{ id: 1, name: 'Engineering', slug: 'engineering', active: true }])
      }
      if (url.includes('/api/v1/jobs')) {
        return mockJsonResponse({
          content: [
            {
              id: 10,
              title: 'Backend Spring Boot Engineer',
              slug: 'backend-spring-boot-engineer',
              description: 'Build reliable APIs',
              responsibilities: null,
              requirements: null,
              qualifications: null,
              employmentType: 'FULL_TIME',
              workplaceType: 'REMOTE',
              minExperienceYears: 2,
              maxExperienceYears: 5,
              salaryMin: 90000,
              salaryMax: 130000,
              salaryCurrency: 'USD',
              salaryVisible: true,
              location: 'Remote',
              vacancies: 2,
              applicationDeadline: null,
              publishedAt: '2026-12-01T00:00:00Z',
              categoryName: 'Engineering',
              categorySlug: 'engineering',
              companyName: 'Acme Corp',
              companySlug: 'acme-corp',
              companyVerified: true,
              skills: ['Java', 'Spring Boot'],
            },
          ],
          page: { size: 12, number: 0, totalElements: 1, totalPages: 1 },
        })
      }
      return mockJsonResponse({}, 404)
    })

    renderApp(['/jobs'])

    expect(await screen.findByText('Backend Spring Boot Engineer')).toBeInTheDocument()
    expect(screen.getByText(/Acme Corp/)).toBeInTheDocument()
    expect(screen.getByText('Verified')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalled()
  })

  it('redirects unauthenticated users from protected routes to login', async () => {
    setAuthToken(null)
    renderApp(['/applicant'])

    expect(await screen.findByRole('heading', { name: 'Sign in to HireFlow' })).toBeInTheDocument()
  })

  it('denies access when user role does not match protected route', async () => {
    setAuthToken('fake-applicant-jwt')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/users/me')) {
        return mockJsonResponse({
          id: 5,
          email: 'candidate@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          phone: null,
          role: 'APPLICANT',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        })
      }
      if (url.includes('/api/v1/notifications/unread-count')) {
        return mockJsonResponse({ unreadCount: 0 })
      }
      if (url.includes('/api/v1/applicants/me/profile')) {
        return mockJsonResponse({}, 404)
      }
      if (url.includes('/api/v1/applicants/me/resumes')) {
        return mockJsonResponse([])
      }
      if (url.includes('/api/v1/applicants/me/')) {
        return mockJsonResponse({
          content: [],
          page: { size: 50, number: 0, totalElements: 0, totalPages: 0 },
        })
      }
      return mockJsonResponse({}, 200)
    })

    renderApp(['/admin'])

    expect(await screen.findByRole('heading', { name: 'Candidate Workspace' })).toBeInTheDocument()
  })

  it('signs in a provider and navigates to employer workspace', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/auth/login') && init?.method === 'POST') {
        return mockJsonResponse({
          accessToken: 'provider-jwt',
          tokenType: 'Bearer',
          userId: 9,
          email: 'hr@acme.com',
          role: 'JOB_PROVIDER',
        })
      }
      if (url.includes('/api/v1/users/me')) {
        return mockJsonResponse({
          id: 9,
          email: 'hr@acme.com',
          firstName: 'Grace',
          lastName: 'Hopper',
          phone: null,
          role: 'JOB_PROVIDER',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        })
      }
      if (url.includes('/api/v1/notifications/unread-count')) {
        return mockJsonResponse({ unreadCount: 1 })
      }
      if (url.includes('/api/v1/provider/companies')) {
        return mockJsonResponse([])
      }
      if (url.includes('/api/v1/jobs/categories')) {
        return mockJsonResponse([])
      }
      if (url.includes('/api/v1/provider/jobs')) {
        return mockJsonResponse({
          content: [],
          page: { size: 50, number: 0, totalElements: 0, totalPages: 0 },
        })
      }
      return mockJsonResponse({}, 200)
    })

    renderApp(['/login'])

    await user.type(screen.getByLabelText('Email'), 'hr@acme.com')
    await user.type(screen.getByLabelText('Password'), 'Password123!')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Employer Workspace' })).toBeInTheDocument()
    })
  })

  it('registers an applicant and shows verification prompt', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/auth/register')) {
        return mockJsonResponse(
          {
            userId: 12,
            email: 'new@example.com',
            firstName: 'Alan',
            lastName: 'Turing',
            role: 'APPLICANT',
            accountStatus: 'ACTIVE',
            emailVerified: false,
            message: 'Registration successful. Please verify your email.',
          },
          201,
        )
      }
      return mockJsonResponse({}, 200)
    })

    renderApp(['/register'])

    await user.type(await screen.findByLabelText('First Name'), 'Alan')
    await user.type(screen.getByLabelText('Last Name'), 'Turing')
    await user.type(screen.getByLabelText('Email'), 'new@example.com')
    await user.type(screen.getByLabelText(/Password/), 'StrongPass123!')
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(
      await screen.findByText(/Registration successful\. Please verify your email\./),
    ).toBeInTheDocument()
  })

  it('completes OAuth2 callback from URL hash fragment and redirects to role dashboard', async () => {
    window.location.hash = '#token=oauth-jwt-token'
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/users/me')) {
        return mockJsonResponse({
          id: 22,
          email: 'oauth@example.com',
          firstName: 'Linus',
          lastName: 'Torvalds',
          phone: null,
          role: 'APPLICANT',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        })
      }
      if (url.includes('/api/v1/notifications/unread-count')) {
        return mockJsonResponse({ unreadCount: 0 })
      }
      if (url.includes('/api/v1/applicants/me/profile')) {
        return mockJsonResponse({}, 404)
      }
      if (url.includes('/api/v1/applicants/me/resumes')) {
        return mockJsonResponse([])
      }
      if (url.includes('/api/v1/applicants/me/interviews')) {
        return mockJsonResponse([])
      }
      if (url.includes('/api/v1/applicants/me/')) {
        return mockJsonResponse({
          content: [],
          page: { size: 50, number: 0, totalElements: 0, totalPages: 0 },
        })
      }
      return mockJsonResponse({}, 200)
    })

    renderApp(['/oauth2/callback'])

    expect(await screen.findByRole('heading', { name: 'Candidate Workspace' })).toBeInTheDocument()
    window.location.hash = ''
  })

  it('displays scheduled interview meet link in applicant dashboard', async () => {
    const user = userEvent.setup()
    setAuthToken('applicant-jwt')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/users/me')) {
        return mockJsonResponse({
          id: 3,
          email: 'applicant@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          phone: null,
          role: 'APPLICANT',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        })
      }
      if (url.includes('/api/v1/notifications/unread-count')) {
        return mockJsonResponse({ unreadCount: 0 })
      }
      if (url.includes('/api/v1/applicants/me/profile')) {
        return mockJsonResponse({}, 404)
      }
      if (url.includes('/api/v1/applicants/me/resumes')) {
        return mockJsonResponse([])
      }
      if (url.includes('/api/v1/applicants/me/interviews')) {
        return mockJsonResponse([
          {
            id: 2,
            applicationId: 1,
            jobId: 10,
            jobTitle: 'Backend Engineer',
            companyName: 'Acme Corp',
            interviewType: 'ONLINE',
            scheduledStart: '2026-12-17T19:20:00Z',
            scheduledEnd: '2026-12-17T20:00:00Z',
            timezone: 'UTC',
            meetingLocationOrLink: 'https://meet.google.com/wxm-rbvr-yvi',
            notes: null,
            status: 'SCHEDULED',
            createdAt: '2026-12-17T18:00:00Z',
            updatedAt: '2026-12-17T18:00:00Z',
          },
        ])
      }
      if (url.includes('/api/v1/applicants/me/')) {
        return mockJsonResponse({
          content: [],
          page: { size: 50, number: 0, totalElements: 0, totalPages: 0 },
        })
      }
      return mockJsonResponse({}, 200)
    })

    renderApp(['/applicant'])

    const tab = await screen.findByRole('tab', { name: 'Interviews (1)' })
    await user.click(tab)

    const link = await screen.findByRole('link', {
      name: 'https://meet.google.com/wxm-rbvr-yvi',
    })
    expect(link).toHaveAttribute('href', 'https://meet.google.com/wxm-rbvr-yvi')
  })

  it('lists all companies and supports audit log deletion in admin console', async () => {
    const user = userEvent.setup()
    setAuthToken('admin-jwt')
    const deletedIds: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/users/me')) {
        return mockJsonResponse({
          id: 1,
          email: 'admin@hireflow.test',
          firstName: 'Admin',
          lastName: 'User',
          phone: null,
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        })
      }
      if (url.includes('/api/v1/notifications/unread-count')) {
        return mockJsonResponse({ unreadCount: 0 })
      }
      if (url.includes('/api/v1/admin/dashboard')) {
        return mockJsonResponse({
          totalUsers: 3,
          activeUsers: 3,
          suspendedUsers: 0,
          totalApplicants: 1,
          totalProviders: 1,
          totalCompanies: 1,
          pendingCompanies: 0,
          verifiedCompanies: 0,
          totalJobs: 0,
          publishedJobs: 0,
          pendingJobs: 0,
          closedJobs: 0,
          totalApplications: 0,
          openReports: 0,
        })
      }
      if (url.includes('/api/v1/admin/companies')) {
        return mockJsonResponse({
          content: [
            {
              id: 1,
              name: 'rakibs',
              slug: 'rakibs',
              description: 'Software studio',
              industry: 'Tech',
              companySize: '10-50',
              website: null,
              logoUrl: null,
              headquarters: 'Dhaka',
              contactEmail: 'hr@rakibs.test',
              contactPhone: null,
              verificationStatus: 'UNVERIFIED',
              verifiedAt: null,
              rejectionReason: null,
              createdAt: '2026-12-17T00:00:00Z',
              updatedAt: '2026-12-17T00:00:00Z',
            },
          ],
          page: { size: 50, number: 0, totalElements: 1, totalPages: 1 },
        })
      }
      if (url.includes('/api/v1/admin/audit-logs/42') && init?.method === 'DELETE') {
        deletedIds.push('42')
        return new Response(null, { status: 204 })
      }
      if (url.includes('/api/v1/admin/audit-logs')) {
        return mockJsonResponse({
          content: deletedIds.includes('42')
            ? []
            : [
                {
                  id: 42,
                  actorUserId: 1,
                  actorEmail: 'admin@hireflow.test',
                  actorRole: 'ADMIN',
                  action: 'COMPANY_VERIFICATION_DECISION',
                  targetType: 'COMPANY',
                  targetId: 1,
                  metadataJson: null,
                  ipAddress: null,
                  createdAt: '2026-12-17T18:00:00Z',
                },
              ],
          page: { size: 20, number: 0, totalElements: deletedIds.includes('42') ? 0 : 1, totalPages: 1 },
        })
      }
      if (url.includes('/api/v1/jobs/categories')) {
        return mockJsonResponse([])
      }
      return mockJsonResponse({
        content: [],
        page: { size: 50, number: 0, totalElements: 0, totalPages: 0 },
      })
    })

    renderApp(['/admin'])

    const companiesTab = await screen.findByRole('tab', { name: 'Companies (1)' })
    await user.click(companiesTab)
    expect(await screen.findByText('rakibs')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve & Verify' })).toBeInTheDocument()

    const auditTab = screen.getByRole('tab', { name: /^Audit Logs/ })
    await user.click(auditTab)
    expect(await screen.findByRole('button', { name: 'Keep Latest 20 (Delete Others)' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(await screen.findByRole('button', { name: 'Delete Log' }))

    expect(deletedIds).toEqual(['42'])
  })

  it('keeps applicant profile intact after adding a skill', async () => {
    const user = userEvent.setup()
    setAuthToken('applicant-jwt')
    const skills: Array<{ id: number; skillName: string; proficiencyLevel: string; yearsOfExperience: number | null }> = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/users/me')) {
        return mockJsonResponse({
          id: 3,
          email: 'applicant@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          phone: null,
          role: 'APPLICANT',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        })
      }
      if (url.includes('/api/v1/notifications/unread-count')) {
        return mockJsonResponse({ unreadCount: 0 })
      }
      if (url.includes('/api/v1/applicants/me/profile/skills') && init?.method === 'POST') {
        const created = { id: 9, skillName: 'Spring Boot', proficiencyLevel: 'INTERMEDIATE', yearsOfExperience: null }
        skills.push(created)
        return mockJsonResponse(created, 201)
      }
      if (url.includes('/api/v1/applicants/me/profile')) {
        return mockJsonResponse({
          id: 1,
          userId: 3,
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: 'applicant@example.com',
          headline: 'Backend Developer',
          summary: null,
          dateOfBirth: null,
          location: 'Dhaka',
          profilePictureUrl: null,
          expectedSalary: null,
          yearsOfExperience: 3,
          availability: 'IMMEDIATELY_AVAILABLE',
          resumeUrl: null,
          portfolioUrl: null,
          linkedinUrl: null,
          githubUrl: null,
          completenessScore: skills.length > 0 ? 50 : 40,
          educations: [],
          experiences: [],
          skills: [...skills],
          certifications: [],
        })
      }
      if (url.includes('/api/v1/applicants/me/resumes') || url.includes('/api/v1/applicants/me/interviews')) {
        return mockJsonResponse([])
      }
      if (url.includes('/api/v1/applicants/me/')) {
        return mockJsonResponse({
          content: [],
          page: { size: 50, number: 0, totalElements: 0, totalPages: 0 },
        })
      }
      return mockJsonResponse({}, 200)
    })

    renderApp(['/applicant'])

    await user.click(await screen.findByRole('tab', { name: 'Profile & Skills' }))
    await user.type(screen.getByPlaceholderText('Skill name (e.g. Spring Boot)'), 'Spring Boot')
    await user.click(screen.getByRole('button', { name: 'Add Skill' }))

    expect(await screen.findByText('Skill added.')).toBeInTheDocument()
    expect(screen.getByText('Spring Boot')).toBeInTheDocument()
  })

  it('deduplicates concurrent GETs and serves cached reads within TTL', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      mockJsonResponse([{ id: 1, name: 'Engineering', slug: 'engineering', active: true }]),
    )

    const [a, b] = await Promise.all([
      cachedGet('/api/v1/jobs/categories', { ttlMs: 30_000 }),
      cachedGet('/api/v1/jobs/categories', { ttlMs: 30_000 }),
    ])
    const c = await cachedGet('/api/v1/jobs/categories', { ttlMs: 30_000 })

    expect(a).toEqual(b)
    expect(c).toEqual(a)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('survives React StrictMode double-mount abort without throwing signal aborted error', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/jobs/categories')) {
        return mockJsonResponse([{ id: 1, name: 'Engineering', slug: 'engineering', active: true }])
      }
      if (url.includes('/api/v1/jobs')) {
        return mockJsonResponse({
          content: [
            {
              id: 77,
              title: 'StrictMode Verified Role',
              slug: 'strictmode-verified-role',
              description: 'Works under StrictMode',
              responsibilities: null,
              requirements: null,
              qualifications: null,
              employmentType: 'FULL_TIME',
              workplaceType: 'REMOTE',
              minExperienceYears: 1,
              maxExperienceYears: 3,
              salaryMin: 70000,
              salaryMax: 100000,
              salaryCurrency: 'USD',
              salaryVisible: true,
              location: 'Remote',
              vacancies: 1,
              applicationDeadline: null,
              publishedAt: '2026-12-01T00:00:00Z',
              categoryName: 'Engineering',
              categorySlug: 'engineering',
              companyName: 'Acme',
              companySlug: 'acme',
              companyVerified: true,
              skills: ['React'],
            },
          ],
          page: { size: 6, number: 0, totalElements: 1, totalPages: 1 },
        })
      }
      return mockJsonResponse({}, 404)
    })

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/']}>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </MemoryRouter>
      </StrictMode>,
    )

    expect(await screen.findByText('StrictMode Verified Role')).toBeInTheDocument()
    expect(screen.queryByText(/aborted/i)).not.toBeInTheDocument()
  })
})
