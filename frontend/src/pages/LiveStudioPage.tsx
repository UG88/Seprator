import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Compass,
  Download,
  ExternalLink,
  Image,
  LayoutGrid,
  Lock,
  Monitor,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
  Terminal,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useSepratorTheme } from '../context/ThemeContext';
import { useAddons } from '../context/AddonsContext';
import { useServerCardConfig } from '../context/ServerCardContext';
import {
  CARD_STYLE_OPTIONS,
  WALLPAPER_OPTIONS,
  compileThemeJson,
  compileTokensCss,
  contrastRatio,
  wcagGrade,
} from '../data/themes';
import { SAMPLE_SERVERS } from '../data/servers';
import { SepratorSelect } from '../components/SepratorSelect';
import {
  BarHeightOption,
  BarRadiusOption,
  BarStyleOption,
  CardBorderStyle,
  CardBorderWidth,
  CardRadiusOption,
  OpenBehaviorOption,
  PowerButtonSize,
  PowerButtonStyle,
  ServerCard,
  ServerCardLayout,
} from '../components/ServerCard';
import { AddonsPage } from './AddonsPage';
import { WorkspacePage } from './WorkspacePage';
import { assetPath } from '../utils/paths';
import {
  AvatarShape,
  CardStyle,
  ControlDensity,
  LayoutMode,
  MobileNavMode,
  NavPreset,
  ProfilePosition,
  ProfileStyle,
  ServerPageLayout,
  ThemeTokens,
  WallpaperId,
} from '../types/seprator';
import { BrandLogo } from '../components/BrandLogo';

type StudioCategory =
  | 'general'
  | 'colors'
  | 'background'
  | 'navigation'
  | 'cards'
  | 'server-console'
  | 'auth'
  | 'typography'
  | 'addons';

type ViewportPreset = 'responsive' | 'desktop' | 'tablet' | 'mobile';
type PreviewRoute = '/' | '/server/preview' | '/addons' | '/workspace' | '/settings' | '/auth/login' | '/auth/password' | '/admin';
type AuthLayoutStyle = 'centered-glass' | 'split-showcase' | 'minimal-card';

const VIEWPORT_DIMS: Record<Exclude<ViewportPreset, 'responsive'>, { w: number; h: number }> = {
  desktop: { w: 1440, h: 900 },
  tablet: { w: 768, h: 1024 },
  mobile: { w: 390, h: 844 },
};

const CATEGORIES: { id: StudioCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'general', label: 'General & Branding', icon: Sparkles },
  { id: 'colors', label: 'Colors & Surfaces', icon: Palette },
  { id: 'background', label: 'Background Media', icon: Image },
  { id: 'navigation', label: 'Navigation & Dock', icon: Compass },
  { id: 'cards', label: 'Cards & Power', icon: Server },
  { id: 'server-console', label: 'Server & Console', icon: Terminal },
  { id: 'auth', label: 'Auth & Login', icon: Lock },
  { id: 'typography', label: 'Typography & Radius', icon: Type },
  { id: 'addons', label: 'Addons & Modules', icon: Puzzle },
];

