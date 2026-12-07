import { CardStyle, ThemePreset, ThemeTokens, WallpaperId } from '../types/seprator';
import { assetPath } from '../utils/paths';

export const WALLPAPER_OPTIONS: { id: WallpaperId; name: string; url: string | null }[] = [
  { id: 'prism-horizon', name: 'Prism Horizon', url: assetPath('wallpapers/nebula-horizon.jpg') },
  { id: 'monolith-ridge', name: 'Monolith Ridge', url: assetPath('wallpapers/arix-monolith.jpg') },
  { id: 'pure-obsidian', name: 'Pure Obsidian', url: null },
  { id: 'custom', name: 'Custom URL', url: null },
];

export const CARD_STYLE_OPTIONS: { id: CardStyle; label: string }[] = [
  { id: 'frosted-glass', label: 'Frosted Glass' },
  { id: 'solid-elevated', label: 'Solid Elevated' },
  { id: 'hairline-minimal', label: 'Hairline Minimal' },
  { id: 'accent-rim', label: 'Accent Rim' },
  { id: 'compact-dense', label: 'Compact Dense' },
  { id: 'gradient-header', label: 'Gradient Header' },
];

export const DEFAULT_TOKENS: ThemeTokens = {
  primary: '#6366f1',
  primaryHover: '#818cf8',
  accentCyan: '#22d3ee',
  background: '#09090d',
  sidebar: '#0e0f16',
  card: '#11121a',
  surface: '#1a1c26',
  borderDefault: '#272733',
  textPrimary: '#f4f4f6',
  textMuted: '#9ca3af',
  textSubtle: '#6b7280',
  radiusPx: 12,
  blurPx: 14,
  wallpaperId: 'prism-horizon',
  customWallpaperUrl: '',
  wallpaperBlurPx: 6,
  dimOpacity: 62,
  glassOpacity: 74,
  navbarOpacity: 78,
  navbarBlurPx: 14,
  layoutMode: 'floating-rail',
  navPreset: 'grouped-dropdown',
  mobileNavMode: 'bottom-dock',
  profileStyle: 'compact-pill',
  profilePosition: 'top',
  profileShowEmail: true,
  profileShowRoleBadge: true,
  profileAvatarShape: 'circle',
  serverPageLayout: 'sidebar',
  consoleFontSize: 12,
  consoleWrap: true,
  showPerfGraphs: true,
  showConsoleInfoCard: true,
  cardStyle: 'frosted-glass',
  controlDensity: 'standard',
};

