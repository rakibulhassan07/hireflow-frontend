import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { apiRequest } from '../api/client.ts'
import { StatusBadge } from '../components/StatusBadge.tsx'
import { safeExternalUrl } from '../utils/url.ts'
import type { CompanyPublicResponse } from '../types/api.ts'

export function CompanyPublicPage() {
  const { companySlug } = useParams<{ companySlug: string }>()
  const [company, setCompany] = useState<CompanyPublicResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!companySlug) return
    let active = true
    setLoading(true)
    apiRequest<CompanyPublicResponse>(`/api/v1/companies/${encodeURIComponent(companySlug)}`)
      .then((res) => {
        if (!active) return
        setCompany(res)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Company not found')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [companySlug])

  if (loading) return <div className="card">Loading company profile...</div>
  if (error || !company) return <div className="alert alert-error">{error ?? 'Company not found'}</div>

  return (
    <div className="card stack">
      <div className="row-between">
        <div className="row">
          {company.logoUrl && (
            <img
              src={company.logoUrl}
              alt={`${company.name} logo`}
              style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }}
            />
          )}
          <div>
            <h1 style={{ margin: 0 }}>{company.name}</h1>
            <div className="row muted">
              {company.industry && <span>{company.industry}</span>}
              {company.headquarters && <span>• {company.headquarters}</span>}
              {company.companySize && <span>• {company.companySize} employees</span>}
            </div>
          </div>
        </div>
        <StatusBadge status={company.verificationStatus} />
      </div>

      {(() => {
        const safeWebsite = safeExternalUrl(company.website)
        return safeWebsite ? (
          <div>
            Website:{' '}
            <a href={safeWebsite} target="_blank" rel="noopener noreferrer">
              {safeWebsite}
            </a>
          </div>
        ) : null
      })()}

      {company.description && <p style={{ whiteSpace: 'pre-wrap' }}>{company.description}</p>}
    </div>
  )
}