export const LiveStudioPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    tokens,
    setTokens,
    activePresetId,
    allPresets,
    applyPreset,
    saveActiveTheme,
    importThemeJson,
    resetTheme,
    noBlur,
    setNoBlur,
    animationsOff,
    setAnimationsOff,
    siteName,
    setSiteName,
    logoUrl,
    setLogoUrl,
    showStudioShortcut,
    setShowStudioShortcut,
    panelTarget,
  } = useSepratorTheme();
  const { addons, toggleAddon } = useAddons();
  const { cardConfig, setCardConfig, resetCardConfig, saveCardConfig } = useServerCardConfig();

  const [category, setCategory] = useState<StudioCategory>('general');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [mobilePanel, setMobilePanel] = useState<'controls' | 'preview'>('controls');

  // Branding state (local studio preview + synced siteName/logoUrl)
  const [brandAuthor, setBrandAuthor] = useState('UNTILGAMER (UG88)');
  const [brandTagline, setBrandTagline] = useState('Isolated Server Control Platform');
  const brandTitle = siteName.trim() || 'SEPRATOR';
  const effectiveLogo = logoUrl.trim() || assetPath('brand/seprator-mark.svg');

  // Panel Theme Mode (Client & Admin)
  const [clientPanelTheme, setClientPanelTheme] = useState<'seprator' | 'pterodactyl'>(
    () => (localStorage.getItem('seprator:client-panel-theme') as 'seprator' | 'pterodactyl') || 'seprator'
  );
  const [adminPanelTheme, setAdminPanelTheme] = useState<'seprator' | 'pterodactyl'>(
    () => (localStorage.getItem('seprator:admin-panel-theme') as 'seprator' | 'pterodactyl') || 'seprator'
  );

  useEffect(() => {
    fetch('/api/seprator/panel-settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.client_theme === 'seprator' || data.client_theme === 'pterodactyl') {
          setClientPanelTheme(data.client_theme);
        }
        if (data.admin_theme === 'seprator' || data.admin_theme === 'pterodactyl') {
          setAdminPanelTheme(data.admin_theme);
        }
      })
      .catch(() => {});
  }, []);

  const updatePanelSettings = (nextClient: 'seprator' | 'pterodactyl', nextAdmin: 'seprator' | 'pterodactyl') => {
    setClientPanelTheme(nextClient);
    setAdminPanelTheme(nextAdmin);
    try {
      localStorage.setItem('seprator:client-panel-theme', nextClient);
      localStorage.setItem('seprator:admin-panel-theme', nextAdmin);
    } catch {
      // ignore
    }
    fetch('/api/seprator/panel-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_theme: nextClient, admin_theme: nextAdmin }),
    }).catch(() => {});
  };

  // Auth & Login Studio state
  const [authLayout, setAuthLayout] = useState<AuthLayoutStyle>('centered-glass');
  const [authDimOpacity, setAuthDimOpacity] = useState(65);
  const [showAuthLogo, setShowAuthLogo] = useState(true);
  const [authHeading, setAuthHeading] = useState('Sign in to continue');
  const [authSubtitle, setAuthSubtitle] = useState('Enter your credentials to access your servers.');
  const [authForgotTitle, setAuthForgotTitle] = useState('Reset your password');
  const [authForgotSubtitle, setAuthForgotSubtitle] = useState('Enter your account email to receive reset instructions.');

  // Account-locked Studio Login & Live Iframe Preview
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const isLiveOrigin =
    panelTarget !== 'standalone' ||
    (typeof window !== 'undefined' && Boolean(window.__SEPRATOR_ASSET_BASE__));
  const [lockedAccount, setLockedAccount] = useState<{ email: string; username: string } | null>(null);
  const [accountChecking, setAccountChecking] = useState(isLiveOrigin);
  const [isAdmin, setIsAdmin] = useState(!isLiveOrigin);
  const [loginInput, setLoginInput] = useState('');
  const [loginPassInput, setLoginPassInput] = useState('••••••••••••');
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLiveOrigin) {
      setIsAdmin(true);
      setAccountChecking(false);
    }
    fetch('/api/client/account', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json?.attributes) return;
        const a = json.attributes as Record<string, unknown>;
        const email = String(a.email ?? '');
        const username = String(a.username ?? '');
        setLockedAccount({ email, username });
        setLoginInput(email || username);
        if (isLiveOrigin) {
          setIsAdmin(Boolean(a.admin));
        }
      })
      .catch(() => {})
      .finally(() => setAccountChecking(false));
  }, [isLiveOrigin]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data && e.data.type === 'seprator:studio-logout') {
        setPreviewRoute('/auth/login');
        setLoginError(null);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const pushCssToIframe = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ type: 'seprator:apply-css', css: compileTokensCss(tokens) }, '*');
    win.postMessage({ type: 'seprator:apply-tokens', tokens, cardConfig }, '*');
  };

  useEffect(() => {
    pushCssToIframe();
  }, [tokens, cardConfig]);

  // Preview Toolbar state
  const [viewport, setViewport] = useState<ViewportPreset>('responsive');
  const [customW, setCustomW] = useState(1440);
  const [customH, setCustomH] = useState(900);
  const [zoom, setZoom] = useState<'auto' | '50' | '75' | '85' | '100'>('auto');
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 1200, h: 800 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [previewRoute, setPreviewRoute] = useState<PreviewRoute>('/');
  const [refreshKey, setRefreshKey] = useState(0);
  const [addonSearch, setAddonSearch] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredAddons = useMemo(() => {
    const q = addonSearch.trim().toLowerCase();
    if (!q) return addons;
    return addons.filter(
      (a) => a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q) || a.id.includes(q)
    );
  }, [addons, addonSearch]);

  const handleViewportChange = (val: string) => {
    const v = val as ViewportPreset;
    setViewport(v);
    if (v !== 'responsive') {
      setCustomW(VIEWPORT_DIMS[v].w);
      setCustomH(VIEWPORT_DIMS[v].h);
    }
  };

  const handleSaveAll = () => {
    saveActiveTheme();
    saveCardConfig();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const handleExport = () => {
    const blob = new Blob([compileThemeJson(tokens)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'seprator-theme.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = () => {
    const res = importThemeJson(importText);
    if (!res.ok) {
      setImportError(res.error ?? 'Invalid JSON');
      return;
    }
    setImportError(null);
    setImportText('');
    setImportOpen(false);
  };

  const wpOption = WALLPAPER_OPTIONS.find((w) => w.id === tokens.wallpaperId);
  const wpUrl = tokens.wallpaperId === 'custom' ? tokens.customWallpaperUrl.trim() : wpOption?.url ?? null;

  const isMobilePreview = viewport === 'mobile' || (viewport !== 'responsive' && customW < 768);
  const zoomScale =
    viewport === 'responsive'
      ? zoom === 'auto'
        ? 1
        : Number(zoom) / 100
      : zoom === 'auto'
        ? Math.max(0.25, Math.min(1, (stageSize.w - 32) / customW, (stageSize.h - 32) / customH))
        : Number(zoom) / 100;
  const textRatio = contrastRatio(tokens.textPrimary, tokens.background);

  const activeCategoryMeta = CATEGORIES.find((c) => c.id === category)!;

  if (isLiveOrigin && accountChecking) {
    return (
      <div className="relative z-10 flex h-screen w-screen flex-col overflow-hidden bg-seprator-bg text-seprator-text">
        <div className="flex h-14 items-center justify-between border-b border-seprator-border bg-seprator-sidebar px-4">
          <div className="h-5 w-40 animate-pulse rounded bg-seprator-surface" />
          <div className="flex gap-2">
            <div className="h-8 w-24 animate-pulse rounded-lg bg-seprator-surface" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-seprator-surface" />
          </div>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="hidden w-72 shrink-0 space-y-3 border-r border-seprator-border bg-seprator-sidebar p-4 lg:block">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 w-full animate-pulse rounded-lg bg-seprator-surface" />
            ))}
          </div>
          <div className="flex-1 p-6">
            <div className="seprator-glass h-full w-full animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (isLiveOrigin && !isAdmin) {
    return (
      <div className="relative z-10 flex h-screen w-screen items-center justify-center bg-seprator-bg p-6 text-seprator-text">
        <div className="seprator-glass max-w-md space-y-3 p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="font-display text-lg font-bold">Admin Access Required</h1>
          <p className="text-xs text-seprator-muted">
            Seprator Studio is restricted to panel administrators. Sign in with an administrator account to customize theme tokens.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 flex h-screen w-screen flex-col overflow-hidden bg-seprator-bg text-seprator-text">
      {/* Mobile Top Toggle (< lg) */}
      <div className="flex items-center justify-between border-b border-seprator-border bg-seprator-sidebar px-3 py-2 lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="seprator-control flex items-center gap-1 text-seprator-muted"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Exit
          </button>
          <span className="font-display text-xs font-bold tracking-wider">SEPRATOR STUDIO</span>
        </div>
        <div className="flex rounded-lg border border-seprator-border bg-seprator-surface p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMobilePanel('controls')}
            className={`rounded-md px-2.5 py-1 font-medium ${
              mobilePanel === 'controls' ? 'bg-seprator-primary text-white' : 'text-seprator-muted'
            }`}
          >
            Controls
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel('preview')}
            className={`rounded-md px-2.5 py-1 font-medium ${
              mobilePanel === 'preview' ? 'bg-seprator-primary text-white' : 'text-seprator-muted'
            }`}
          >
            Preview
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* 1. Far-Left Icon Rail */}
        <aside className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-seprator-border bg-seprator-sidebar py-3">
          <div className="flex flex-col items-center gap-2">
            <img src={effectiveLogo} alt="Seprator" className="mb-1 h-8 w-8" />
            <div className="h-px w-7 bg-seprator-border" />
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={cat.label}
                  onClick={() => {
                    setCategory(cat.id);
                    setDrawerOpen(true);
                    setMobilePanel('controls');
                  }}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                    isActive
                      ? 'bg-seprator-primary text-white shadow-[0_0_14px_var(--seprator-primary)]'
                      : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              title={drawerOpen ? 'Collapse Drawer' : 'Expand Drawer'}
              onClick={() => setDrawerOpen((o) => !o)}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-seprator-border text-seprator-muted hover:text-seprator-text lg:flex"
            >
              {drawerOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>
            <button
              type="button"
              title="Back to Panel"
              onClick={() => navigate('/')}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-seprator-border text-seprator-muted hover:border-seprator-primary hover:text-seprator-text"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* 2. Left Settings Drawer */}
        {drawerOpen && (
          <aside
            className={`${
              mobilePanel === 'controls' ? 'flex' : 'hidden lg:flex'
            } w-full shrink-0 flex-col border-r border-seprator-border bg-seprator-sidebar lg:w-80`}
          >
            <div className="flex items-center justify-between border-b border-seprator-border px-4 py-3">
              <div>
                <div className="font-display text-sm font-bold text-seprator-text">{activeCategoryMeta.label}</div>
                <div className="font-mono text-[10px] text-seprator-subtle">Seprator Studio v1.0.0</div>
              </div>
              <span className="rounded bg-seprator-surface px-2 py-0.5 font-mono text-[10px] text-seprator-cyan">
                LIVE
              </span>
            </div>

            <div className="seprator-scroll-contain flex-1 space-y-4 overflow-y-auto p-4 text-xs">
              {category === 'general' && (
                <>
                  <div>
                    <label className="mb-1.5 block font-semibold text-seprator-text">Active Theme Preset</label>
                    <SepratorSelect
                      ariaLabel="Studio Theme Preset"
                      value={activePresetId}
                      onChange={applyPreset}
                      className="w-full"
                      options={allPresets.map((p) => ({
                        value: p.id,
                        label: p.name,
                        swatchColor: p.tokens.primary,
                        secondarySwatch: p.tokens.background,
                      }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-semibold text-seprator-text">Client Panel Theme</label>
                    <SepratorSelect
                      ariaLabel="Client Panel Theme"
                      value={clientPanelTheme}
                      onChange={(v) => updatePanelSettings(v as 'seprator' | 'pterodactyl', adminPanelTheme)}
                      className="w-full"
                      options={[
                        { value: 'seprator', label: 'Seprator', swatchColor: tokens.primary },
                        { value: 'pterodactyl', label: 'Pterodactyl Default', swatchColor: '#64748b' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-semibold text-seprator-text">Admin Panel Theme</label>
                    <SepratorSelect
                      ariaLabel="Admin Panel Theme"
                      value={adminPanelTheme}
                      onChange={(v) => updatePanelSettings(clientPanelTheme, v as 'seprator' | 'pterodactyl')}
                      className="w-full"
                      options={[
                        { value: 'seprator', label: 'Seprator', swatchColor: tokens.primary },
                        { value: 'pterodactyl', label: 'Pterodactyl Default', swatchColor: '#64748b' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-semibold text-seprator-text">Brand Name</label>
                    <input
                      type="text"
                      value={siteName}
                      onChange={(e) => setSiteName(e.target.value)}
                      placeholder="Seprator"
                      className="seprator-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-semibold text-seprator-text">Brand Logo URL</label>
                    <input
                      type="url"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="brand/seprator-mark.svg"
                      className="seprator-input w-full font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-semibold text-seprator-text">Author Credit</label>
                    <input
                      type="text"
                      value={brandAuthor}
                      onChange={(e) => setBrandAuthor(e.target.value)}
                      className="seprator-input w-full font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-semibold text-seprator-text">Tagline</label>
                    <input
                      type="text"
                      value={brandTagline}
                      onChange={(e) => setBrandTagline(e.target.value)}
                      className="seprator-input w-full"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Studio Shortcut in Profile Menu</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={showStudioShortcut}
                      onChange={(e) => setShowStudioShortcut(e.target.checked)}
                    />
                  </label>
                </>
              )}

              {category === 'colors' && (
                <>
                  <div className="flex items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span className="text-seprator-muted">WCAG Text / BG</span>
                    <span className="font-mono font-semibold tabular-nums text-seprator-cyan">
                      {textRatio}:1 ({wcagGrade(textRatio)})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        ['primary', 'Primary Accent'],
                        ['primaryHover', 'Primary Hover'],
                        ['accentCyan', 'Secondary Highlight'],
                        ['background', 'Canvas Base'],
                        ['sidebar', 'Sidebar Base'],
                        ['card', 'Card Base'],
                        ['surface', 'Surface Base'],
                        ['textPrimary', 'Text Primary'],
                        ['textMuted', 'Text Muted'],
                      ] as [keyof ThemeTokens, string][]
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                      >
                        <span className="text-seprator-text">{label}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-seprator-muted">{String(tokens[key])}</span>
                          <input
                            type="color"
                            value={String(tokens[key]).slice(0, 7)}
                            onChange={(e) => setTokens((p) => ({ ...p, [key]: e.target.value }))}
                            className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                        </div>
                      </label>
                    ))}
                  </div>
                </>
              )}

              {category === 'background' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {WALLPAPER_OPTIONS.map((wp) => (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => setTokens((p) => ({ ...p, wallpaperId: wp.id as WallpaperId }))}
                        className={`overflow-hidden rounded-lg border text-left ${
                          tokens.wallpaperId === wp.id ? 'border-seprator-primary ring-1 ring-seprator-primary/40' : 'border-seprator-border'
                        }`}
                      >
                        <div className="h-12 bg-seprator-surface">
                          {wp.url ? (
                            <img src={wp.url} alt={wp.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center font-mono text-[10px] text-seprator-subtle">
                              {wp.id === 'pure-obsidian' ? 'Solid' : 'URL'}
                            </div>
                          )}
                        </div>
                        <div className="bg-seprator-surface px-2 py-1 text-[11px] font-medium">{wp.name}</div>
                      </button>
                    ))}
                  </div>
                  {tokens.wallpaperId === 'custom' && (
                    <input
                      type="url"
                      value={tokens.customWallpaperUrl}
                      onChange={(e) => setTokens((p) => ({ ...p, customWallpaperUrl: e.target.value }))}
                      placeholder="https://example.com/bg.jpg"
                      className="seprator-input w-full font-mono"
                    />
                  )}
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Wallpaper Blur</span>
                      <span className="font-mono tabular-nums">{tokens.wallpaperBlurPx}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={tokens.wallpaperBlurPx}
                      onChange={(e) => setTokens((p) => ({ ...p, wallpaperBlurPx: Number(e.target.value) }))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Dim Overlay</span>
                      <span className="font-mono tabular-nums">{tokens.dimOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      value={tokens.dimOpacity}
                      onChange={(e) => setTokens((p) => ({ ...p, dimOpacity: Number(e.target.value) }))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Disable Glass Blur</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={noBlur}
                      onChange={(e) => setNoBlur(e.target.checked)}
                    />
                  </label>
                </>
              )}

              {category === 'navigation' && (
                <>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Navbar Preset</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['grouped-dropdown', 'Grouped Dropdowns'],
                          ['flat-sidebar', 'Flat Sidebar'],
                          ['icon-rail', 'Icon Rail'],
                          ['top-nav', 'Top Nav'],
                        ] as [NavPreset, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-2.5 py-2 text-[11px]"
                        >
                          <input
                            type="radio"
                            name="studio-nav-preset"
                            className="seprator-radio"
                            checked={(tokens.navPreset ?? 'grouped-dropdown') === id}
                            onChange={() =>
                              setTokens((p) => ({
                                ...p,
                                navPreset: id,
                                layoutMode:
                                  id === 'top-nav'
                                    ? 'top-nav'
                                    : id === 'icon-rail'
                                      ? 'floating-rail'
                                      : p.layoutMode === 'top-nav'
                                        ? 'docked-sidebar'
                                        : p.layoutMode,
                              }))
                            }
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Desktop Layout Mode</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['floating-rail', 'Floating Rail'],
                          ['docked-sidebar', 'Docked Sidebar'],
                          ['top-nav', 'Top Nav'],
                        ] as [LayoutMode, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-layout"
                            className="seprator-radio"
                            checked={tokens.layoutMode === id}
                            onChange={() =>
                              setTokens((p) => ({
                                ...p,
                                layoutMode: id,
                                navPreset:
                                  id === 'top-nav'
                                    ? 'top-nav'
                                    : id === 'floating-rail'
                                      ? 'icon-rail'
                                      : p.navPreset === 'top-nav' || p.navPreset === 'icon-rail'
                                        ? 'grouped-dropdown'
                                        : p.navPreset,
                              }))
                            }
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Mobile Navigation (&lt; 768px)</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['bottom-dock', 'Bottom Dock'],
                          ['top-drawer', 'Top Drawer'],
                        ] as [MobileNavMode, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-mobile-nav"
                            className="seprator-radio"
                            checked={tokens.mobileNavMode === id}
                            onChange={() => setTokens((p) => ({ ...p, mobileNavMode: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Navbar Opacity</span>
                      <span className="font-mono tabular-nums">{tokens.navbarOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={95}
                      value={tokens.navbarOpacity}
                      onChange={(e) => setTokens((p) => ({ ...p, navbarOpacity: Number(e.target.value) }))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Navbar Blur</span>
                      <span className="font-mono tabular-nums">{tokens.navbarBlurPx}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={tokens.navbarBlurPx}
                      onChange={(e) => setTokens((p) => ({ ...p, navbarBlurPx: Number(e.target.value) }))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                </>
              )}

              {category === 'cards' && (
                <>
                  <div>
                    <div className="mb-1.5 font-semibold text-seprator-text">Global Card Surface</div>
                    <SepratorSelect
                      ariaLabel="Global Card Style"
                      value={tokens.cardStyle}
                      onChange={(v) => setTokens((p) => ({ ...p, cardStyle: v as CardStyle }))}
                      className="w-full"
                      options={CARD_STYLE_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 font-semibold text-seprator-text">Server Card Open Mode</div>
                    <SepratorSelect
                      ariaLabel="Server Card Open Mode"
                      value={cardConfig.openBehavior}
                      onChange={(v) => setCardConfig((c) => ({ ...c, openBehavior: v as OpenBehaviorOption }))}
                      className="w-full"
                      options={[
                        { value: 'both', label: 'Both (Card + Button)' },
                        { value: 'card', label: 'Click Card Only' },
                        { value: 'button', label: 'Manage Button Only' },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 font-semibold text-seprator-text">Server Card Layout</div>
                    <SepratorSelect
                      ariaLabel="Server Card Layout"
                      value={cardConfig.cardLayout}
                      onChange={(v) => setCardConfig((c) => ({ ...c, cardLayout: v as ServerCardLayout }))}
                      className="w-full"
                      options={[
                        { value: 'banner-split', label: 'Banner Split' },
                        { value: 'telemetry-pro', label: 'Telemetry Pro' },
                        { value: 'compact-row', label: 'Compact Row' },
                        { value: 'console-tail', label: 'Console Tail' },
                        { value: 'minimal-glass', label: 'Minimal Glass' },
                        { value: 'side-rail', label: 'Side Rail' },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="mb-1 text-[11px] text-seprator-muted">Border Style</div>
                      <SepratorSelect
                        ariaLabel="Border Style"
                        value={cardConfig.cardBorderStyle}
                        onChange={(v) => setCardConfig((c) => ({ ...c, cardBorderStyle: v as CardBorderStyle }))}
                        className="w-full"
                        options={[
                          { value: 'solid', label: 'Solid' },
                          { value: 'dashed', label: 'Dashed' },
                          { value: 'accent-rim', label: 'Accent Rim' },
                          { value: 'glow', label: 'Glow' },
                          { value: 'none', label: 'None' },
                        ]}
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] text-seprator-muted">Border Width</div>
                      <SepratorSelect
                        ariaLabel="Border Width"
                        value={String(cardConfig.cardBorderWidth)}
                        onChange={(v) => setCardConfig((c) => ({ ...c, cardBorderWidth: Number(v) as CardBorderWidth }))}
                        className="w-full"
                        options={[
                          { value: '1', label: '1px' },
                          { value: '2', label: '2px' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <div className="mb-1 text-[10px] text-seprator-muted">Bar Height</div>
                      <SepratorSelect
                        ariaLabel="Bar Height"
                        value={cardConfig.barHeight}
                        onChange={(v) => setCardConfig((c) => ({ ...c, barHeight: v as BarHeightOption }))}
                        className="w-full"
                        options={[
                          { value: 'thin', label: '4px' },
                          { value: 'standard', label: '8px' },
                          { value: 'thick', label: '12px' },
                        ]}
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-[10px] text-seprator-muted">Bar Style</div>
                      <SepratorSelect
                        ariaLabel="Bar Style"
                        value={cardConfig.barStyle}
                        onChange={(v) => setCardConfig((c) => ({ ...c, barStyle: v as BarStyleOption }))}
                        className="w-full"
                        options={[
                          { value: 'smooth', label: 'Smooth' },
                          { value: 'segmented', label: 'Seg' },
                          { value: 'glow', label: 'Glow' },
                        ]}
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-[10px] text-seprator-muted">Bar Radius</div>
                      <SepratorSelect
                        ariaLabel="Bar Radius"
                        value={cardConfig.barRadius}
                        onChange={(v) => setCardConfig((c) => ({ ...c, barRadius: v as BarRadiusOption }))}
                        className="w-full"
                        options={[
                          { value: 'rounded', label: 'Round' },
                          { value: 'square', label: 'Square' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="mb-1 text-[11px] text-seprator-muted">Power Style</div>
                      <SepratorSelect
                        ariaLabel="Power Style"
                        value={cardConfig.powerStyle}
                        onChange={(v) => setCardConfig((c) => ({ ...c, powerStyle: v as PowerButtonStyle }))}
                        className="w-full"
                        options={[
                          { value: 'icon-only', label: 'Icon Only' },
                          { value: 'icon-label', label: 'Icon + Label' },
                          { value: 'segmented', label: 'Segmented' },
                          { value: 'soft-pills', label: 'Soft Pills' },
                          { value: 'solid-glow', label: 'Solid Glow' },
                          { value: 'outline-neon', label: 'Outline Neon' },
                          { value: 'split-manage', label: 'Split + Manage' },
                          { value: 'minimal-ghost', label: 'Minimal Ghost' },
                        ]}
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] text-seprator-muted">Power Size</div>
                      <SepratorSelect
                        ariaLabel="Power Size"
                        value={cardConfig.powerSize}
                        onChange={(v) => setCardConfig((c) => ({ ...c, powerSize: v as PowerButtonSize }))}
                        className="w-full"
                        options={[
                          { value: 'compact', label: 'Compact' },
                          { value: 'standard', label: 'Standard' },
                        ]}
                      />
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Kill Button</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={cardConfig.showKill}
                      onChange={(e) => setCardConfig((c) => ({ ...c, showKill: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Hover Elevation</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={cardConfig.hoverElevation}
                      onChange={(e) => setCardConfig((c) => ({ ...c, hoverElevation: e.target.checked }))}
                    />
                  </label>
                </>
              )}

              {category === 'server-console' && (
                <>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Server Page Layout</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['sidebar', 'Left Sidebar'],
                          ['topbar', 'Top Bar'],
                        ] as [ServerPageLayout, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-server-layout"
                            className="seprator-radio"
                            checked={tokens.serverPageLayout === id}
                            onChange={() => setTokens((p) => ({ ...p, serverPageLayout: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Default Console Font Size</span>
                      <span className="font-mono tabular-nums">{tokens.consoleFontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={18}
                      value={tokens.consoleFontSize}
                      onChange={(e) => setTokens((p) => ({ ...p, consoleFontSize: Number(e.target.value) }))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Word Wrap</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.consoleWrap}
                      onChange={(e) => setTokens((p) => ({ ...p, consoleWrap: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Performance Graphs</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.showPerfGraphs}
                      onChange={(e) => setTokens((p) => ({ ...p, showPerfGraphs: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Server Info Card</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.showConsoleInfoCard}
                      onChange={(e) => setTokens((p) => ({ ...p, showConsoleInfoCard: e.target.checked }))}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPreviewRoute('/server/preview')}
                    className="seprator-control w-full text-center font-medium hover:border-seprator-primary"
                  >
                    Preview Server Console
                  </button>
                </>
              )}

              {category === 'auth' && (
                <>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Auth Layout</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['centered-glass', 'Centered Glass'],
                          ['split-showcase', 'Split Showcase'],
                          ['minimal-card', 'Minimal Card'],
                        ] as [AuthLayoutStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-auth-layout"
                            className="seprator-radio"
                            checked={authLayout === id}
                            onChange={() => setAuthLayout(id)}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Auth Wallpaper Dim</span>
                      <span className="font-mono tabular-nums">{authDimOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      value={authDimOpacity}
                      onChange={(e) => setAuthDimOpacity(Number(e.target.value))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Brand Logo</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={showAuthLogo}
                      onChange={(e) => setShowAuthLogo(e.target.checked)}
                    />
                  </label>
                  <div>
                    <label className="mb-1 block font-semibold text-seprator-text">Login Heading</label>
                    <input
                      type="text"
                      value={authHeading}
                      onChange={(e) => setAuthHeading(e.target.value)}
                      className="seprator-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-seprator-text">Login Subtitle</label>
                    <input
                      type="text"
                      value={authSubtitle}
                      onChange={(e) => setAuthSubtitle(e.target.value)}
                      className="seprator-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-seprator-text">Forgot Password Heading</label>
                    <input
                      type="text"
                      value={authForgotTitle}
                      onChange={(e) => setAuthForgotTitle(e.target.value)}
                      className="seprator-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-seprator-text">Forgot Password Subtitle</label>
                    <input
                      type="text"
                      value={authForgotSubtitle}
                      onChange={(e) => setAuthForgotSubtitle(e.target.value)}
                      className="seprator-input w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewRoute('/auth/login')}
                      className="seprator-control text-center font-medium hover:border-seprator-primary"
                    >
                      Preview Login
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewRoute('/auth/password')}
                      className="seprator-control text-center font-medium hover:border-seprator-primary"
                    >
                      Preview Reset
                    </button>
                  </div>
                </>
              )}

              {category === 'typography' && (
                <>
                  <div>
                    <div className="mb-1.5 font-semibold text-seprator-text">Control Density</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['compact', 'standard', 'comfortable'] as ControlDensity[]).map((d) => (
                        <label
                          key={d}
                          className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-2 py-1.5 capitalize"
                        >
                          <input
                            type="radio"
                            name="studio-density"
                            className="seprator-radio"
                            checked={tokens.controlDensity === d}
                            onChange={() => setTokens((p) => ({ ...p, controlDensity: d }))}
                          />
                          <span>{d}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Card Opacity</span>
                      <span className="font-mono tabular-nums">{tokens.glassOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={95}
                      value={tokens.glassOpacity}
                      onChange={(e) => setTokens((p) => ({ ...p, glassOpacity: Number(e.target.value) }))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Card Blur</span>
                      <span className="font-mono tabular-nums">{tokens.blurPx}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={tokens.blurPx}
                      onChange={(e) => setTokens((p) => ({ ...p, blurPx: Number(e.target.value) }))}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Position</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['top', 'Top Header'],
                          ['sidebar-bottom', 'Sidebar Bottom'],
                        ] as [ProfilePosition, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-position"
                            className="seprator-radio"
                            checked={tokens.profilePosition === id}
                            onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Profile Template</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['compact-pill', 'Compact Pill'],
                          ['full-card', 'Full User Card'],
                          ['avatar-role-badge', 'Avatar + Role Badge'],
                          ['minimal-avatar', 'Minimal Icon'],
                          ['sidebar-footer-card', 'Sidebar Footer Card'],
                        ] as [ProfileStyle, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-profile-style"
                            className="seprator-radio"
                            checked={tokens.profileStyle === id}
                            onChange={() => setTokens((p) => ({ ...p, profileStyle: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 font-semibold text-seprator-text">Avatar Shape</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['circle', 'Circle'],
                          ['squircle', 'Squircle'],
                        ] as [AvatarShape, string][]
                      ).map(([id, label]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2"
                        >
                          <input
                            type="radio"
                            name="studio-avatar-shape"
                            className="seprator-radio"
                            checked={tokens.profileAvatarShape === id}
                            onChange={() => setTokens((p) => ({ ...p, profileAvatarShape: id }))}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Email</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowEmail}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowEmail: e.target.checked }))}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Show Role Badge</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={tokens.profileShowRoleBadge}
                      onChange={(e) => setTokens((p) => ({ ...p, profileShowRoleBadge: e.target.checked }))}
                    />
                  </label>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-seprator-muted">Global Radius</span>
                      <span className="font-mono tabular-nums">{tokens.radiusPx}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={tokens.radiusPx}
                      onChange={(e) => {
                        const r = Number(e.target.value);
                        setTokens((p) => ({ ...p, radiusPx: r }));
                        const nearest = ([4, 10, 16, 22] as CardRadiusOption[]).reduce((a, b) =>
                          Math.abs(b - r) < Math.abs(a - r) ? b : a
                        );
                        setCardConfig((c) => ({ ...c, cardRadius: nearest }));
                      }}
                      className="seprator-range mt-2 w-full"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2">
                    <span>Reduce Motion</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={animationsOff}
                      onChange={(e) => setAnimationsOff(e.target.checked)}
                    />
                  </label>
                </>
              )}

              {category === 'addons' && (
                <>
                  <div className="seprator-input flex items-center gap-2">
                    <Search className="h-3.5 w-3.5 shrink-0 text-seprator-subtle" />
                    <input
                      type="text"
                      value={addonSearch}
                      onChange={(e) => setAddonSearch(e.target.value)}
                      placeholder="Search 61 modules..."
                      className="min-w-0 flex-1 bg-transparent text-inherit focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    {filteredAddons.map((a) => (
                      <label
                        key={a.id}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-seprator-border bg-seprator-surface/50 px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-seprator-text">{a.name}</div>
                          <div className="truncate font-mono text-[10px] text-seprator-subtle">{a.category}</div>
                        </div>
                        <input
                          type="checkbox"
                          className="seprator-checkbox"
                          checked={a.enabled}
                          onChange={() => toggleAddon(a.id)}
                        />
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Bottom Action Bar: Reset / Default / Import / Export / Save */}
            <div className="grid grid-cols-5 gap-1 border-t border-seprator-border bg-seprator-surface/60 p-2 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  resetTheme();
                  resetCardConfig();
                }}
                className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => applyPreset('seprator-obsidian')}
                className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Default</span>
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import</span>
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={handleSaveAll}
                className="flex flex-col items-center gap-0.5 rounded-lg bg-seprator-primary py-1.5 font-semibold text-white hover:bg-seprator-primary-hover"
              >
                {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                <span>{savedNotice ? 'Saved' : 'Save'}</span>
              </button>
            </div>
          </aside>
        )}

        {/* 3. Right Real-Time Preview Stage */}
        <section
          className={`${
            mobilePanel === 'preview' ? 'flex' : 'hidden lg:flex'
          } min-w-0 flex-1 flex-col overflow-hidden bg-black/30`}
        >
          {/* Preview Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-seprator-border bg-seprator-sidebar px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <SepratorSelect
                ariaLabel="Viewport Preset"
                value={viewport}
                onChange={handleViewportChange}
                prefixIcon={<Monitor className="h-3.5 w-3.5 text-seprator-cyan" />}
                className="w-40"
                options={[
                  { value: 'responsive', label: 'Responsive' },
                  { value: 'desktop', label: 'Desktop 1440×900' },
                  { value: 'tablet', label: 'Tablet 768×1024' },
                  { value: 'mobile', label: 'Mobile 390×844' },
                ]}
              />

              {viewport !== 'responsive' && (
                <div className="flex items-center gap-1 font-mono text-xs">
                  <input
                    type="number"
                    value={customW}
                    onChange={(e) => setCustomW(Math.max(320, Number(e.target.value)))}
                    aria-label="Preview Width"
                    className="seprator-input w-16 text-center tabular-nums"
                  />
                  <span className="text-seprator-subtle">×</span>
                  <input
                    type="number"
                    value={customH}
                    onChange={(e) => setCustomH(Math.max(480, Number(e.target.value)))}
                    aria-label="Preview Height"
                    className="seprator-input w-16 text-center tabular-nums"
                  />
                </div>
              )}

              <SepratorSelect
                ariaLabel="Preview Zoom"
                value={zoom}
                onChange={(v) => setZoom(v as 'auto' | '50' | '75' | '85' | '100')}
                className="w-28"
                options={[
                  { value: 'auto', label: 'Auto-Fit' },
                  { value: '50', label: '50%' },
                  { value: '75', label: '75%' },
                  { value: '85', label: '85%' },
                  { value: '100', label: '100%' },
                ]}
              />

              <SepratorSelect
                ariaLabel="Preview Route"
                value={previewRoute}
                onChange={(v) => setPreviewRoute(v as PreviewRoute)}
                className="w-36"
                options={[
                  { value: '/', label: '/ (Dashboard)' },
                  { value: '/server/preview', label: '/server/preview' },
                  { value: '/addons', label: '/addons' },
                  { value: '/workspace', label: '/workspace' },
                  { value: '/settings', label: '/settings' },
                  { value: '/auth/login', label: '/auth/login' },
                  { value: '/auth/password', label: '/auth/password' },
                  { value: '/admin', label: '/admin (Blocked)' },
                ]}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="seprator-control flex items-center gap-1 text-seprator-text hover:border-seprator-primary"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Dashboard</span>
              </button>
              <button
                type="button"
                title="Refresh Preview"
                onClick={() => setRefreshKey((k) => k + 1)}
                className="seprator-control text-seprator-muted hover:text-seprator-text"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Open in Fullscreen"
                onClick={() => navigate(previewRoute === '/settings' ? '/theme' : previewRoute)}
                className="seprator-control flex items-center gap-1 text-seprator-muted hover:text-seprator-text"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Open</span>
              </button>
            </div>
          </div>

          {/* Scaled Preview Canvas */}
          <div
            ref={stageRef}
            className={`seprator-scroll-contain flex flex-1 items-start justify-center overflow-auto ${
              viewport === 'responsive' && zoom === 'auto' ? 'p-2' : 'p-4 sm:p-6'
            }`}
          >
            <div
              style={
                viewport === 'responsive'
                  ? { width: '100%', height: '100%' }
                  : {
                      width: `${Math.round(customW * zoomScale)}px`,
                      height: `${Math.round(customH * zoomScale)}px`,
                    }
              }
              className="relative shrink-0"
            >
            <div
              key={refreshKey}
              style={
                viewport === 'responsive'
                  ? {
                      width: `${100 / zoomScale}%`,
                      height: `${100 / zoomScale}%`,
                      transform: zoomScale === 1 ? undefined : `scale(${zoomScale})`,
                      transformOrigin: 'top left',
                    }
                  : {
                      width: `${customW}px`,
                      height: `${customH}px`,
                      transform: `scale(${zoomScale})`,
                      transformOrigin: 'top left',
                    }
              }
              className="relative flex flex-col overflow-hidden rounded-xl border border-seprator-border shadow-2xl transition-all duration-150"
            >
              {/* Simulated Wallpaper + Dim inside frame */}
              <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
                {wpUrl ? (
                  <img
                    src={wpUrl}
                    alt=""
                    className="h-full w-full scale-105 object-cover"
                    style={{ filter: `blur(${tokens.wallpaperBlurPx}px)` }}
                  />
                ) : (
                  <div className="h-full w-full" style={{ backgroundColor: tokens.background }} />
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundColor: tokens.background,
                    opacity: (previewRoute.startsWith('/auth') ? authDimOpacity : tokens.dimOpacity) / 100,
                  }}
                />
              </div>

              {/* Simulated Panel Shell or Live Iframe */}
              {previewRoute.startsWith('/admin') ? (
                <div className="relative z-10 flex h-full flex-col items-center justify-center p-6 text-center">
                  <div className="seprator-glass max-w-md space-y-3 p-6">
                    <ShieldAlert className="mx-auto h-8 w-8 text-rose-400" />
                    <h3 className="font-display text-base font-bold text-seprator-text">Preview Blocked</h3>
                    <p className="text-xs text-seprator-muted">
                      Pterodactyl Admin Panel cannot be opened inside Seprator Studio mode.
                    </p>
                    <button
                      type="button"
                      onClick={() => setPreviewRoute('/')}
                      className="rounded-lg bg-seprator-primary px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Return to Client Preview
                    </button>
                  </div>
                </div>
              ) : isLiveOrigin && !previewRoute.startsWith('/auth') && previewRoute !== '/server/preview' ? (
                <iframe
                  ref={iframeRef}
                  title="Seprator Studio Live Preview"
                  src={`${previewRoute === '/settings' ? '/account' : previewRoute}?studio_preview=1`}
                  onLoad={pushCssToIframe}
                  className="relative z-10 h-full w-full border-0 bg-transparent"
                />
              ) : (
                <div className="relative z-10 flex h-full flex-col overflow-hidden">
                {/* Preview Topbar */}
                <div className="seprator-navbar flex h-12 shrink-0 items-center justify-between border-b border-seprator-border px-4">
                  <div className="flex items-center gap-2">
                    <BrandLogo src={logoUrl} alt="" sizeClassName="h-6 w-6" />
                    <span className="font-display text-xs font-bold tracking-wider">{brandTitle}</span>
                    <span className="hidden font-mono text-[10px] text-seprator-subtle sm:inline">
                      • {brandTagline}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-seprator-muted">
                    {tokens.layoutMode === 'top-nav' && !isMobilePreview && !previewRoute.startsWith('/auth') && (
                      <div className="flex items-center gap-1 pr-1">
                        {(['/', '/addons', '/workspace', '/settings'] as PreviewRoute[]).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setPreviewRoute(r)}
                            className={`rounded-md px-2 py-0.5 text-[10px] ${
                              previewRoute === r
                                ? 'bg-seprator-primary text-white'
                                : 'text-seprator-muted hover:bg-seprator-surface'
                            }`}
                          >
                            {r === '/' ? 'Dashboard' : r.slice(1)}
                          </button>
                        ))}
                      </div>
                    )}
                    <span>{brandAuthor}</span>
                    {(tokens.profilePosition === 'top' || tokens.layoutMode === 'top-nav' || isMobilePreview) && (
                      <span
                        className={`flex h-6 w-6 items-center justify-center bg-seprator-primary font-mono text-[10px] font-bold text-white ${
                          tokens.profileAvatarShape === 'squircle' ? 'rounded-lg' : 'rounded-full'
                        }`}
                        title="Profile (Top Header)"
                      >
                        {(lockedAccount?.username?.[0] ?? 'U').toUpperCase()}
                      </span>
                    )}
                  </div>
                </div>

                {/* Preview Body + Optional Left Rail */}
                <div className="flex min-h-0 flex-1 overflow-hidden">
                  {!isMobilePreview && tokens.layoutMode !== 'top-nav' && !previewRoute.startsWith('/auth') && (
                    <div
                      className={`flex w-14 shrink-0 flex-col items-center justify-between bg-seprator-sidebar py-3 ${
                        tokens.layoutMode === 'floating-rail'
                          ? 'm-2 rounded-xl border border-seprator-border shadow-lg'
                          : 'border-r border-seprator-border'
                      }`}
                    >
                      <div className="flex flex-col items-center gap-3">
                        {(['/', '/addons', '/workspace', '/settings'] as PreviewRoute[]).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setPreviewRoute(r)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                              previewRoute === r
                                ? 'bg-seprator-primary text-white'
                                : 'text-seprator-muted hover:bg-seprator-surface'
                            }`}
                          >
                            {r === '/' && <Server className="h-4 w-4" />}
                            {r === '/addons' && <Puzzle className="h-4 w-4" />}
                            {r === '/workspace' && <LayoutGrid className="h-4 w-4" />}
                            {r === '/settings' && <Palette className="h-4 w-4" />}
                          </button>
                        ))}
                      </div>
                      {tokens.profilePosition === 'sidebar-bottom' && (
                        <span
                          className={`flex h-7 w-7 items-center justify-center bg-seprator-primary font-mono text-[10px] font-bold text-white ${
                            tokens.profileAvatarShape === 'squircle' ? 'rounded-lg' : 'rounded-full'
                          }`}
                          title="Profile (Sidebar Bottom)"
                        >
                          {(lockedAccount?.username?.[0] ?? 'U').toUpperCase()}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="seprator-scroll-contain flex-1 overflow-y-auto p-4">
                    {previewRoute === '/' && (
                      <div
                        className={`grid gap-3 ${
                          isMobilePreview || cardConfig.cardLayout === 'compact-row'
                            ? 'grid-cols-1'
                            : 'grid-cols-1 md:grid-cols-2'
                        }`}
                      >
                        {SAMPLE_SERVERS.slice(0, 4).map((s) => (
                          <ServerCard
                            key={s.id}
                            server={s}
                            config={cardConfig}
                            copied={copiedId === s.id}
                            onCopyAddress={(addr) => {
                              navigator.clipboard?.writeText(addr);
                              setCopiedId(s.id);
                              setTimeout(() => setCopiedId(null), 1200);
                            }}
                            onPower={() => {}}
                          />
                        ))}
                      </div>
                    )}
                    {previewRoute === '/server/preview' && (
                      <div className="space-y-3">
                        <div className="seprator-glass flex items-center justify-between p-3">
                          <div>
                            <div className="font-display text-sm font-bold">{SAMPLE_SERVERS[0].name}</div>
                            <div className="font-mono text-[10px] text-seprator-muted">
                              {SAMPLE_SERVERS[0].allocation} • Layout: {tokens.serverPageLayout}
                            </div>
                          </div>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                            ONLINE
                          </span>
                        </div>
                        {tokens.showConsoleInfoCard && (
                          <div className="seprator-glass grid grid-cols-3 gap-2 p-2.5 font-mono text-[10px]">
                            <div>Node: {SAMPLE_SERVERS[0].node}</div>
                            <div>Egg: {SAMPLE_SERVERS[0].egg}</div>
                            <div>RAM: 6.0 / 12.0 GiB</div>
                          </div>
                        )}
                        {tokens.showPerfGraphs && (
                          <div className="grid grid-cols-3 gap-2 text-[10px]">
                            <div className="seprator-glass p-2 font-mono">CPU: 42%</div>
                            <div className="seprator-glass p-2 font-mono">RAM: 50%</div>
                            <div className="seprator-glass p-2 font-mono">NET: 1.4 MB/s</div>
                          </div>
                        )}
                        <div
                          className={`seprator-glass bg-black/75 p-3 font-mono text-zinc-200 ${
                            tokens.consoleWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
                          }`}
                          style={{ fontSize: `${tokens.consoleFontSize}px` }}
                        >
                          <div>[10:42:01 INFO]: Starting {SAMPLE_SERVERS[0].egg} server...</div>
                          <div className="text-seprator-cyan">[10:42:03 INFO]: Listening on {SAMPLE_SERVERS[0].allocation}</div>
                        </div>
                      </div>
                    )}
                    {previewRoute === '/addons' && <AddonsPage />}
                    {previewRoute === '/workspace' && <WorkspacePage />}
                    {previewRoute === '/settings' && (
                      <div className="seprator-glass space-y-3 p-5">
                        <div className="font-display text-lg font-bold">{brandTitle} Settings Preview</div>
                        <p className="text-xs text-seprator-muted">{brandTagline}</p>
                        <div className="font-mono text-xs text-seprator-cyan">
                          Author: {brandAuthor} • Card Style: {tokens.cardStyle} • Density: {tokens.controlDensity}
                        </div>
                      </div>
                    )}
                    {(previewRoute === '/auth/login' || previewRoute === '/auth/password') && (
                      <div className="flex min-h-full items-center justify-center p-4">
                        <div
                          className={`seprator-glass w-full overflow-hidden ${
                            authLayout === 'split-showcase' && !isMobilePreview
                              ? 'grid max-w-3xl grid-cols-2'
                              : authLayout === 'minimal-card'
                                ? 'max-w-sm border-none bg-transparent shadow-none'
                                : 'max-w-md'
                          }`}
                        >
                          {authLayout === 'split-showcase' && !isMobilePreview && (
                            <div
                              className="flex flex-col justify-between border-r border-seprator-border p-6"
                              style={{
                                background:
                                  'linear-gradient(135deg, color-mix(in srgb, var(--seprator-primary) 26%, transparent), color-mix(in srgb, var(--seprator-accent-cyan) 14%, transparent))',
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <img src={effectiveLogo} alt="" className="h-7 w-7" />
                                <span className="font-display text-sm font-bold tracking-wider">{brandTitle}</span>
                              </div>
                              <div>
                                <div className="font-display text-lg font-bold text-seprator-text">{brandTagline}</div>
                                <div className="mt-1 font-mono text-[11px] text-seprator-muted">{brandAuthor}</div>
                              </div>
                            </div>
                          )}

                          <div className="space-y-4 p-6">
                            {showAuthLogo && (
                              <div className="flex items-center gap-2.5">
                                <img src={effectiveLogo} alt="" className="h-8 w-8" />
                                <span className="font-display text-base font-bold tracking-wider text-seprator-text">
                                  {brandTitle}
                                </span>
                              </div>
                            )}

                            <div>
                              <h2 className="font-display text-lg font-bold text-seprator-text">
                                {previewRoute === '/auth/login' ? authHeading : authForgotTitle}
                              </h2>
                              <p className="mt-1 text-xs text-seprator-muted">
                                {previewRoute === '/auth/login' ? authSubtitle : authForgotSubtitle}
                              </p>
                            </div>

                            {previewRoute === '/auth/login' ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const val = loginInput.trim().toLowerCase();
                                  if (
                                    lockedAccount &&
                                    val !== lockedAccount.email.toLowerCase() &&
                                    val !== lockedAccount.username.toLowerCase()
                                  ) {
                                    setLoginError(
                                      `Studio preview is locked to active account (${lockedAccount.username || lockedAccount.email}).`
                                    );
                                    return;
                                  }
                                  setLoginError(null);
                                  setPreviewRoute('/');
                                }}
                                className="space-y-3 text-xs"
                              >
                                <div>
                                  <label className="mb-1 block font-medium text-seprator-muted">Username or Email</label>
                                  <input
                                    type="text"
                                    value={loginInput}
                                    onChange={(e) => {
                                      setLoginInput(e.target.value);
                                      setLoginError(null);
                                    }}
                                    placeholder={lockedAccount?.email || 'user@seprator.net'}
                                    className="seprator-input w-full"
                                  />
                                </div>
                                <div>
                                  <div className="mb-1 flex items-center justify-between">
                                    <label className="font-medium text-seprator-muted">Password</label>
                                    <button
                                      type="button"
                                      onClick={() => setPreviewRoute('/auth/password')}
                                      className="text-[11px] text-seprator-primary-hover hover:underline"
                                    >
                                      Forgot password?
                                    </button>
                                  </div>
                                  <input
                                    type="password"
                                    value={loginPassInput}
                                    onChange={(e) => setLoginPassInput(e.target.value)}
                                    className="seprator-input w-full"
                                  />
                                </div>
                                {loginError && <div className="text-[11px] text-rose-400">{loginError}</div>}
                                <button
                                  type="submit"
                                  className="w-full rounded-lg bg-seprator-primary py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
                                >
                                  Sign In
                                </button>
                              </form>
                            ) : (
                              <div className="space-y-3 text-xs">
                                <div>
                                  <label className="mb-1 block font-medium text-seprator-muted">Account Email</label>
                                  <input
                                    type="email"
                                    readOnly
                                    value="untilgamer@seprator.net"
                                    className="seprator-input w-full"
                                  />
                                </div>
                                <button
                                  type="button"
                                  className="w-full rounded-lg bg-seprator-primary py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
                                >
                                  Send Reset Email
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPreviewRoute('/auth/login')}
                                  className="w-full text-center text-[11px] text-seprator-muted hover:text-seprator-text"
                                >
                                  Return to Login
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Preview Mobile Bottom Dock */}
                {isMobilePreview && tokens.mobileNavMode === 'bottom-dock' && (
                  <div className="seprator-navbar grid grid-cols-4 border-t border-seprator-border px-2 py-2">
                    {(
                      [
                        ['/', 'Servers', Server],
                        ['/addons', 'Addons', Puzzle],
                        ['/workspace', 'Space', LayoutGrid],
                        ['/settings', 'Theme', Palette],
                      ] as [PreviewRoute, string, React.ComponentType<{ className?: string }>][]
                    ).map(([r, lbl, Icon]) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setPreviewRoute(r)}
                        className={`flex flex-col items-center gap-0.5 rounded-lg py-1 text-[10px] ${
                          previewRoute === r ? 'text-seprator-primary-hover' : 'text-seprator-muted'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{lbl}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              )}
            </div>
            </div>
          </div>
        </section>
      </div>

      {/* Import Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/70 px-4 backdrop-blur-sm"
          onClick={() => setImportOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="seprator-glass w-full max-w-lg p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-seprator-text">Import Theme JSON</h2>
              <button type="button" onClick={() => setImportOpen(false)} className="text-seprator-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={7}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste theme.json..."
              className="seprator-input seprator-scroll-contain w-full font-mono text-xs"
            />
            {importError && <div className="mt-2 text-xs text-rose-400">{importError}</div>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                className="rounded-lg bg-seprator-primary px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
