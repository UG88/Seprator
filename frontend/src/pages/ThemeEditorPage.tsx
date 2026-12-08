import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Download, Monitor, Pencil, Plus, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react';
import { useSepratorTheme } from '../context/ThemeContext';
import {
  CARD_STYLE_OPTIONS,
  WALLPAPER_OPTIONS,
  compileThemeJson,
  compileTokensCss,
  contrastRatio,
  wcagGrade,
} from '../data/themes';
import { CardStyle, ControlDensity, LayoutMode, MobileNavMode, NavPreset, ProfilePosition, ThemeTokens, WallpaperId } from '../types/seprator';

const COLOR_FIELDS: { key: keyof ThemeTokens; label: string }[] = [
  { key: 'primary', label: 'Primary Accent' },
  { key: 'primaryHover', label: 'Primary Hover' },
  { key: 'accentCyan', label: 'Secondary Highlight' },
  { key: 'background', label: 'Canvas Base' },
  { key: 'sidebar', label: 'Sidebar Base' },
  { key: 'card', label: 'Card Base' },
  { key: 'textPrimary', label: 'Text Primary' },
  { key: 'textMuted', label: 'Text Muted' },
];

const LAYOUT_MODES: { id: LayoutMode; label: string; hint: string }[] = [
  { id: 'floating-rail', label: 'Floating Rail', hint: 'Left icon rail' },
  { id: 'docked-sidebar', label: 'Docked Sidebar', hint: 'Full sidebar' },
  { id: 'top-nav', label: 'Top Nav', hint: 'Horizontal bar' },
];

const MOBILE_NAV_MODES: { id: MobileNavMode; label: string; hint: string }[] = [
  { id: 'bottom-dock', label: 'Bottom Dock', hint: 'Thumb-friendly bar' },
  { id: 'top-drawer', label: 'Top Drawer', hint: 'Slide-out menu' },
];

const DENSITY_OPTIONS: { id: ControlDensity; label: string }[] = [
  { id: 'compact', label: 'Compact' },
  { id: 'standard', label: 'Standard' },
  { id: 'comfortable', label: 'Comfortable' },
];

