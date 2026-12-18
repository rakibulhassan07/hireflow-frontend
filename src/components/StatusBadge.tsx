interface StatusBadgeProps {
  status: string
}

export function StatusBadge({ status }: StatusBadgeProps) {
  let variant = 'badge-neutral'
  if (
    status === 'PUBLISHED' ||
    status === 'VERIFIED' ||
    status === 'ACTIVE' ||
    status === 'HIRED' ||
    status === 'OFFERED' ||
    status === 'RESOLVED' ||
    status === 'COMPLETED'
  ) {
    variant = 'badge-success'
  } else if (
    status === 'PENDING' ||
    status === 'PENDING_REVIEW' ||
    status === 'UNDER_REVIEW' ||
    status === 'SHORTLISTED' ||
    status === 'INTERVIEW' ||
    status === 'SCHEDULED' ||
    status === 'RESCHEDULED' ||
    status === 'OPEN'
  ) {
    variant = 'badge-info'
  } else if (status === 'PAUSED' || status === 'INACTIVE' || status === 'UNVERIFIED') {
    variant = 'badge-warning'
  } else if (
    status === 'REJECTED' ||
    status === 'SUSPENDED' ||
    status === 'DELETED' ||
    status === 'CANCELLED' ||
    status === 'CLOSED' ||
    status === 'WITHDRAWN'
  ) {
    variant = 'badge-danger'
  }

  return <span className={`badge ${variant}`}>{status.replaceAll('_', ' ')}</span>
}
