import React, { Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AddonsProvider } from './context/AddonsContext';
import { ServerCardProvider } from './context/ServerCardContext';
import { NotificationsProvider } from './context/NotificationsContext';
import { WallpaperLayer } from './components/WallpaperLayer';
import { NavigationShell } from './components/NavigationShell';
import { CommandPalette } from './components/CommandPalette';
import { DashboardPage } from './pages/DashboardPage';
import { ThemeEditorPage } from './pages/ThemeEditorPage';
import { AddonsPage } from './pages/AddonsPage';
import { WorkspacePage } from './pages/WorkspacePage';
const LiveStudioPage = React.lazy(() =>
  import('./pages/LiveStudioPage').then((m) => ({ default: m.LiveStudioPage }))
);
import { AccountPage } from './pages/AccountPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ServerConsolePage } from './pages/ServerConsolePage';
import { FilesPage } from './pages/server/FilesPage';
import { DatabasesPage } from './pages/server/DatabasesPage';
import { SchedulesPage } from './pages/server/SchedulesPage';
import { UsersPage } from './pages/server/UsersPage';
import { BackupsPage } from './pages/server/BackupsPage';
import { NetworkPage } from './pages/server/NetworkPage';
import { StartupPage } from './pages/server/StartupPage';
import { ServerSettingsPage } from './pages/server/ServerSettingsPage';
import { ActivityPage } from './pages/server/ActivityPage';
import { ServerAddonsPage } from './pages/server/ServerAddonsPage';
import { useAddons } from './context/AddonsContext';
import { assetPath } from './utils/paths';

const PwaRuntime: React.FC = () => {
  const { addons } = useAddons();
  const enabled = addons.find((addon) => addon.id === 'pwa')?.enabled ?? false;
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const base = new URL(assetPath(''), window.location.href);
    const scriptUrl = new URL('seprator-sw.js', base).href;
    let active = true;
    if (enabled && window.isSecureContext) {
      const manifestHref = assetPath('manifest.json');
      let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"][data-seprator-pwa]');
      if (!manifestLink) {
        manifestLink = document.createElement('link');
        manifestLink.rel = 'manifest';
        manifestLink.dataset.sepratorPwa = 'true';
        document.head.appendChild(manifestLink);
      }
      manifestLink.href = manifestHref;
      void navigator.serviceWorker.register(scriptUrl, { scope: base.pathname }).catch(() => {});
    } else {
      void navigator.serviceWorker.getRegistrations().then((registrations) => {
        if (!active) return;
        return Promise.all(registrations.filter((registration) => registration.active?.scriptURL === scriptUrl).map((registration) => registration.unregister()));
      }).then(() => caches.delete('seprator-static-v1')).catch(() => {});
      document.querySelector('link[rel="manifest"][data-seprator-pwa]')?.remove();
    }
    return () => { active = false; };
  }, [enabled]);
  return null;
};
import { APP_BASENAME } from './utils/paths';

const AppShell: React.FC<{
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenPalette: () => void;
}> = ({ collapsed, onToggleCollapse, onOpenPalette }) => {
  const location = useLocation();

  if (
    location.pathname === '/editor' ||
    location.pathname === '/seprator' ||
    location.pathname === '/seprator/' ||
    location.pathname === '/seprator/editor'
  ) {
    return (
      <Suspense
        fallback={
          <div className="flex h-screen w-screen flex-col bg-seprator-bg p-6">
            <div className="h-12 w-full animate-pulse rounded-xl bg-seprator-surface" />
            <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-[280px_1fr]">
              <div className="animate-pulse rounded-xl bg-seprator-surface/70" />
              <div className="animate-pulse rounded-xl bg-seprator-surface/50" />
            </div>
          </div>
        }
      >
        <LiveStudioPage />
      </Suspense>
    );
  }

  if (location.pathname.startsWith('/auth')) {
    return (
      <Routes>
        <Route path="/auth/login" element={<LoginPage />} />
        <Route path="/auth/password" element={<ForgotPasswordPage />} />
        <Route path="/auth/password/*" element={<ForgotPasswordPage />} />
        <Route path="/auth/*" element={<LoginPage />} />
      </Routes>
    );
  }

  if (location.pathname.startsWith('/server/')) {
    return (
      <Routes>
        <Route path="/server/:id" element={<ServerConsolePage />} />
        <Route path="/server/:id/files" element={<FilesPage />} />
        <Route path="/server/:id/databases" element={<DatabasesPage />} />
        <Route path="/server/:id/schedules" element={<SchedulesPage />} />
        <Route path="/server/:id/users" element={<UsersPage />} />
        <Route path="/server/:id/backups" element={<BackupsPage />} />
        <Route path="/server/:id/network" element={<NetworkPage />} />
        <Route path="/server/:id/startup" element={<StartupPage />} />
        <Route path="/server/:id/settings" element={<ServerSettingsPage />} />
        <Route path="/server/:id/activity" element={<ActivityPage />} />
        <Route path="/server/:id/addons" element={<ServerAddonsPage />} />
        <Route path="/server/:id/*" element={<ServerConsolePage />} />
      </Routes>
    );
  }

  return (
    <NavigationShell
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      onOpenPalette={onOpenPalette}
    >
      {isAdmin => <Routes>
        <Route path="/" element={<DashboardPage isAdmin={isAdmin} />} />
        <Route path="/workspace" element={<WorkspacePage />} />
        <Route path="/theme" element={<ThemeEditorPage />} />
        <Route path="/theme-editor" element={<Navigate to="/theme" replace />} />
        <Route path="/addons" element={<AddonsPage />} />
        <Route path="/account/*" element={<AccountPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>}
    </NavigationShell>
  );
};

export const App: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <ThemeProvider>
      <AddonsProvider>
        <NotificationsProvider>
        <ServerCardProvider>
          <BrowserRouter basename={APP_BASENAME}>
            <PwaRuntime />
            <WallpaperLayer />
            <AppShell
              collapsed={collapsed}
              onToggleCollapse={() => setCollapsed((c) => !c)}
              onOpenPalette={() => setPaletteOpen(true)}
            />
            <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
          </BrowserRouter>
        </ServerCardProvider>
        </NotificationsProvider>
      </AddonsProvider>
    </ThemeProvider>
  );
};

export default App;
