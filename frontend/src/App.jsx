import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import FieldLayout from './layouts/FieldLayout';
import { Spinner, EmptyState } from './components/ui';
import { ShieldOff } from 'lucide-react';
import Login from './pages/Login';

const ExecutiveOverview = lazy(() => import('./pages/ExecutiveOverview'));
const ElectionMonitoring = lazy(() => import('./pages/ElectionMonitoring'));
const LgaManagement = lazy(() => import('./pages/LgaManagement'));
const WardManagement = lazy(() => import('./pages/WardManagement'));
const PollingUnitDirectory = lazy(() => import('./pages/PollingUnitDirectory'));
const FieldOperations = lazy(() => import('./pages/FieldOperations'));
const FieldAgents = lazy(() => import('./pages/FieldAgents'));
const FieldReports = lazy(() => import('./pages/FieldReports'));
const ReportDetail = lazy(() => import('./pages/ReportDetail'));
const Incidents = lazy(() => import('./pages/Incidents'));
const IncidentDetail = lazy(() => import('./pages/IncidentDetail'));
const VerificationCentre = lazy(() => import('./pages/VerificationCentre'));
const Analytics = lazy(() => import('./pages/Analytics'));
const SituationReports = lazy(() => import('./pages/SituationReports'));
const SituationReportView = lazy(() => import('./pages/SituationReportView'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const SystemSettings = lazy(() => import('./pages/SystemSettings'));
const FieldPortal = lazy(() => import('./pages/field/FieldPortal'));
const FieldReportView = lazy(() => import('./pages/field/FieldReportView'));

function Guard({ perm, children }) {
  const { can } = useAuth();
  if (perm && !can(...[].concat(perm))) {
    return <EmptyState icon={ShieldOff} title="Access restricted" message="Your role is not authorised to view this section. Contact the State Admin if you need access." />;
  }
  return children;
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner label="Restoring secure session…" className="h-full" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

const page = (Comp, perm) => (
  <Guard perm={perm}>
    <Suspense fallback={<Spinner />}>
      <Comp />
    </Suspense>
  </Guard>
);

export default function App() {
  const { user } = useAuth();
  const isObserver = user?.role === 'field_observer';

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/field"
        element={
          <RequireAuth>
            <FieldLayout />
          </RequireAuth>
        }
      >
        <Route index element={page(FieldPortal, 'reports:own')} />
        <Route path="reports/:id" element={page(FieldReportView, 'reports:own')} />
      </Route>
      <Route
        element={
          <RequireAuth>
            {isObserver ? <Navigate to="/field" replace /> : <AppLayout />}
          </RequireAuth>
        }
      >
        <Route index element={page(ExecutiveOverview, 'dashboard:view')} />
        <Route path="monitoring" element={page(ElectionMonitoring, 'dashboard:view')} />
        <Route path="lgas" element={page(LgaManagement, 'dashboard:view')} />
        <Route path="wards" element={page(WardManagement, 'dashboard:view')} />
        <Route path="polling-units" element={page(PollingUnitDirectory, 'dashboard:view')} />
        <Route path="field-operations" element={page(FieldOperations, 'agents:view')} />
        <Route path="agents" element={page(FieldAgents, 'agents:view')} />
        <Route path="reports" element={page(FieldReports, 'reports:view')} />
        <Route path="reports/:id" element={page(ReportDetail, 'reports:view')} />
        <Route path="incidents" element={page(Incidents, 'incidents:view')} />
        <Route path="incidents/:id" element={page(IncidentDetail, 'incidents:view')} />
        <Route path="verification" element={page(VerificationCentre, 'reports:verify')} />
        <Route path="analytics" element={page(Analytics, 'analytics:view')} />
        <Route path="situation-reports" element={page(SituationReports, 'sitreps:view')} />
        <Route path="situation-reports/:id" element={page(SituationReportView, 'sitreps:view')} />
        <Route path="users" element={page(UserManagement, 'users:view')} />
        <Route path="audit-logs" element={page(AuditLogs, 'audit:view')} />
        <Route path="settings" element={page(SystemSettings, 'settings:view')} />
        <Route path="*" element={<EmptyState title="Page not found" message="The page you requested does not exist." />} />
      </Route>
    </Routes>
  );
}
