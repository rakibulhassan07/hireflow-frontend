import { Suspense, lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout.tsx'
import { ProtectedRoute } from './components/ProtectedRoute.tsx'
import { HomePage } from './pages/HomePage.tsx'

const JobsPage = lazy(() =>
  import('./pages/JobsPage.tsx').then((m) => ({ default: m.JobsPage })),
)
const JobDetailPage = lazy(() =>
  import('./pages/JobDetailPage.tsx').then((m) => ({ default: m.JobDetailPage })),
)
const CompanyPublicPage = lazy(() =>
  import('./pages/CompanyPublicPage.tsx').then((m) => ({ default: m.CompanyPublicPage })),
)
const LoginPage = lazy(() =>
  import('./pages/LoginPage.tsx').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage.tsx').then((m) => ({ default: m.RegisterPage })),
)
const OAuth2CallbackPage = lazy(() =>
  import('./pages/OAuth2CallbackPage.tsx').then((m) => ({ default: m.OAuth2CallbackPage })),
)
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage.tsx').then((m) => ({ default: m.NotificationsPage })),
)
const ApplicantDashboardPage = lazy(() =>
  import('./pages/ApplicantDashboardPage.tsx').then((m) => ({ default: m.ApplicantDashboardPage })),
)
const ProviderDashboardPage = lazy(() =>
  import('./pages/ProviderDashboardPage.tsx').then((m) => ({ default: m.ProviderDashboardPage })),
)
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage.tsx').then((m) => ({ default: m.AdminDashboardPage })),
)

function RouteFallback() {
  return (
    <div className="card stack">
      <div className="skeleton-line skeleton-title" />
      <div className="skeleton-line" />
      <div className="skeleton-line skeleton-short" />
    </div>
  )
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/jobs" element={<JobsPage />} />
          <Route path="/jobs/:jobIdOrSlug" element={<JobDetailPage />} />
          <Route path="/companies/:companySlug" element={<CompanyPublicPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/oauth2/callback" element={<OAuth2CallbackPage />} />

          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/applicant"
            element={
              <ProtectedRoute allowedRoles={['APPLICANT']}>
                <ApplicantDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/provider"
            element={
              <ProtectedRoute allowedRoles={['JOB_PROVIDER']}>
                <ProviderDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="*"
            element={
              <div className="container section">
                <div className="empty-state">
                  <h2 style={{ marginTop: 0 }}>Page Not Found</h2>
                  <p className="muted">The page you requested does not exist.</p>
                </div>
              </div>
            }
          />
        </Route>
      </Routes>
    </Suspense>
  )
}

export default AppRoutes
