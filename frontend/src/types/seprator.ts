export type ServerViewMode = 'grid' | 'list' | 'compact';

export type ServerStatus = 'running' | 'starting' | 'offline' | 'installing' | 'stopping' | 'unknown';

export type LayoutMode = 'floating-rail' | 'docked-sidebar' | 'top-nav';

export type NavPreset = 'grouped-dropdown' | 'flat-sidebar' | 'icon-rail' | 'top-nav';

export type MobileNavMode = 'bottom-dock' | 'top-drawer';

export type ProfileStyle =
  | 'compact-pill'
  | 'full-card'
  | 'avatar-role-badge'
  | 'minimal-avatar'
  | 'sidebar-footer-card';

export type AvatarShape = 'circle' | 'squircle';

export type ProfilePosition = 'top' | 'sidebar-bottom';

export type WallpaperId = 'prism-horizon' | 'monolith-ridge' | 'pure-obsidian' | 'custom';

export type CardStyle =
  | 'frosted-glass'
  | 'solid-elevated'
  | 'hairline-minimal'
  | 'accent-rim'
  | 'compact-dense'
  | 'gradient-header';

export type ControlDensity = 'compact' | 'standard' | 'comfortable';

export interface ServerItem {
  id: string;
  uuid: string;
  name: string;
  node: string;
  allocation: string;
  alias?: string;
  egg: string;
  nest: string;
  bannerGradient: string;
  status: ServerStatus;
  metricsAvailable?: boolean;
  history?: Array<{ cpu: number; memory: number }>;
  cpuPercent: number;
  cpuLimit: number;
  memoryMb: number;
  memoryLimitMb: number;
  diskMb: number;
  diskLimitMb: number;
  players?: { online: number; max: number };
}

export interface ThemeTokens {
  primary: string;
  primaryHover: string;
  accentCyan: string;
  background: string;
  sidebar: string;
  card: string;
  surface: string;
  borderDefault: string;
  textPrimary: string;
  textMuted: string;
  textSubtle: string;
  radiusPx: number;
  blurPx: number;
  wallpaperId: WallpaperId;
  customWallpaperUrl: string;
  wallpaperBlurPx: number;
  dimOpacity: number;
  glassOpacity: number;
  navbarOpacity: number;
  navbarBlurPx: number;
  layoutMode: LayoutMode;
  navPreset: NavPreset;
  mobileNavMode: MobileNavMode;
  profileStyle: ProfileStyle;
  profilePosition: ProfilePosition;
  profileShowEmail: boolean;
  profileShowRoleBadge: boolean;
  profileAvatarShape: AvatarShape;
  serverPageLayout: ServerPageLayout;
  consoleFontSize: number;
  consoleWrap: boolean;
  showPerfGraphs: boolean;
  showConsoleInfoCard: boolean;
  cardStyle: CardStyle;
  controlDensity: ControlDensity;
}

export type ServerPageLayout = 'sidebar' | 'topbar';

export interface ThemePreset {
  id: string;
  name: string;
  isCustom?: boolean;
  recommendedNavLayout?: LayoutMode;
  recommendedCardStyle?: CardStyle;
  recommendedServerCardLayout?:
    | 'banner-split'
    | 'telemetry-pro'
    | 'compact-row'
    | 'console-tail'
    | 'minimal-glass'
    | 'side-rail';
  recommendedServerPageLayout?: ServerPageLayout;
  tokens: ThemeTokens;
}

export type AddonCategory =
  | 'Appearance'
  | 'Billing'
  | 'Database'
  | 'Essentials'
  | 'Management'
  | 'Network'
  | 'Security'
  | 'Special'
  | 'User Experience'
  | 'User Management'
  | 'Minecraft'
  | 'Ark'
  | 'Arma Reforger'
  | 'FiveM'
  | 'Hytale';

export interface AddonEntry {
  id: string;
  name: string;
  description: string;
  category: AddonCategory;
  v1Compat: boolean;
  v2Compat: boolean;
  enabled: boolean;
  config?: Record<string, unknown>;
  game_targets?: string[];
  egg_targets?: string[];
}

export interface WorkspaceWidget {
  id: string;
  title: string;
  kind: 'console' | 'cpu' | 'memory' | 'connection' | 'schedules' | 'backups' | 'activity';
  span: 1 | 2;
  visible: boolean;
}

export type LocaleCode =
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'pt'
  | 'ru'
  | 'cn'
  | 'tw'
  | 'ja'
  | 'ar'
  | 'hi'
  | 'hu'
  | 'id'
  | 'it'
  | 'pl'
  | 'th'
  | 'tr';
