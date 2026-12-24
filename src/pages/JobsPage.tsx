import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { buildQueryString, cachedGet, peekCachedGet } from '../api/client.ts'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type {
  EmploymentType,
  JobCategoryResponse,
  JobPublicResponse,
  PageResponse,
  WorkplaceType,
} from '../types/api.ts'

export function JobsPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [keyword, setKeyword] = useState(searchParams.get('keyword') ?? '')
  const [location, setLocation] = useState(searchParams.get('location') ?? '')
  const [categorySlug, setCategorySlug] = useState(searchParams.get('categorySlug') ?? '')
  const [employmentType, setEmploymentType] = useState<EmploymentType | ''>(
    (searchParams.get('employmentType') as EmploymentType) ?? '',
  )
  const [workplaceType, setWorkplaceType] = useState<WorkplaceType | ''>(
    (searchParams.get('workplaceType') as WorkplaceType) ?? '',
  )
  const [minSalary, setMinSalary] = useState(searchParams.get('minSalary') ?? '')
  const [skill, setSkill] = useState(searchParams.get('skill') ?? '')
  const [sortBy, setSortBy] = useState(searchParams.get('sortBy') ?? 'publishedAt')
  const [page, setPage] = useState(Number(searchParams.get('page') ?? '0') || 0)

  const jobsQueryPath = `/api/v1/jobs${buildQueryString({
    keyword: searchParams.get('keyword'),
    location: searchParams.get('location'),
    categorySlug: searchParams.get('categorySlug'),
    employmentType: searchParams.get('employmentType'),
    workplaceType: searchParams.get('workplaceType'),
    minSalary: searchParams.get('minSalary'),
    skill: searchParams.get('skill'),
    sortBy: searchParams.get('sortBy') ?? 'publishedAt',
    sortDir: 'desc',
    page: searchParams.get('page') ?? '0',
    size: 12,
  })}`

  const [categories, setCategories] = useState<JobCategoryResponse[]>(
    () => peekCachedGet<JobCategoryResponse[]>('/api/v1/jobs/categories') ?? [],
  )
  const [data, setData] = useState<PageResponse<JobPublicResponse> | null>(
    () => peekCachedGet<PageResponse<JobPublicResponse>>(jobsQueryPath),
  )
  const [loading, setLoading] = useState(() => peekCachedGet(jobsQueryPath) === null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    cachedGet<JobCategoryResponse[]>('/api/v1/jobs/categories', {
      ttlMs: 60_000,
      signal: controller.signal,
    })
      .then(setCategories)
      .catch(() => {})
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    if (!peekCachedGet(jobsQueryPath)) {
      setLoading(true)
    }

    cachedGet<PageResponse<JobPublicResponse>>(jobsQueryPath, {
      ttlMs: 20_000,
      signal: controller.signal,
    })
      .then((res) => {
        if (!active) return
        setData(res)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Failed to load jobs')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [jobsQueryPath])

  function applyFilters(nextPage = 0) {
    const next = new URLSearchParams()
    if (keyword.trim()) next.set('keyword', keyword.trim())
    if (location.trim()) next.set('location', location.trim())
    if (categorySlug) next.set('categorySlug', categorySlug)
    if (employmentType) next.set('employmentType', employmentType)
    if (workplaceType) next.set('workplaceType', workplaceType)
    if (minSalary.trim()) next.set('minSalary', minSalary.trim())
    if (skill.trim()) next.set('skill', skill.trim())
    if (sortBy) next.set('sortBy', sortBy)
    if (nextPage > 0) next.set('page', String(nextPage))
    setPage(nextPage)
    setSearchParams(next)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    applyFilters(0)
  }

  function resetFilters() {
    setKeyword('')
    setLocation('')
    setCategorySlug('')
    setEmploymentType('')
    setWorkplaceType('')
    setMinSalary('')
    setSkill('')
    setSortBy('publishedAt')
    setPage(0)
    setSearchParams(new URLSearchParams())
  }

  return (
    <div className="stack">
      <div className="row-between">
        <h1 style={{ margin: 0 }}>Browse Jobs</h1>
        {data && <span className="muted">{data.page.totalElements} matching openings</span>}
      </div>

      <form className="card stack" onSubmit={handleSubmit}>
        <div className="grid-4">
          <label className="form-field">
            <span className="form-label">Keyword</span>
            <input
              className="input"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Title, description, company"
            />
          </label>
          <label className="form-field">
            <span className="form-label">Location</span>
            <input
              className="input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Dhaka, Remote..."
            />
          </label>
          <label className="form-field">
            <span className="form-label">Category</span>
            <select className="select" value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">Skill</span>
            <input
              className="input"
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              placeholder="Java, React..."
            />
          </label>
        </div>

        <div className="grid-4">
          <label className="form-field">
            <span className="form-label">Employment Type</span>
            <select
              className="select"
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value as EmploymentType | '')}
            >
              <option value="">Any type</option>
              <option value="FULL_TIME">Full Time</option>
              <option value="PART_TIME">Part Time</option>
              <option value="CONTRACT">Contract</option>
              <option value="INTERNSHIP">Internship</option>
              <option value="FREELANCE">Freelance</option>
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">Workplace</span>
            <select
              className="select"
              value={workplaceType}
              onChange={(e) => setWorkplaceType(e.target.value as WorkplaceType | '')}
            >
              <option value="">Any workplace</option>
              <option value="ONSITE">Onsite</option>
              <option value="REMOTE">Remote</option>
              <option value="HYBRID">Hybrid</option>
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">Minimum Salary</span>
            <input
              className="input"
              type="number"
              min="0"
              value={minSalary}
              onChange={(e) => setMinSalary(e.target.value)}
              placeholder="e.g. 60000"
            />
          </label>
          <label className="form-field">
            <span className="form-label">Sort By</span>
            <select className="select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="publishedAt">Newest</option>
              <option value="salaryMax">Highest Salary</option>
              <option value="applicationDeadline">Deadline</option>
            </select>
          </label>
        </div>

        <div className="row">
          <button type="submit" className="btn btn-primary">
            Apply Filters
          </button>
          <button type="button" className="btn btn-secondary" onClick={resetFilters}>
            Reset
          </button>
        </div>
      </form>

      {loading && !data && (
        <div className="stack">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card stack">
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line skeleton-short" />
            </div>
          ))}
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}
      {!loading && !error && data && data.content.length === 0 && (
        <div className="card">No published jobs match your filters.</div>
      )}

      {data && data.content.length > 0 && (
        <>
          <div className="stack">
            {data.content.map((job) => (
              <article key={job.id} className="card stack">
                <div className="row-between">
                  <div>
                    <h2 style={{ margin: '0 0 0.2rem', fontSize: '1.15rem' }}>
                      <Link to={`/jobs/${job.slug}`}>{job.title}</Link>
                    </h2>
                    <div className="row">
                      <Link to={`/companies/${job.companySlug}`}>{job.companyName}</Link>
                      {job.companyVerified && <span className="badge badge-success">Verified</span>}
                      <span className="muted">• {job.location}</span>
                      {job.categoryName && <span className="muted">• {job.categoryName}</span>}
                    </div>
                  </div>
                  <div className="row">
                    <StatusBadge status={job.workplaceType} />
                    <span className="badge badge-neutral">{job.employmentType.replace('_', ' ')}</span>
                  </div>
                </div>

                <div className="row-between">
                  <div className="row">
                    {job.skills.map((s) => (
                      <span key={s} className="badge badge-info">
                        {s}
                      </span>
                    ))}
                  </div>
                  <div className="muted">
                    {job.salaryVisible && (job.salaryMin != null || job.salaryMax != null)
                      ? `${job.salaryCurrency ?? ''} ${job.salaryMin ?? '—'} – ${job.salaryMax ?? '—'}`
                      : 'Salary confidential'}
                  </div>
                </div>
              </article>
            ))}
          </div>

          {data.page.totalPages > 1 && (
            <div className="row-between">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={page <= 0}
                onClick={() => applyFilters(page - 1)}
              >
                Previous
              </button>
              <span className="muted">
                Page {data.page.number + 1} of {data.page.totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={page + 1 >= data.page.totalPages}
                onClick={() => applyFilters(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