export const BUILTIN_THEME_PRESETS: ThemePreset[] = [
  {
    id: 'seprator-obsidian',
    name: 'Seprator Obsidian',
    recommendedNavLayout: 'floating-rail',
    recommendedCardStyle: 'frosted-glass',
    recommendedServerCardLayout: 'banner-split',
    recommendedServerPageLayout: 'sidebar',
    tokens: DEFAULT_TOKENS,
  },
  {
    id: 'crimson-pulse',
    name: 'Crimson Pulse',
    recommendedNavLayout: 'docked-sidebar',
    recommendedCardStyle: 'accent-rim',
    recommendedServerCardLayout: 'compact-row',
    recommendedServerPageLayout: 'sidebar',
    tokens: {
      ...DEFAULT_TOKENS,
      primary: '#ef4444',
      primaryHover: '#f87171',
      accentCyan: '#fb7185',
      background: '#09090b',
      sidebar: '#111114',
      card: '#141418',
      surface: '#1d1d22',
      borderDefault: '#27272d',
      wallpaperId: 'pure-obsidian',
      wallpaperBlurPx: 0,
      dimOpacity: 90,
      glassOpacity: 88,
      cardStyle: 'accent-rim',
      layoutMode: 'docked-sidebar',
    },
  },
  {
    id: 'amber-forge',
    name: 'Amber Forge',
    recommendedNavLayout: 'docked-sidebar',
    recommendedCardStyle: 'solid-elevated',
    recommendedServerCardLayout: 'compact-row',
    recommendedServerPageLayout: 'sidebar',
    tokens: {
      ...DEFAULT_TOKENS,
      primary: '#f59e0b',
      primaryHover: '#fbbf24',
      accentCyan: '#38bdf8',
      background: '#0c0e12',
      sidebar: '#11141a',
      card: '#151921',
      surface: '#1d232e',
      borderDefault: '#272f3d',
      wallpaperId: 'pure-obsidian',
      wallpaperBlurPx: 0,
      dimOpacity: 90,
      glassOpacity: 90,
      cardStyle: 'solid-elevated',
      layoutMode: 'docked-sidebar',
    },
  },
  {
    id: 'prism-drift',
    name: 'Prism Drift',
    recommendedNavLayout: 'floating-rail',
    recommendedCardStyle: 'frosted-glass',
    recommendedServerCardLayout: 'telemetry-pro',
    recommendedServerPageLayout: 'sidebar',
    tokens: {
      ...DEFAULT_TOKENS,
      primary: '#8b5cf6',
      primaryHover: '#a78bfa',
      accentCyan: '#38bdf8',
      background: '#070812',
      sidebar: '#0c0d1a',
      card: '#111324',
      surface: '#181b30',
      borderDefault: '#262a45',
      wallpaperId: 'prism-horizon',
      wallpaperBlurPx: 6,
      dimOpacity: 60,
      glassOpacity: 74,
      cardStyle: 'frosted-glass',
      layoutMode: 'floating-rail',
    },
  },
  {
    id: 'monolith-slate',
    name: 'Monolith Slate',
    recommendedNavLayout: 'floating-rail',
    recommendedCardStyle: 'hairline-minimal',
    recommendedServerCardLayout: 'side-rail',
    recommendedServerPageLayout: 'sidebar',
    tokens: {
      ...DEFAULT_TOKENS,
      primary: '#3b82f6',
      primaryHover: '#60a5fa',
      accentCyan: '#38bdf8',
      background: '#0c1017',
      sidebar: '#111827',
      card: '#131b26',
      surface: '#1b2432',
      borderDefault: '#263244',
      wallpaperId: 'monolith-ridge',
      wallpaperBlurPx: 8,
      dimOpacity: 66,
      glassOpacity: 82,
      cardStyle: 'hairline-minimal',
      layoutMode: 'floating-rail',
    },
  },
  {
    id: 'arctic-daylight',
    name: 'Arctic Daylight',
    recommendedNavLayout: 'top-nav',
    recommendedCardStyle: 'solid-elevated',
    recommendedServerCardLayout: 'banner-split',
    recommendedServerPageLayout: 'topbar',
    tokens: {
      ...DEFAULT_TOKENS,
      primary: '#4f46e5',
      primaryHover: '#6366f1',
      accentCyan: '#0891b2',
      background: '#f1f5f9',
      sidebar: '#ffffff',
      card: '#ffffff',
      surface: '#e2e8f0',
      borderDefault: '#cbd5e1',
      textPrimary: '#0f172a',
      textMuted: '#475569',
      textSubtle: '#64748b',
      wallpaperId: 'pure-obsidian',
      wallpaperBlurPx: 0,
      dimOpacity: 90,
      glassOpacity: 94,
      cardStyle: 'solid-elevated',
      layoutMode: 'top-nav',
    },
  },
];

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return null;
    return [r, g, b];
  }
  return null;
}

export function isLightBackground(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  return relativeLuminance(rgb) > 0.45;
}

export function hexWithOpacity(hex: string, opacityPercent: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const alpha = Math.max(0, Math.min(1, opacityPercent / 100));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(2)})`;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA || !rgbB) return 1;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  return Number(((Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05)).toFixed(2));
}

export function wcagGrade(ratio: number): 'AAA' | 'AA' | 'AA Large' | 'Fail' {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Fail';
}

export function compileTokensCss(tokens: ThemeTokens): string {
  const border = isLightBackground(tokens.background) ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.09)';
  return `:root {
  --seprator-primary: ${tokens.primary};
  --seprator-primary-hover: ${tokens.primaryHover};
  --seprator-accent-cyan: ${tokens.accentCyan};
  --seprator-background: ${tokens.background};
  --seprator-sidebar: ${hexWithOpacity(tokens.sidebar, tokens.glassOpacity)};
  --seprator-card: ${hexWithOpacity(tokens.card, tokens.glassOpacity)};
  --seprator-card-solid: ${tokens.card};
  --seprator-surface: ${hexWithOpacity(tokens.surface, Math.min(95, tokens.glassOpacity + 8))};
  --seprator-border-default: ${border};
  --seprator-text-primary: ${tokens.textPrimary};
  --seprator-text-muted: ${tokens.textMuted};
  --seprator-text-subtle: ${tokens.textSubtle};
  --seprator-radius: ${tokens.radiusPx}px;
  --seprator-blur: ${tokens.blurPx}px;
}`;
}

export function compileThemeJson(tokens: ThemeTokens): string {
  return JSON.stringify(
    {
      id: 'seprator',
      name: 'Seprator',
      author: 'UNTILGAMER (UG88)',
      version: '1.0.0',
      layoutMode: tokens.layoutMode,
      cardStyle: tokens.cardStyle,
      wallpaper: {
        id: tokens.wallpaperId,
        customUrl: tokens.customWallpaperUrl || null,
        blurPx: tokens.wallpaperBlurPx,
        dimOpacity: tokens.dimOpacity,
      },
      tokens,
    },
    null,
    2
  );
}
