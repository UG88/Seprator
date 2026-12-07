import React, { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Command,
  Globe,
  LayoutGrid,
  LogOut,
  Menu,
  MoreHorizontal,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Server,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useSepratorTheme } from '../context/ThemeContext';
import { SUPPORTED_LOCALES, translate } from '../data/i18n';
import { LocaleCode } from '../types/seprator';
import { SepratorSelect } from './SepratorSelect';
import { BrandLogo } from './BrandLogo';
import { getSessionCache, setSessionCache } from '../api/pterodactyl';

interface NavigationShellProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenPalette: () => void;
  children: React.ReactNode;
}

interface AccountInfo {
  username: string;
  email: string;
  admin: boolean;
}

export const NavigationShell: React.FC<NavigationShellProps> = ({
  collapsed,
  onToggleCollapse,
  onOpenPalette,
  children,
}) => {
  const {
    tokens,
    locale,
    setLocale,
    activePresetId,
    allPresets,
    applyPreset,
    panelTarget,
    siteName,
    logoUrl,
    showStudioShortcut,
  } = useSepratorTheme();
  const displayBrand = (siteName.trim() || 'SEPRATOR').toUpperCase();
  const isStudioIframe =
    typeof window !== 'undefined' &&
    (window.location.search.includes('studio_preview=1') || window.self !== window.top);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [account, setAccount] = useState<AccountInfo | null>(() =>
    getSessionCache<AccountInfo>('seprator:cache:account')
  );
  const profileRef = useRef<HTMLDivElement>(null);
  const navPreset = tokens.navPreset ?? 'grouped-dropdown';
  const layoutMode = navPreset === 'top-nav' ? 'top-nav' : tokens.layoutMode;
  const isBottomDock = tokens.mobileNavMode === 'bottom-dock';
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    OVERVIEW: true,
    CUSTOMIZATION: true,
    ACCOUNT: true,
  });
  const toggleGroup = (g: string) => setOpenGroups((p) => ({ ...p, [g]: !p[g] }));
  const isIconView = collapsed || navPreset === 'icon-rail';

  useEffect(() => {
    let mounted = true;
    fetch('/api/client/account', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!mounted || !json?.attributes) return;
        const a = json.attributes as Record<string, unknown>;
        const nextAccount = {
          username: String(a.username ?? 'User'),
          email: String(a.email ?? ''),
          admin: Boolean(a.admin),
        };
        setAccount(nextAccount);
        setSessionCache('seprator:cache:account', nextAccount);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [profileOpen]);

  const handleLogout = () => {
    if (isStudioIframe) {
      sessionStorage.setItem('seprator:studio-logged-out', '1');
      window.parent.postMessage({ type: 'seprator:studio-logout' }, '*');
      return;
    }
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    const xsrf = match ? decodeURIComponent(match[1]) : '';
    fetch('/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
      },
    })
      .finally(() => {
        window.location.assign('/auth/login');
      });
  };

  useEffect(() => {
    if (!mobileMenuOpen && !moreSheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setMoreSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen, moreSheetOpen]);

  const navItems = [
    { to: '/', label: translate(locale, 'nav.servers'), shortLabel: 'Dashboard', icon: Server, end: true },
    { to: '/addons', label: translate(locale, 'nav.addons'), shortLabel: 'Addons', icon: Puzzle },
    { to: '/theme', label: translate(locale, 'nav.themeEditor'), shortLabel: 'Theme', icon: Palette },
    { to: '/workspace', label: translate(locale, 'nav.workspace'), shortLabel: 'Workspace', icon: LayoutGrid },
  ];

  const isLivePanel = panelTarget !== 'standalone';

  const panelLinks = [
    { href: '/account', label: 'Account', icon: User },
    { href: '/admin', label: 'Admin', icon: Shield },
  ];

  const themeOptions = allPresets.map((p) => ({
    value: p.id,
    label: p.name,
    swatchColor: p.tokens.primary,
    secondarySwatch: p.tokens.background,
  }));

  const localeOptions = SUPPORTED_LOCALES.map((loc) => ({
    value: loc.code,
    label: loc.code.toUpperCase(),
    hint: loc.nativeName,
  }));

  const mainPaddingBottom = isBottomDock ? 'pb-24 md:pb-6' : 'pb-6';

  const isSidebarProfile = tokens.profilePosition === 'sidebar-bottom' && layoutMode !== 'top-nav';

  const renderProfileMenu = (placement: 'top' | 'sidebar-bottom', compact = false) => (
    <div ref={profileRef} className="relative">
      <button
        type="button"
        onClick={() => setProfileOpen((o) => !o)}
        aria-label="Account Menu"
        className={`seprator-control flex items-center gap-2 text-seprator-text hover:border-seprator-primary ${
          placement === 'sidebar-bottom' && !compact ? 'w-full justify-between' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center bg-seprator-primary font-mono text-[11px] font-bold text-white ${
              tokens.profileAvatarShape === 'squircle' ? 'rounded-lg' : 'rounded-full'
            }`}
          >
            {(account?.username?.[0] ?? 'S').toUpperCase()}
          </span>
          {tokens.profileStyle !== 'minimal-avatar' && !compact && (
            <div className={`min-w-0 text-left ${placement === 'top' ? 'hidden sm:block' : ''}`}>
              <div className="max-w-[7.5rem] truncate text-xs font-medium leading-tight">
                {account?.username ?? (isLivePanel ? 'Account' : 'UNTILGAMER')}
              </div>
              {(tokens.profileStyle === 'full-card' || placement === 'sidebar-bottom') &&
                tokens.profileShowEmail &&
                account?.email && (
                  <div className="max-w-[7.5rem] truncate font-mono text-[9px] text-seprator-muted">
                    {account.email}
                  </div>
                )}
            </div>
          )}
        </div>
        {tokens.profileShowRoleBadge &&
          !compact &&
          (tokens.profileStyle === 'full-card' || tokens.profileStyle === 'avatar-role-badge') &&
          (account?.admin || !isLivePanel) && (
            <span className="hidden rounded bg-seprator-primary/20 px-1.5 py-0.5 font-mono text-[9px] text-seprator-primary-hover md:inline">
              ADMIN
            </span>
          )}
        {tokens.profileStyle !== 'minimal-avatar' && !compact && (
          <ChevronDown className="h-3 w-3 shrink-0 text-seprator-muted" />
        )}
      </button>

      {profileOpen && (
        <div
          className={`seprator-glass seprator-fade-up absolute z-50 w-60 p-2 shadow-2xl ${
            placement === 'sidebar-bottom' ? 'bottom-full left-0 mb-2' : 'right-0 mt-1.5'
          }`}
          style={{ backgroundColor: 'var(--seprator-card-solid)' }}
        >
          <div className="border-b border-seprator-border px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-seprator-text">
                {account?.username ?? 'Seprator User'}
              </span>
              {tokens.profileShowRoleBadge && account?.admin && (
                <span className="rounded bg-seprator-primary/20 px-1.5 py-0.5 font-mono text-[9px] text-seprator-primary-hover">
                  ADMIN
                </span>
              )}
            </div>
            {tokens.profileShowEmail && account?.email && (
              <div className="mt-0.5 truncate font-mono text-[10px] text-seprator-muted">{account.email}</div>
            )}
          </div>
          <div className="mt-1 space-y-1 text-xs">
            <NavLink
              to="/account"
              onClick={() => setProfileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
            >
              <User className="h-3.5 w-3.5" /> Account Settings
            </NavLink>
            {(account?.admin || isLivePanel) && (
              <a
                href="/admin"
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
              >
                <Shield className="h-3.5 w-3.5" /> Admin Panel
              </a>
            )}
            {showStudioShortcut && (
              <NavLink
                to="/editor"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
              >
                <Palette className="h-3.5 w-3.5" /> Seprator Studio
              </NavLink>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-400 hover:bg-rose-500/15"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderTopControls = () => (
    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
      <button
        type="button"
        onClick={onOpenPalette}
        aria-label="Open Command Palette"
        className="seprator-control flex items-center gap-1.5 text-seprator-muted hover:border-seprator-primary hover:text-seprator-text"
      >
        <Command className="h-3.5 w-3.5 text-seprator-primary" />
        <span className="hidden sm:inline">Search</span>
        <kbd className="hidden rounded border border-seprator-border px-1.5 py-0.5 font-mono text-[10px] sm:inline">
          Ctrl+K
        </kbd>
      </button>

      <SepratorSelect
        ariaLabel="Theme Preset"
        value={activePresetId}
        options={themeOptions}
        onChange={applyPreset}
        align="right"
        className="w-28 sm:w-40"
      />

      <SepratorSelect
        ariaLabel="Language"
        value={locale}
        options={localeOptions}
        onChange={(v) => setLocale(v as LocaleCode)}
        prefixIcon={<Globe className="h-3.5 w-3.5 shrink-0 text-seprator-cyan" />}
        align="right"
        className="w-20 sm:w-24"
      />

      {/* Profile Menu (top header or mobile fallback when pinned to sidebar-bottom) */}
      <div className={isSidebarProfile ? 'md:hidden' : ''}>{renderProfileMenu('top')}</div>
    </div>
  );

  // Mobile Bottom Dock (< 768px) + More Bottom Sheet
  const renderMobileBottomDock = () =>
    isBottomDock ? (
      <>
        <nav
          aria-label="Mobile Bottom Navigation"
          className="seprator-navbar fixed inset-x-0 bottom-0 z-40 border-t border-seprator-border px-2 pt-1.5 md:hidden"
          style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        >
          <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
            {navItems.map(({ to, shortLabel, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors ${
                    isActive
                      ? 'bg-seprator-primary/20 text-seprator-primary-hover'
                      : 'text-seprator-muted hover:text-seprator-text'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex h-6 w-10 items-center justify-center rounded-full transition-colors ${
                        isActive ? 'bg-seprator-primary text-white shadow-[0_0_12px_var(--seprator-primary)]' : ''
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">{shortLabel}</span>
                  </>
                )}
              </NavLink>
            ))}

            <button
              type="button"
              onClick={() => setMoreSheetOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium text-seprator-muted hover:text-seprator-text"
            >
              <span className="flex h-6 w-10 items-center justify-center rounded-full">
                <MoreHorizontal className="h-4 w-4" />
              </span>
              <span>More</span>
            </button>
          </div>
        </nav>

        {moreSheetOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-black/70 backdrop-blur-sm md:hidden"
            onClick={() => setMoreSheetOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="More Options"
          >
            <div
              className="seprator-glass seprator-scroll-contain w-full max-w-lg rounded-b-none rounded-t-2xl border-t border-seprator-border p-5 shadow-2xl"
              style={{
                backgroundColor: 'var(--seprator-card-solid)',
                paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between border-b border-seprator-border pb-3">
                <div className="flex items-center gap-2.5">
                  <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-7 w-7" />
                  <div>
                    <div className="font-display text-sm font-bold text-seprator-text">{displayBrand}</div>
                    <div className="font-mono text-[10px] text-seprator-subtle">v1.0.0 • UNTILGAMER (UG88)</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(false)}
                  className="rounded-lg p-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onOpenPalette();
                  }}
                  className="seprator-control flex w-full items-center justify-between text-seprator-text"
                >
                  <span className="flex items-center gap-2">
                    <Command className="h-4 w-4 text-seprator-primary" /> Quick Command Palette
                  </span>
                  <kbd className="rounded border border-seprator-border px-1.5 py-0.5 font-mono text-[10px]">
                    Ctrl+K
                  </kbd>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="mb-1 text-[11px] text-seprator-muted">Theme</div>
                    <SepratorSelect
                      ariaLabel="Mobile Sheet Theme"
                      value={activePresetId}
                      options={themeOptions}
                      onChange={applyPreset}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-seprator-muted">Language</div>
                    <SepratorSelect
                      ariaLabel="Mobile Sheet Language"
                      value={locale}
                      options={localeOptions}
                      onChange={(v) => setLocale(v as LocaleCode)}
                      className="w-full"
                    />
                  </div>
                </div>

                {isLivePanel && (
                  <div className="grid grid-cols-2 gap-2">
                    {panelLinks.map(({ href, label, icon: Icon }) => (
                      <a
                        key={href}
                        href={href}
                        className="seprator-control flex items-center justify-center gap-1.5 text-seprator-text hover:border-seprator-primary"
                      >
                        <Icon className="h-3.5 w-3.5 text-seprator-cyan" />
                        <span>{label}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    ) : null;

  // Optional Top Drawer (< 768px when mobileNavMode === 'top-drawer')
  const renderMobileDrawer = () =>
    !isBottomDock && mobileMenuOpen ? (
      <div
        className="fixed inset-0 z-50 flex overflow-hidden bg-black/70 backdrop-blur-sm md:hidden"
        onClick={() => setMobileMenuOpen(false)}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Navigation"
      >
        <aside
          className="seprator-scroll-contain flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto border-r border-seprator-border bg-seprator-sidebar p-4 shadow-2xl"
          style={{ backgroundColor: 'var(--seprator-card-solid)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div>
            <div className="flex items-center justify-between border-b border-seprator-border pb-4">
              <div className="flex items-center gap-2.5">
                <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-8 w-8" />
                <span className="font-display text-base font-bold tracking-wider text-seprator-text">
                  {displayBrand}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="mt-4 space-y-1.5">
              {navItems.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-seprator-primary text-white'
                        : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
              {isLivePanel &&
                panelLinks.map(({ href, label, icon: Icon }) => (
                  <a
                    key={href}
                    href={href}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-seprator-muted transition-colors hover:bg-seprator-surface hover:text-seprator-text"
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </a>
                ))}
            </nav>
          </div>

          <div className="space-y-2 border-t border-seprator-border pt-4">
            <div className="font-mono text-[11px] text-seprator-subtle">
              Seprator v1.0.0 • UNTILGAMER (UG88)
            </div>
          </div>
        </aside>
      </div>
    ) : null;

  if (layoutMode === 'top-nav') {
    return (
      <div className="relative z-10 flex min-h-screen flex-col overflow-x-hidden">
        {renderMobileDrawer()}
        {renderMobileBottomDock()}
        <header className="seprator-navbar sticky top-0 z-30 border-b border-seprator-border">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4 md:px-6">
            <div className="flex items-center gap-2.5 md:gap-6">
              {!isBottomDock && (
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  onClick={() => setMobileMenuOpen(true)}
                  className="seprator-control text-seprator-muted hover:text-seprator-text md:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
              )}
              <div className="flex items-center gap-2">
                <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-7 w-7 sm:h-8 sm:w-8" />
                <span className="hidden font-display text-base font-bold tracking-wider text-seprator-text sm:inline">
                  {displayBrand}
                </span>
              </div>
              <nav className="hidden items-center gap-1 md:flex">
                {navItems.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-seprator-primary text-white'
                          : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </NavLink>
                ))}
                {isLivePanel &&
                  panelLinks.map(({ href, label, icon: Icon }) => (
                    <a
                      key={href}
                      href={href}
                      className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-seprator-muted transition-colors hover:bg-seprator-surface hover:text-seprator-text"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </a>
                  ))}
              </nav>
            </div>
            {renderTopControls()}
          </div>
        </header>
        <main className={`mx-auto w-full max-w-7xl min-w-0 flex-1 p-3 sm:p-4 md:p-6 ${mainPaddingBottom}`}>
          {children}
        </main>
        <footer className="hidden border-t border-seprator-border px-6 py-3 text-center font-mono text-[11px] text-seprator-subtle md:block">
          Seprator v1.0.0 • UNTILGAMER (UG88)
        </footer>
      </div>
    );
  }

  if (layoutMode === 'floating-rail') {
    return (
      <div className="relative z-10 flex min-h-screen overflow-x-hidden">
        {renderMobileDrawer()}
        {renderMobileBottomDock()}
        <aside className="fixed left-3 top-3 bottom-3 z-30 hidden w-16 flex-col items-center justify-between rounded-2xl border border-seprator-border bg-seprator-sidebar py-4 backdrop-blur-xl shadow-2xl md:flex">
          <div className="flex flex-col items-center gap-4">
            <NavLink to="/" className="flex h-10 w-10 items-center justify-center rounded-xl transition-transform hover:scale-105">
              <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-9 w-9" />
            </NavLink>
            <div className="h-px w-8 bg-seprator-border" />
            <nav className="flex flex-col items-center gap-2">
              {navItems.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  title={label}
                  className={({ isActive }) =>
                    `flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                      isActive
                        ? 'bg-seprator-primary text-white shadow-[0_0_16px_var(--seprator-primary)]'
                        : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                </NavLink>
              ))}
              {isLivePanel &&
                panelLinks.map(({ href, label, icon: Icon }) => (
                  <a
                    key={href}
                    href={href}
                    title={label}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-seprator-muted transition-all hover:bg-seprator-surface hover:text-seprator-text"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
            </nav>
          </div>
          {isSidebarProfile ? (
            <div className="px-2">{renderProfileMenu('sidebar-bottom', true)}</div>
          ) : (
            <div className="font-mono text-[9px] text-seprator-subtle" title="Seprator v1.0.0 by UNTILGAMER (UG88)">
              v1.0
            </div>
          )}
        </aside>

        <div className="flex min-h-screen min-w-0 flex-1 flex-col pl-0 md:pl-[5.25rem]">
          <header className="seprator-navbar sticky top-2 z-20 mx-3 mt-2 flex h-14 items-center justify-between gap-2 rounded-xl border border-seprator-border px-3 sm:top-3 sm:mx-4 sm:mt-3 sm:px-4 md:mx-6">
            <div className="flex items-center gap-2">
              {!isBottomDock && (
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  onClick={() => setMobileMenuOpen(true)}
                  className="seprator-control text-seprator-muted hover:text-seprator-text md:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
              )}
              <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-6 w-6 md:hidden" />
              <span className="hidden font-display text-sm font-bold tracking-wider text-seprator-text sm:inline">
                {displayBrand}
              </span>
            </div>
            {renderTopControls()}
          </header>
          <main className={`mx-auto w-full max-w-7xl min-w-0 flex-1 p-3 sm:p-4 md:p-6 ${mainPaddingBottom}`}>
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 flex min-h-screen overflow-x-hidden">
      {renderMobileDrawer()}
      {renderMobileBottomDock()}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-seprator-border bg-seprator-sidebar backdrop-blur-xl transition-all duration-200 md:flex ${
          isIconView ? 'w-20' : 'w-60'
        }`}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-seprator-border px-4">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName={isIconView ? 'mx-auto h-8 w-8' : 'h-8 w-8'} />
            {!isIconView && (
              <span className="truncate font-display text-base font-bold tracking-wider text-seprator-text">{displayBrand}</span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            title={isIconView ? 'Expand Sidebar' : 'Icon View'}
            aria-label={isIconView ? 'Expand Sidebar' : 'Switch to Icon View'}
            className="rounded-lg p-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
          >
            {isIconView ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4 rotate-90" />}
          </button>
        </div>

        <nav className="seprator-scroll-contain flex-1 space-y-2 overflow-y-auto p-3">
          {!isIconView && navPreset === 'grouped-dropdown' ? (
            <>
              {[
                {
                  title: 'OVERVIEW',
                  items: navItems.filter((n) => n.to === '/' || n.to === '/workspace'),
                },
                {
                  title: 'CUSTOMIZATION',
                  items: navItems.filter((n) => n.to === '/addons' || n.to === '/theme'),
                },
              ].map((grp) => (
                <div key={grp.title} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(grp.title)}
                    className="flex w-full items-center justify-between px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-seprator-subtle hover:text-seprator-text"
                  >
                    <span>{grp.title}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${openGroups[grp.title] ? '' : '-rotate-90'}`}
                    />
                  </button>
                  {openGroups[grp.title] &&
                    grp.items.map(({ to, label, icon: Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-seprator-primary text-white'
                              : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{label}</span>
                      </NavLink>
                    ))}
                </div>
              ))}
              {isLivePanel && (
                <div className="space-y-1 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup('ACCOUNT')}
                    className="flex w-full items-center justify-between px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-seprator-subtle hover:text-seprator-text"
                  >
                    <span>ACCOUNT</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${openGroups.ACCOUNT ? '' : '-rotate-90'}`}
                    />
                  </button>
                  {openGroups.ACCOUNT &&
                    panelLinks.map(({ href, label, icon: Icon }) => (
                      <a
                        key={href}
                        href={href}
                        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-seprator-muted transition-colors hover:bg-seprator-surface hover:text-seprator-text"
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{label}</span>
                      </a>
                    ))}
                </div>
              )}
            </>
          ) : (
            <>
              {navItems.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  title={isIconView ? label : undefined}
                  className={({ isActive }) =>
                    `flex items-center ${isIconView ? 'justify-center' : 'gap-3'} rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-seprator-primary text-white'
                        : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isIconView && <span className="truncate">{label}</span>}
                </NavLink>
              ))}
              {isLivePanel &&
                panelLinks.map(({ href, label, icon: Icon }) => (
                  <a
                    key={href}
                    href={href}
                    title={isIconView ? label : undefined}
                    className={`flex items-center ${isIconView ? 'justify-center' : 'gap-3'} rounded-lg px-3 py-2.5 text-sm font-medium text-seprator-muted transition-colors hover:bg-seprator-surface hover:text-seprator-text`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!isIconView && <span className="truncate">{label}</span>}
                  </a>
                ))}
            </>
          )}
        </nav>

        <div className="border-t border-seprator-border p-3 font-mono text-[11px] text-seprator-subtle">
          {isSidebarProfile ? (
            renderProfileMenu('sidebar-bottom', isIconView)
          ) : tokens.profileStyle === 'sidebar-footer-card' && !isIconView ? (
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center bg-seprator-primary font-mono text-xs font-bold text-white ${
                  tokens.profileAvatarShape === 'squircle' ? 'rounded-lg' : 'rounded-full'
                }`}
              >
                {(account?.username?.[0] ?? 'S').toUpperCase()}
              </span>
              <div className="min-w-0">
                <div className="truncate font-sans text-xs font-semibold text-seprator-text">
                  {account?.username ?? 'UNTILGAMER'}
                </div>
                {tokens.profileShowEmail && (
                  <div className="truncate text-[10px] text-seprator-muted">{account?.email ?? 'v1.0.0'}</div>
                )}
              </div>
            </div>
          ) : collapsed ? (
            'v1.0'
          ) : (
            'Seprator v1.0.0 • UNTILGAMER (UG88)'
          )}
        </div>
      </aside>

      <div
        className={`flex min-h-screen min-w-0 flex-1 flex-col pl-0 transition-all duration-200 ${
          isIconView ? 'md:pl-20' : 'md:pl-60'
        }`}
      >
        <header className="seprator-navbar sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-seprator-border px-3 sm:px-4 md:px-6">
          <div className="flex items-center gap-2">
            {!isBottomDock && (
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="seprator-control text-seprator-muted hover:text-seprator-text md:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}
            <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-7 w-7 md:hidden" />
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Toggle sidebar"
              className="seprator-control hidden text-seprator-muted hover:text-seprator-text md:inline-flex"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>
          {renderTopControls()}
        </header>
        <main className={`mx-auto w-full max-w-7xl min-w-0 flex-1 p-3 sm:p-4 md:p-6 ${mainPaddingBottom}`}>
          {children}
        </main>
      </div>
    </div>
  );
};
