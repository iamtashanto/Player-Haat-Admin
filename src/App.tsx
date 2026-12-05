import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { lazy, Suspense, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/auth/use-auth'
import AppLayout from '@/layout/app-layout'
import { NotFound } from '@/pages/shared'
import type { Permission } from '@/lib/permissions'

const LoginPage = lazy(() => import('@/pages/login'))
const StaffPage = lazy(() => import('@/pages/staff'))
const TrafficPage = lazy(() => import('@/pages/traffic'))
const AccountPage = lazy(() => import('@/pages/account'))
const DashboardHome = lazy(() => import('@/pages/dashboard').then((module) => ({ default: module.DashboardHome })))
const UsersPage = lazy(() => import('@/pages/users'))
const UserDetailPage = lazy(() => import('@/pages/user-detail'))
const ProfilesPage = lazy(() => import('@/pages/profiles'))
const RecruitersPage = lazy(() => import('@/pages/recruiters'))
const VerificationsPage = lazy(() => import('@/pages/verifications'))
const PaymentsPage = lazy(() => import('@/pages/payments'))
const RatingsPage = lazy(() => import('@/pages/ratings'))
const HealthPage = lazy(() => import('@/pages/health'))
const RequestsPage = lazy(() => import('@/pages/requests'))
const ApplicationsPage = lazy(() => import('@/pages/applications'))
const ReportsPage = lazy(() => import('@/pages/reports'))
const SportsPage = lazy(() => import('@/pages/sports'))
const LocationsPage = lazy(() => import('@/pages/locations'))
const FlagsPage = lazy(() => import('@/pages/flags'))
const AnnouncementsPage = lazy(() => import('@/pages/announcements'))
const AuditPage = lazy(() => import('@/pages/audit'))

function RequireAuth({ children }: { children: ReactNode }) {
  const { status, retryRestore } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <div className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
  if (status === 'unreachable') return (
    <div className="grid min-h-screen place-items-center p-4 text-center">
      <div><p role="alert" className="mb-4">Could not connect to restore your session.</p><Button onClick={retryRestore}>Retry</Button></div>
    </div>
  )
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

function DashboardEntry() {
  const { can } = useAuth()
  return can('dashboard.view') ? <DashboardHome /> : <Navigate to="/account" replace />
}

function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can } = useAuth()
  return can(permission) ? children : (
    <div className="grid min-h-[50vh] place-items-center text-center">
      <div>
        <p className="text-lg font-semibold">Access denied</p>
        <p className="text-sm text-muted-foreground">You don’t have permission to view this page.</p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Suspense fallback={<div className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading sign-in" /></div>}><LoginPage /></Suspense>} />
      <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={<DashboardEntry />} />
        <Route path="/traffic" element={<RequirePermission permission="traffic.view"><TrafficPage /></RequirePermission>} />
        <Route path="/staff" element={<RequirePermission permission="staff.manage"><StaffPage /></RequirePermission>} />
        <Route path="/users" element={<RequirePermission permission="users.view"><UsersPage /></RequirePermission>} />
        <Route path="/users/:id" element={<RequirePermission permission="users.view"><UserDetailPage /></RequirePermission>} />
        <Route path="/profiles" element={<RequirePermission permission="profiles.view"><ProfilesPage /></RequirePermission>} />
        <Route path="/recruiters" element={<RequirePermission permission="recruiters.view"><RecruitersPage /></RequirePermission>} />
        <Route path="/verifications" element={<RequirePermission permission="verifications.review"><VerificationsPage /></RequirePermission>} />
        <Route path="/payments" element={<RequirePermission permission="payments.review"><PaymentsPage /></RequirePermission>} />
        <Route path="/requests" element={<RequirePermission permission="requests.view"><RequestsPage /></RequirePermission>} />
        <Route path="/applications" element={<RequirePermission permission="requests.view"><ApplicationsPage /></RequirePermission>} />
        <Route path="/ratings" element={<RequirePermission permission="reports.view"><RatingsPage /></RequirePermission>} />
        <Route path="/reports" element={<RequirePermission permission="reports.view"><ReportsPage /></RequirePermission>} />
        <Route path="/config/sports" element={<RequirePermission permission="config.sports"><SportsPage /></RequirePermission>} />
        <Route path="/config/locations" element={<RequirePermission permission="config.locations"><LocationsPage /></RequirePermission>} />
        <Route path="/config/flags" element={<RequirePermission permission="config.flags"><FlagsPage /></RequirePermission>} />
        <Route path="/notifications" element={<RequirePermission permission="notifications.send"><AnnouncementsPage /></RequirePermission>} />
        <Route path="/health" element={<RequirePermission permission="config.flags"><HealthPage /></RequirePermission>} />
        <Route path="/audit" element={<RequirePermission permission="audit.view"><AuditPage /></RequirePermission>} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
