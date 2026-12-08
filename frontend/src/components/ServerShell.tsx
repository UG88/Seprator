import React, { useEffect, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import {
  Activity,
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Database,
  FolderOpen,
  Network,
  PlayCircle,
  Settings,
  Terminal,
  Users,
  Clock,
  Puzzle,
} from 'lucide-react';
import { PteroServer, getServer, getSessionCache, setSessionCache } from '../api/pterodactyl';
import { useSepratorTheme } from '../context/ThemeContext';
import { BrandLogo } from './BrandLogo';
import { NotificationCenterButton } from './NotificationCenterButton';
import { useAddons, useServerAddons } from '../context/AddonsContext';
import { detectGameFamily } from '../data/gameFamily';

interface ServerShellProps {
  sectionTitle: string;
  children: (ctx: { server: PteroServer | null; loading: boolean; error: string | null; reload: () => void }) => React.ReactNode;
}

const serverCache = new Map<string, PteroServer>();

function readCachedServer(id: string): PteroServer | null {
  if (!id) return null;
  return serverCache.get(id) ?? getSessionCache<PteroServer>(`seprator:cache:server:${id}`);
}

export const ServerShell: React.FC<ServerShellProps> = ({ sectionTitle, children }) => {
  const { id = '' } = useParams<{ id: string }>();
  const { tokens, siteName, logoUrl } = useSepratorTheme();
  const { addons } = useAddons();
  const serverAddons = useServerAddons(id);
  const [server, setServer] = useState<PteroServer | null>(() => readCachedServer(id));
  const [loading, setLoading] = useState<boolean>(() => !readCachedServer(id));
  const [error, setError] = useState<string | null>(null);

  const load = (showSpinner = false) => {
    if (!id) return;
    const cached = readCachedServer(id);
    if (cached) {
      setServer(cached);
      setLoading(false);
    } else if (showSpinner) {
      setLoading(true);
    }
    setError(null);
    getServer(id)
      .then((s) => {
        serverCache.set(id, s);
        setSessionCache(`seprator:cache:server:${id}`, s);
        setServer(s);
      })
      .catch((err: unknown) => {
        if (!readCachedServer(id)) {
          setError(err instanceof Error ? err.message : 'Failed to load server');
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(!readCachedServer(id));
  }, [id]);

  const displayBrand = (siteName.trim() || 'SEPRATOR').toUpperCase();

  type NavGroupName = 'GENERAL' | 'MANAGEMENT' | 'CONFIGURATION' | 'SYSTEM' | 'MINECRAFT' | 'FIVEM' | 'ARK' | 'ARMA REFORGER' | 'HYTALE';
  interface ServerNavItem {
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    end?: boolean;
    group: NavGroupName;
  }

  const coreNavItems: ServerNavItem[] = [
    { to: `/server/${id}`, label: 'Console', icon: Terminal, end: true, group: 'GENERAL' },
    { to: `/server/${id}/activity`, label: 'Activity', icon: Activity, group: 'GENERAL' },
    { to: `/server/${id}/files`, label: 'Files', icon: FolderOpen, group: 'MANAGEMENT' },
    { to: `/server/${id}/databases`, label: 'Databases', icon: Database, group: 'MANAGEMENT' },
    { to: `/server/${id}/schedules`, label: 'Schedules', icon: Clock, group: 'MANAGEMENT' },
    { to: `/server/${id}/users`, label: 'Users', icon: Users, group: 'MANAGEMENT' },
    { to: `/server/${id}/backups`, label: 'Backups', icon: Archive, group: 'CONFIGURATION' },
    { to: `/server/${id}/network`, label: 'Network', icon: Network, group: 'CONFIGURATION' },
    { to: `/server/${id}/startup`, label: 'Startup', icon: PlayCircle, group: 'CONFIGURATION' },
    { to: `/server/${id}/settings`, label: 'Settings', icon: Settings, group: 'SYSTEM' },
  ];

  const activeFamily = server
    ? detectGameFamily(server.nest, server.egg, server.docker_image, server.invocation)
    : null;

  const FAMILY_TO_GROUP: Record<string, NavGroupName> = {
    minecraft: 'MINECRAFT',
    fivem: 'FIVEM',
    ark: 'ARK',
    'arma-reforger': 'ARMA REFORGER',
    hytale: 'HYTALE',
  };

  const MANAGEMENT_TOOL_IDS = new Set([
    'subdomain-manager',
    'server-splitter',
    'console-log-upload',
  ]);

  const addonNavItems: ServerNavItem[] = addons
    .filter((addon) => {
      if (!addon.enabled || !serverAddons.enabled(addon.id)) return false;
      const cfg = (serverAddons.config(addon.id) || addon.config || {}) as {
        server_compatibility?: { egg_ids?: unknown[]; nest_ids?: unknown[] };
      };
      const compat = cfg.server_compatibility;
      if (compat && server) {
        const eggIds = Array.isArray(compat.egg_ids) ? compat.egg_ids.map(String) : [];
        const nestIds = Array.isArray(compat.nest_ids) ? compat.nest_ids.map(String) : [];
        if (eggIds.length > 0 && !eggIds.includes(server.egg)) return false;
        if (nestIds.length > 0 && !nestIds.includes(server.nest)) return false;
      }
      if (addon.game_targets && addon.game_targets.length > 0) {
        return Boolean(activeFamily && addon.game_targets.some((g) => g.toLowerCase() === activeFamily));
      }
      return MANAGEMENT_TOOL_IDS.has(addon.id);
    })
    .map((addon) => {
      const group: NavGroupName =
        addon.game_targets && addon.game_targets.length > 0 && activeFamily
          ? FAMILY_TO_GROUP[activeFamily] ?? 'MANAGEMENT'
          : 'MANAGEMENT';
      return {
        to: `/server/${id}/addons?tool=${encodeURIComponent(addon.id)}`,
        label: addon.name,
        icon: Puzzle,
        group,
      };
    });

  const visibleNavItems = [...coreNavItems, ...addonNavItems];
  const groupOrder: NavGroupName[] = (
    ['GENERAL', 'MINECRAFT', 'FIVEM', 'ARK', 'ARMA REFORGER', 'HYTALE', 'MANAGEMENT', 'CONFIGURATION', 'SYSTEM'] as NavGroupName[]
  ).filter((g) => visibleNavItems.some((item) => item.group === g));

  const navPreset = tokens.navPreset ?? 'grouped-dropdown';
  const isTopbar = tokens.serverPageLayout === 'topbar' || navPreset === 'top-nav';
  const [iconView, setIconView] = useState(navPreset === 'icon-rail');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    GENERAL: true,
    MINECRAFT: true,
    FIVEM: true,
    ARK: true,
    'ARMA REFORGER': true,
    HYTALE: true,
    MANAGEMENT: true,
    CONFIGURATION: true,
    SYSTEM: true,
  });

  useEffect(() => {
    setIconView(navPreset === 'icon-rail');
  }, [navPreset]);

  const toggleGroup = (g: string) => setOpenGroups((p) => ({ ...p, [g]: !p[g] }));

  return (
    <div className={`relative z-10 flex min-h-screen flex-col ${isTopbar ? '' : 'md:flex-row'}`}>
      {/* Left Server Sidebar or Topbar */}
      <aside
        className={
          isTopbar
            ? 'w-full shrink-0 border-b border-seprator-border bg-seprator-sidebar backdrop-blur-xl'
            : `w-full shrink-0 border-b border-seprator-border bg-seprator-sidebar backdrop-blur-xl transition-all duration-200 md:sticky md:top-0 md:flex md:h-screen md:flex-col md:border-r md:border-b-0 ${
                iconView ? 'md:w-16' : 'md:w-60'
              }`
        }
      >
        <div className="flex h-14 items-center justify-between border-b border-seprator-border px-4">
          <NavLink to="/" className="flex min-w-0 items-center gap-2.5">
            <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-7 w-7 sm:h-8 sm:w-8" />
            {(!iconView || isTopbar) && (
              <span className="truncate font-display text-sm font-bold tracking-wider text-seprator-text">
                {displayBrand}
              </span>
            )}
          </NavLink>
          {!isTopbar && (
            <button
              type="button"
              onClick={() => setIconView((v) => !v)}
              title={iconView ? 'Expand Sidebar' : 'Icon View'}
              aria-label={iconView ? 'Expand Sidebar' : 'Switch to Icon View'}
              className="hidden rounded-lg p-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text md:inline-flex"
            >
              {iconView ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
          <NavLink
            to="/"
            className={`inline-flex items-center gap-1 rounded-md border border-seprator-border bg-seprator-surface px-2.5 py-1 text-[11px] text-seprator-muted hover:text-seprator-text ${
              isTopbar ? '' : 'md:hidden'
            }`}
          >
            <ArrowLeft className="h-3 w-3" /> Back to Dashboard
          </NavLink>
          <NotificationCenterButton />
        </div>

        {!isTopbar && (
          <div className="hidden p-3 md:block">
            <NavLink
              to="/"
              title={iconView ? 'Back to Dashboard' : undefined}
              className={`flex w-full items-center ${iconView ? 'justify-center px-2' : 'gap-2 px-3'} rounded-lg border border-seprator-border bg-seprator-surface/70 py-2 text-xs font-medium text-seprator-muted transition-colors hover:border-seprator-primary hover:text-seprator-text`}
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              {!iconView && <span>Back to Dashboard</span>}
            </NavLink>
          </div>
        )}

        <nav
          className={
            isTopbar
              ? 'flex gap-1 overflow-x-auto px-4 py-2'
              : 'seprator-scroll-contain flex gap-1 overflow-x-auto px-3 py-2 md:flex-1 md:flex-col md:overflow-y-auto md:py-1'
          }
        >
          {!isTopbar && !iconView && navPreset === 'grouped-dropdown' ? (
            groupOrder.map((group) => (
              <div key={group} className="hidden md:block md:space-y-0.5 md:pb-2">
                <button
                  type="button"
                  onClick={() => toggleGroup(group)}
                  className="flex w-full items-center justify-between px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-seprator-subtle hover:text-seprator-text"
                >
                  <span>{group}</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${openGroups[group] ? '' : '-rotate-90'}`}
                  />
                </button>
                {openGroups[group] &&
                  visibleNavItems
                    .filter((item) => item.group === group)
                    .map(({ to, label, icon: Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        className={({ isActive }) =>
                          `flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-seprator-primary text-white shadow-sm'
                              : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                          }`
                        }
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{label}</span>
                      </NavLink>
                    ))}
              </div>
            ))
          ) : null}
          {visibleNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={iconView && !isTopbar ? label : undefined}
              className={({ isActive }) =>
                `${!isTopbar && !iconView && navPreset === 'grouped-dropdown' ? 'md:hidden ' : ''}flex shrink-0 items-center ${
                  iconView && !isTopbar ? 'md:justify-center md:px-2' : 'gap-2.5 px-3'
                } rounded-lg py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-seprator-primary text-white shadow-sm'
                    : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {(!iconView || isTopbar) && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="seprator-navbar sticky top-0 z-20 flex h-14 items-center justify-between border-b border-seprator-border px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-1.5 text-xs">
            <NavLink to="/" className="text-seprator-muted hover:text-seprator-text">
              Dashboard
            </NavLink>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-seprator-subtle" />
            <span className="truncate font-semibold text-seprator-text">
              {server?.name ?? id}
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-seprator-subtle" />
            <span className="font-mono text-seprator-cyan">{sectionTitle}</span>
          </div>

          {server && (
            <span className="hidden rounded-full border border-seprator-border bg-seprator-surface px-2.5 py-0.5 font-mono text-[10px] text-seprator-muted sm:inline">
              {server.node}
            </span>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 p-4 md:p-6">
          {children({ server, loading, error, reload: load })}
        </main>
      </div>
    </div>
  );
};
