import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router';
import { api, setAuthLostHandler } from './api/client';
import { debugEnabled } from './dev/debug';
import { applyFx, resolveTier } from './fx/fx';
import { MomentLayer } from './moments/Moments';
import ChroniclePage from './pages/Chronicle';
import Login from './pages/Login';
import MapPage from './pages/Map';
import MorePage from './pages/More';
import QuestsPage from './pages/Quests';
import StatusPage from './pages/Status';
import { setSoundEnabled } from './sound/synth';
import { refresh, useStore } from './state/store';
import { BottomNav, CommandPalette, LeftRail, LogPrompt, Toasts, TopBar } from './ui/Shell';

const SettingsPage = lazy(() => import('./pages/Settings'));
const Intro = lazy(() => import('./pages/Intro'));
const TypeTest = lazy(() => import('./dev/TypeTest'));
const DebugOverlay = lazy(() => import('./dev/DebugOverlay'));

function Layout() {
  const navigate = useNavigate();
  const status = useStore((s) => s.status);
  const error = useStore((s) => s.error);
  const [showDebug] = useState(debugEnabled);

  useEffect(() => {
    if (!status) return;
    applyFx(resolveTier(status.settings.effects), status.settings.comfort);
    setSoundEnabled(status.settings.sound);
  }, [status?.settings.effects, status?.settings.comfort, status?.settings.sound]); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh when the tab comes back (new IST day, edits from another device).
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const openPage = useCallback((page: string) => navigate(page === 'chronicle' ? '/chronicle' : '/'), [navigate]);

  if (!status) {
    return (
      <main className="grid min-h-screen place-items-center font-mono text-sm text-text-2">
        {error ? `[ SYSTEM ] ${error}` : '[ SYSTEM ] Loading…'}
      </main>
    );
  }
  if (!status.onboarded) {
    return (
      <Suspense fallback={null}>
        <Intro onDone={() => { navigate('/'); void refresh(); }} />
      </Suspense>
    );
  }
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:bg-panel focus:p-2">Skip to content</a>
      <TopBar />
      <div className="mx-auto flex max-w-[2400px] gap-4 px-3 pb-28 lg:px-5 lg:pb-6" style={{ paddingLeft: 'max(12px, var(--safe-left))', paddingRight: 'max(12px, var(--safe-right))' }}>
        <LeftRail />
        <main id="main" className="min-w-0 flex-1">
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<StatusPage />} />
              <Route path="/quests" element={<QuestsPage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/chronicle" element={<ChroniclePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/more" element={<MorePage />} />
              <Route path="/dev/type" element={<TypeTest />} />
              <Route path="*" element={<StatusPage />} />
            </Routes>
          </Suspense>
        </main>
      </div>
      <BottomNav />
      <Toasts />
      <LogPrompt />
      <CommandPalette onOpen={openPage} />
      <MomentLayer />
      {showDebug && <Suspense fallback={null}><DebugOverlay /></Suspense>}
    </>
  );
}

type Auth = { has_password: boolean; logged_in: boolean } | null;

export default function App() {
  const [auth, setAuth] = useState<Auth>(null);
  const check = useCallback(async () => {
    try {
      const a = await api<{ has_password: boolean; logged_in: boolean }>('/api/auth/state');
      setAuth(a);
      if (a.logged_in) await refresh();
    } catch {
      setAuth({ has_password: true, logged_in: false });
    }
  }, []);
  useEffect(() => {
    setAuthLostHandler(() => setAuth((a) => ({ has_password: a?.has_password ?? true, logged_in: false })));
    void check();
  }, [check]);

  if (!auth) return null;
  if (!auth.logged_in) return <Login hasPassword={auth.has_password} onDone={() => void check()} />;
  return (
    <BrowserRouter>
      <Layout />
    </BrowserRouter>
  );
}