export const ThemeEditorPage: React.FC = () => {
  const {
    tokens,
    setTokens,
    activePresetId,
    allPresets,
    applyPreset,
    saveActiveTheme,
    saveCustomTheme,
    duplicateActiveTheme,
    renameCustomTheme,
    deleteCustomTheme,
    importThemeJson,
    resetTheme,
    privacyBlur, setPrivacyBlur,
    noBlur,
    setNoBlur,
    animationsOff,
    setAnimationsOff,
  } = useSepratorTheme();

  const [exportTab, setExportTab] = useState<'css' | 'json'>('css');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [newThemeName, setNewThemeName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (!importOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [importOpen]);

  const compiledCss = compileTokensCss(tokens);
  const compiledJson = compileThemeJson(tokens);
  const activeOutput = exportTab === 'css' ? compiledCss : compiledJson;

  const textBgRatio = contrastRatio(tokens.textPrimary, tokens.background);
  const btnRatio = contrastRatio('#ffffff', tokens.primary);

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    const ext = exportTab === 'css' ? 'tokens.css' : 'theme.json';
    const blob = new Blob([activeOutput], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = ext;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newThemeName.trim()) return;
    saveCustomTheme(newThemeName);
    setNewThemeName('');
  };

  const handleImportSubmit = () => {
    const res = importThemeJson(importText);
    if (!res.ok) {
      setImportError(res.error ?? 'Failed to import');
      return;
    }
    setImportError(null);
    setImportText('');
    setImportOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-seprator-text">Theme Studio</h1>
          <p className="text-xs text-seprator-muted">
            Manage presets, custom themes, card styles, wallpapers, and export tokens for Pterodactyl v1 & v2.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/editor"
            className="flex items-center gap-1.5 rounded-lg border border-seprator-primary/50 bg-seprator-primary/15 px-3 py-1.5 text-xs font-semibold text-seprator-primary-hover hover:bg-seprator-primary/25"
          >
            <Monitor className="h-3.5 w-3.5" /> Open Seprator Studio
          </Link>
          <button
            type="button"
            onClick={() => {
              saveActiveTheme();
              setSavedNotice(true);
              setTimeout(() => setSavedNotice(false), 1500);
            }}
            className="flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {savedNotice ? 'Saved' : 'Save Changes'}
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs text-seprator-text hover:border-seprator-primary"
          >
            <Upload className="h-3.5 w-3.5" /> Import JSON
          </button>
          <button
            type="button"
            onClick={resetTheme}
            className="flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs text-seprator-text hover:border-seprator-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs text-seprator-text hover:border-seprator-primary"
          >
            <Download className="h-3.5 w-3.5" /> Export {exportTab === 'css' ? 'tokens.css' : 'theme.json'}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {/* Theme Manager Bar: Presets + Create/Duplicate */}
      <div className="seprator-glass space-y-4 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs font-semibold text-seprator-text">
            Themes ({allPresets.length})
          </div>
          <form onSubmit={handleSaveNew} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newThemeName}
              onChange={(e) => setNewThemeName(e.target.value)}
              placeholder="New custom theme name..."
              className="seprator-input w-48 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-lg bg-seprator-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
            >
              <Plus className="h-3.5 w-3.5" /> Save Theme
            </button>
            <button
              type="button"
              onClick={() => duplicateActiveTheme('')}
              className="rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs text-seprator-text hover:border-seprator-primary"
            >
              Duplicate Active
            </button>
          </form>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {allPresets.map((preset) => {
            const isActive = activePresetId === preset.id;
            const isEditing = renamingId === preset.id;
            return (
              <div
                key={preset.id}
                onClick={() => !isEditing && applyPreset(preset.id)}
                className={`cursor-pointer rounded-lg border p-3 transition-all ${
                  isActive
                    ? 'border-seprator-primary bg-seprator-primary/10 ring-1 ring-seprator-primary/40'
                    : 'border-seprator-border bg-seprator-surface/60 hover:border-seprator-primary/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  {isEditing ? (
                    <input
                      type="text"
                      value={renameValue}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          renameCustomTheme(preset.id, renameValue);
                          setRenamingId(null);
                        } else if (e.key === 'Escape') {
                          setRenamingId(null);
                        }
                      }}
                      onBlur={() => {
                        renameCustomTheme(preset.id, renameValue);
                        setRenamingId(null);
                      }}
                      autoFocus
                      className="seprator-input w-full px-2 py-0.5 text-xs"
                    />
                  ) : (
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-seprator-text">{preset.name}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-seprator-muted">
                        {preset.tokens.cardStyle} • {preset.tokens.layoutMode}
                      </div>
                    </div>
                  )}

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: preset.tokens.primary }} />
                    <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: preset.tokens.background }} />
                  </div>
                </div>

                {preset.isCustom && !isEditing && (
                  <div className="mt-2 flex items-center justify-end gap-1 border-t border-seprator-border pt-2">
                    <button
                      type="button"
                      title="Rename"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(preset.id);
                        setRenameValue(preset.name);
                      }}
                      className="rounded p-1 text-seprator-muted hover:text-seprator-text"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomTheme(preset.id);
                      }}
                      className="rounded p-1 text-seprator-muted hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Card Style, Layout Mode, Wallpaper, Sliders, Colors */}
        <div className="seprator-glass space-y-5 p-5 lg:col-span-2">
          {/* Card Style (Radio group with uniform .seprator-radio) */}
          <div>
            <div className="mb-2.5 text-xs font-semibold text-seprator-text">Card Style</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {CARD_STYLE_OPTIONS.map((cs) => (
                <label
                  key={cs.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    tokens.cardStyle === cs.id
                      ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                      : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted hover:text-seprator-text'
                  }`}
                >
                  <input
                    type="radio"
                    name="card-style"
                    className="seprator-radio"
                    checked={tokens.cardStyle === cs.id}
                    onChange={() => setTokens((p) => ({ ...p, cardStyle: cs.id as CardStyle }))}
                  />
                  <span className="font-medium">{cs.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Layout Mode (Radio group with uniform .seprator-radio) */}
          <div className="border-t border-seprator-border pt-4">
            <div className="mb-2.5 text-xs font-semibold text-seprator-text">Navigation Layout</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {LAYOUT_MODES.map((m) => (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    tokens.layoutMode === m.id
                      ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                      : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted hover:text-seprator-text'
                  }`}
                >
                  <input
                    type="radio"
                    name="layout-mode"
                    className="seprator-radio"
                    checked={tokens.layoutMode === m.id}
                    onChange={() =>
                      setTokens((p) => ({
                        ...p,
                        layoutMode: m.id,
                        navPreset:
                          m.id === 'top-nav'
                            ? 'top-nav'
                            : m.id === 'floating-rail'
                              ? 'icon-rail'
                              : p.navPreset === 'top-nav' || p.navPreset === 'icon-rail'
                                ? 'grouped-dropdown'
                                : p.navPreset,
                      }))
                    }
                  />
                  <div>
                    <div className="font-medium">{m.label}</div>
                    <div className="font-mono text-[10px] opacity-75">{m.hint}</div>
                  </div>
                </label>
              ))}
            </div>
            <div className="mt-3 mb-2 text-xs font-semibold text-seprator-text">Navbar Preset &amp; Profile Position</div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['grouped-dropdown', 'Grouped'],
                    ['flat-sidebar', 'Flat'],
                    ['icon-rail', 'Icon Rail'],
                    ['top-nav', 'Top Nav'],
                  ] as [NavPreset, string][]
                ).map(([id, label]) => (
                  <label
                    key={id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                      (tokens.navPreset ?? 'grouped-dropdown') === id
                        ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                        : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted hover:text-seprator-text'
                    }`}
                  >
                    <input
                      type="radio"
                      name="editor-nav-preset"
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
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['top', 'Profile: Top'],
                    ['sidebar-bottom', 'Profile: Sidebar'],
                  ] as [ProfilePosition, string][]
                ).map(([id, label]) => (
                  <label
                    key={id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                      tokens.profilePosition === id
                        ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                        : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted hover:text-seprator-text'
                    }`}
                  >
                    <input
                      type="radio"
                      name="editor-profile-pos"
                      className="seprator-radio"
                      checked={tokens.profilePosition === id}
                      onChange={() => setTokens((p) => ({ ...p, profilePosition: id }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="mt-3 mb-2 text-xs font-semibold text-seprator-text">Mobile Navigation (&lt; 768px)</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {MOBILE_NAV_MODES.map((m) => (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    tokens.mobileNavMode === m.id
                      ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                      : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted hover:text-seprator-text'
                  }`}
                >
                  <input
                    type="radio"
                    name="mobile-nav-mode"
                    className="seprator-radio"
                    checked={tokens.mobileNavMode === m.id}
                    onChange={() => setTokens((p) => ({ ...p, mobileNavMode: m.id }))}
                  />
                  <div>
                    <div className="font-medium">{m.label}</div>
                    <div className="font-mono text-[10px] opacity-75">{m.hint}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Wallpaper Selector */}
          <div className="border-t border-seprator-border pt-4">
            <div className="mb-2 text-xs font-semibold text-seprator-text">Background Wallpaper</div>
            <div className="grid gap-2.5 sm:grid-cols-4">
              {WALLPAPER_OPTIONS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => setTokens((p) => ({ ...p, wallpaperId: wp.id as WallpaperId }))}
                  className={`overflow-hidden rounded-lg border text-left transition-all ${
                    tokens.wallpaperId === wp.id
                      ? 'border-seprator-primary ring-1 ring-seprator-primary/40'
                      : 'border-seprator-border hover:border-seprator-primary/40'
                  }`}
                >
                  <div className="h-14 w-full bg-seprator-surface">
                    {wp.url ? (
                      <img src={wp.url} alt={wp.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center font-mono text-[10px] text-seprator-subtle">
                        {wp.id === 'pure-obsidian' ? 'Solid' : 'URL'}
                      </div>
                    )}
                  </div>
                  <div className="bg-seprator-surface px-2 py-1.5 text-[11px] font-medium text-seprator-text">
                    {wp.name}
                  </div>
                </button>
              ))}
            </div>

            {tokens.wallpaperId === 'custom' && (
              <input
                type="url"
                value={tokens.customWallpaperUrl}
                onChange={(e) => setTokens((p) => ({ ...p, customWallpaperUrl: e.target.value }))}
                placeholder="https://example.com/wallpaper.jpg"
                className="seprator-input mt-2.5 w-full px-3 py-2 font-mono text-xs"
              />
            )}
          </div>

          {/* Control Density */}
          <div className="border-t border-seprator-border pt-4">
            <div className="mb-2.5 text-xs font-semibold text-seprator-text">Control Density</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {DENSITY_OPTIONS.map((d) => (
                <label
                  key={d.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    tokens.controlDensity === d.id
                      ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                      : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted hover:text-seprator-text'
                  }`}
                >
                  <input
                    type="radio"
                    name="control-density"
                    className="seprator-radio"
                    checked={tokens.controlDensity === d.id}
                    onChange={() => setTokens((p) => ({ ...p, controlDensity: d.id }))}
                  />
                  <span className="font-medium">{d.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Blur & Opacity Sliders */}
          <div className="grid gap-4 border-t border-seprator-border pt-4 sm:grid-cols-2 md:grid-cols-3">
            {[
              { label: 'Wallpaper Blur', val: tokens.wallpaperBlurPx, unit: 'px', min: 0, max: 24, key: 'wallpaperBlurPx' as const },
              { label: 'Dim Overlay', val: tokens.dimOpacity, unit: '%', min: 20, max: 90, key: 'dimOpacity' as const },
              { label: 'Card Opacity', val: tokens.glassOpacity, unit: '%', min: 30, max: 95, key: 'glassOpacity' as const },
              { label: 'Card Blur', val: tokens.blurPx, unit: 'px', min: 0, max: 24, key: 'blurPx' as const },
              { label: 'Navbar Opacity', val: tokens.navbarOpacity, unit: '%', min: 30, max: 95, key: 'navbarOpacity' as const },
              { label: 'Navbar Blur', val: tokens.navbarBlurPx, unit: 'px', min: 0, max: 24, key: 'navbarBlurPx' as const },
              { label: 'Border Radius', val: tokens.radiusPx, unit: 'px', min: 0, max: 24, key: 'radiusPx' as const },
            ].map((s) => (
              <div key={s.key}>
                <div className="flex justify-between text-xs">
                  <span className="text-seprator-muted">{s.label}</span>
                  <span className="font-mono tabular-nums text-seprator-text">
                    {s.val}
                    {s.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={s.val}
                  onChange={(e) => setTokens((p) => ({ ...p, [s.key]: Number(e.target.value) }))}
                  className="seprator-range mt-2 w-full"
                />
              </div>
            ))}
          </div>

          {/* Color Tokens */}
          <div className="border-t border-seprator-border pt-4">
            <div className="mb-2 text-xs font-semibold text-seprator-text">Palette Tokens</div>
            <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-4">
              {COLOR_FIELDS.map(({ key, label }) => {
                const val = String(tokens[key]);
                return (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-2.5 py-2"
                  >
                    <span className="truncate text-[11px] text-seprator-text">{label}</span>
                    <input
                      type="color"
                      value={val.slice(0, 7)}
                      onChange={(e) => setTokens((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-5 border-t border-seprator-border pt-3 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-seprator-text">
              <input
                type="checkbox"
                checked={noBlur}
                onChange={(e) => setNoBlur(e.target.checked)}
                className="seprator-checkbox"
              />
              Disable background blur
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-seprator-text">
              <input
                type="checkbox"
                checked={privacyBlur}
                onChange={(e) => setPrivacyBlur(e.target.checked)}
                className="seprator-checkbox"
              />
              Blur confidential server details
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-seprator-text">
              <input
                type="checkbox"
                checked={animationsOff}
                onChange={(e) => setAnimationsOff(e.target.checked)}
                className="seprator-checkbox"
              />
              Reduce Motion
            </label>
          </div>
        </div>

        {/* Right: Contrast & Export */}
        <div className="min-w-0 space-y-4">
          <div className="seprator-glass space-y-2.5 p-4">
            <div className="text-xs font-semibold text-seprator-text">Contrast Check</div>
            <div className="flex items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2 text-xs">
              <span className="text-seprator-muted">Text / Background</span>
              <span className="font-mono tabular-nums text-seprator-text">
                {textBgRatio}:1 ({wcagGrade(textBgRatio)})
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2 text-xs">
              <span className="text-seprator-muted">White / Primary</span>
              <span className="font-mono tabular-nums text-seprator-text">
                {btnRatio}:1 ({wcagGrade(btnRatio)})
              </span>
            </div>
          </div>

          <div className="seprator-glass p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-seprator-text">Export</span>
              <div className="flex rounded-md border border-seprator-border bg-seprator-surface p-0.5 font-mono text-[10px]">
                <button
                  type="button"
                  onClick={() => setExportTab('css')}
                  className={`rounded px-2 py-0.5 ${exportTab === 'css' ? 'bg-seprator-primary text-white' : 'text-seprator-muted'}`}
                >
                  tokens.css
                </button>
                <button
                  type="button"
                  onClick={() => setExportTab('json')}
                  className={`rounded px-2 py-0.5 ${exportTab === 'json' ? 'bg-seprator-primary text-white' : 'text-seprator-muted'}`}
                >
                  theme.json
                </button>
              </div>
            </div>
            <pre className="seprator-scroll-contain max-h-72 overflow-auto rounded-lg bg-black/50 p-3 font-mono text-[11px] text-seprator-cyan">
              {activeOutput}
            </pre>
          </div>
        </div>
      </div>

      {/* Import JSON Modal (scroll-locked) */}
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
              <button type="button" onClick={() => setImportOpen(false)} className="text-seprator-muted hover:text-seprator-text">
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={8}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='Paste exported theme.json here...'
              className="seprator-input seprator-scroll-contain w-full p-3 font-mono text-xs"
            />
            {importError && <div className="mt-2 text-xs text-rose-400">{importError}</div>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs text-seprator-text"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                className="rounded-lg bg-seprator-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
              >
                Import Theme
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
