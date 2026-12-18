import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout.tsx'
import { ProtectedRoute } from './components/ProtectedRoute.tsx'
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx'
import { ApplicantDashboardPage } from './pages/ApplicantDashboardPage.tsx'
import { CompanyPublicPage } from './pages/CompanyPublicPage.tsx'
import { HomePage } from './pages/HomePage.tsx'
import { JobDetailPage } from './pages/JobDetailPage.tsx'
import { JobsPage } from './pages/JobsPage.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { NotificationsPage } from './pages/NotificationsPage.tsx'
import { OAuth2CallbackPage } from './pages/OAuth2CallbackPage.tsx'
import { ProviderDashboardPage } from './pages/ProviderDashboardPage.tsx'
import { RegisterPage } from './pages/RegisterPage.tsx'

export function AppRoutes() {
  return (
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
  )
}

export default AppRoutes
