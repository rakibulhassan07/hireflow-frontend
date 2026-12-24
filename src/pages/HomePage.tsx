import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { buildQueryString, cachedGet, peekCachedGet } from '../api/client.ts'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type { JobCategoryResponse, JobPublicResponse, PageResponse, WorkplaceType } from '../types/api.ts'

export function HomePage() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [location, setLocation] = useState('')
  const [workplaceType, setWorkplaceType] = useState<WorkplaceType | ''>('')

  const categoriesPath = '/api/v1/jobs/categories'
  const recentJobsPath = '/api/v1/jobs?size=6&sortBy=publishedAt&sortDir=desc'

  const [categories, setCategories] = useState<JobCategoryResponse[]>(
    () => peekCachedGet<JobCategoryResponse[]>(categoriesPath) ?? [],
  )
  const [recentJobs, setRecentJobs] = useState<JobPublicResponse[]>(
    () => peekCachedGet<PageResponse<JobPublicResponse>>(recentJobsPath)?.content ?? [],
  )
  const [loading, setLoading] = useState(
    () => peekCachedGet<PageResponse<JobPublicResponse>>(recentJobsPath) === null,
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    Promise.all([
      cachedGet<JobCategoryResponse[]>(categoriesPath, { ttlMs: 60_000, signal: controller.signal }),
      cachedGet<PageResponse<JobPublicResponse>>(recentJobsPath, {
        ttlMs: 20_000,
        signal: controller.signal,
      }),
    ])
      .then(([cats, jobsPage]) => {
        if (!active) return
        setCategories(cats)
        setRecentJobs(jobsPage.content)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Unable to load open jobs')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  function handleSearch(e: FormEvent) {
    e.preventDefault()
    const qs = buildQueryString({ keyword, location, workplaceType })
    navigate(`/jobs${qs}`)
  }

  return (
    <div className="stack">
      <section className="hero">
        <h1>Find your next career milestone on HireFlow</h1>
        <p>
          Explore verified employers, transparent hiring pipelines, and opportunities across engineering,
          product, design, and operations.
        </p>

        <form className="hero-search" onSubmit={handleSearch} role="search" aria-label="Search jobs">
          <input
            className="input"
            type="search"
            placeholder="Job title, skill, or company"
            aria-label="Keyword"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <input
            className="input"
            type="text"
            placeholder="City or Remote"
            aria-label="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <select
            className="select"
            aria-label="Workplace type"
            value={workplaceType}
            onChange={(e) => setWorkplaceType(e.target.value as WorkplaceType | '')}
          >
            <option value="">Any workplace</option>
            <option value="ONSITE">Onsite</option>
            <option value="REMOTE">Remote</option>
            <option value="HYBRID">Hybrid</option>
          </select>
          <button type="submit" className="btn btn-primary">
            Search Jobs
          </button>
        </form>
      </section>

      {categories.length > 0 && (
        <section className="stack">
          <div className="row-between">
            <h2 style={{ margin: 0 }}>Browse by Category</h2>
            <Link to="/jobs">All jobs</Link>
          </div>
          <div className="row">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/jobs?categorySlug=${encodeURIComponent(cat.slug)}`}
                className="btn btn-secondary btn-sm"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="stack">
        <div className="row-between">
          <h2 style={{ margin: 0 }}>Recent Published Jobs</h2>
          <Link to="/jobs">View all openings</Link>
        </div>

        {loading && recentJobs.length === 0 && (
          <div className="grid-2">
            {[1, 2].map((n) => (
              <div key={n} className="card stack">
                <div className="skeleton-line skeleton-title" />
                <div className="skeleton-line skeleton-short" />
                <div className="skeleton-line" />
              </div>
            ))}
          </div>
        )}
        {error && <div className="alert alert-error">{error}</div>}
        {!loading && !error && recentJobs.length === 0 && (
          <div className="card">
            <p style={{ margin: 0 }}>No published jobs are currently open. Check back soon or sign in as an employer to post one.</p>
          </div>
        )}

        <div className="grid-2">
          {recentJobs.map((job) => (
            <article key={job.id} className="card stack">
              <div className="row-between">
                <h3 style={{ margin: 0 }}>
                  <Link to={`/jobs/${job.slug}`}>{job.title}</Link>
                </h3>
                <StatusBadge status={job.workplaceType} />
              </div>
              <div className="row">
                <Link to={`/companies/${job.companySlug}`}>{job.companyName}</Link>
                {job.companyVerified && <span className="badge badge-success">Verified</span>}
                <span className="muted">• {job.location}</span>
              </div>
              <div className="row">
                <span className="badge badge-neutral">{job.employmentType.replace('_', ' ')}</span>
                {job.salaryVisible && (job.salaryMin != null || job.salaryMax != null) && (
                  <span className="muted">
                    {job.salaryCurrency} {job.salaryMin ?? '—'} – {job.salaryMax ?? '—'}
                  </span>
                )}
              </div>
              {job.skills.length > 0 && (
                <div className="row">
                  {job.skills.slice(0, 5).map((s) => (
                    <span key={s} className="badge badge-info">
                      {s}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
