import { lazy, Suspense, useMemo } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './app/auth';
import { StoreProvider } from './app/store';
import { ThemeProvider } from './app/theme';
import { ToastProvider } from './app/toast';
import { AppShell } from './components/AppShell';
import { Skeleton } from './components/ui';
import { LocalRepo } from './data/localRepo';
import { SupabaseRepo } from './data/supabaseRepo';
import { supabase } from './data/supabase';
import type { Repo } from './data/models';

const Legal = lazy(() => import('./pages/Legal'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Journal = lazy(() => import('./pages/Journal'));
const ImportPage = lazy(() => import('./pages/ImportPage'));
const Performance = lazy(() => import('./pages/Performance'));
const Behavior = lazy(() => import('./pages/Behavior'));
const Doctor = lazy(() => import('./pages/Doctor'));
const Notebook = lazy(() => import('./pages/Notebook'));
const Coach = lazy(() => import('./pages/Coach'));
const Reports = lazy(() => import('./pages/Reports'));
const SettingsPage = lazy(() => import('./pages/Settings'));

const Fallback = () => <div className="space-y-4 p-6" role="status" aria-label="Loading"><Skeleton className="h-8 w-48" /><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;

function Authed() {
  const { userId, mode } = useAuth();
  const repo = useMemo<Repo>(
    () => (mode === 'supabase' && supabase && userId ? new SupabaseRepo(supabase, userId) : new LocalRepo(window.localStorage)),
    [mode, userId],
  );
  return (
    <StoreProvider repo={repo} key={userId ?? 'demo'}>
      <Suspense fallback={<Fallback />}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Dashboard />} />
            <Route path="journal" element={<Journal />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="performance" element={<Performance />} />
            <Route path="behavior" element={<Behavior />} />
            <Route path="doctor" element={<Doctor />} />
            <Route path="notebook" element={<Notebook />} />
            <Route path="coach" element={<Coach />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<Navigate to="/settings/plan" replace />} />
            <Route path="settings/:tab" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </StoreProvider>
  );
}

function Gate() {
  const { status } = useAuth();
  if (status === 'loading') return <div className="grid min-h-screen place-items-center text-sm text-muted" role="status">Loading…</div>;
  if (status === 'signedOut') return <Suspense fallback={<Fallback />}><AuthPage /></Suspense>;
  return <Authed />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/terms" element={<Suspense fallback={<Fallback />}><Legal /></Suspense>} />
              <Route path="/privacy" element={<Suspense fallback={<Fallback />}><Legal /></Suspense>} />
              <Route path="*" element={<Gate />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
