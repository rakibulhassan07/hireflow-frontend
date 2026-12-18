import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../api/client.ts'
import { StatusBadge } from '../components/StatusBadge.tsx'
import type { NotificationResponse, PageResponse } from '../types/api.ts'

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationResponse[]>([])
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadInbox = useCallback(async () => {
    setLoading(true)
    try {
      const qs = unreadOnly ? '?unreadOnly=true&size=30' : '?size=30'
      const res = await apiRequest<PageResponse<NotificationResponse>>(`/api/v1/notifications${qs}`)
      setItems(res.content)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }, [unreadOnly])

  useEffect(() => {
    void loadInbox()
  }, [loadInbox])

  async function markRead(id: number) {
    try {
      await apiRequest(`/api/v1/notifications/${id}/read`, { method: 'PATCH' })
      await loadInbox()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark notification as read')
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/v1/notifications/read-all', { method: 'PATCH' })
      await loadInbox()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark all notifications as read')
    }
  }

  return (
    <div className="stack">
      <div className="row-between">
        <h1 style={{ margin: 0 }}>Notifications</h1>
        <div className="row">
          <label className="row" style={{ gap: '0.4rem' }}>
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
            />
            <span>Unread only</span>
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={markAllRead}>
            Mark all read
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading && <div className="card">Loading notifications...</div>}
      {!loading && items.length === 0 && <div className="card">No notifications yet.</div>}

      <div className="stack">
        {items.map((n) => (
          <article key={n.id} className="card row-between">
            <div className="stack" style={{ gap: '0.25rem' }}>
              <div className="row">
                <strong>{n.title}</strong>
                {!n.read && <span className="badge badge-info">Unread</span>}
                <StatusBadge status={n.emailStatus} />
              </div>
              <p style={{ margin: 0 }}>{n.message}</p>
              <span className="muted">{new Date(n.createdAt).toLocaleString()}</span>
            </div>
            {!n.read && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => markRead(n.id)}>
                Mark read
              </button>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}
