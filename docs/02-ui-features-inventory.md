# Seprator UI & Theme Feature Inventory (Reference Analysis of Pterodactyl + DGEN Hyperv2)

> **Target Brand:** Seprator (`UNTILGAMER (UG88)`)
> **Reference Source Analyzed (Read-Only):** `G:\Seprator\pterodactyl` (Pterodactyl Panel + DGEN Hyperv2 `v2.1.1`)
> **Purpose:** Complete inventory of every page, route, component, theme variable, styling system, animation, asset, i18n system, and addon feature to guide a clean-room rebuild under the Seprator brand.

---

## 1. Frontend Tech Stack & Build Architecture

### 1.1 Base Pterodactyl (`resources/scripts/`) vs. Hyperv2 (`public/assets/` & `webpack.config.js`)
- **Framework & Core:** React 16 (`@hot-loader/react-dom`), TypeScript (`~5.1.0`), `react-router-dom` (v5 in base; Hyperv2 bundle uses v6-style `<Routes>`/`<Route>`), `easy-peasy` (state management), `swr` (data fetching/caching), `axios`, `formik` + `yup` (forms & validation).
- **Styling:**
  - `tailwindcss` (`^3.0.24`) with `@tailwindcss/forms` (class strategy) & `@tailwindcss/line-clamp`.
  - `styled-components` (`^5.3.0`) + `twin.macro` + `styled-components-breakpoint` (`xs: 0, sm: 640, md: 768, lg: 1024, xl: 1280`).
  - CSS Custom Properties (`--hyper-*`) injected server-side in `resources/views/templates/wrapper.blade.php` and `resources/views/layouts/admin.blade.php`, backed by `public/assets/css/hyper.css` (1,075 lines) and `public/themes/pterodactyl/css/admin-hyper.css` (991 lines).
- **UI & Visualization Libraries:**
  - `@headlessui/react`, `@floating-ui/react-dom-interactions`, `framer-motion` / `motion/react`, `react-transition-group`.
  - Icons: `@heroicons/react`, `@fortawesome/react-fontawesome` + `@fortawesome/free-solid-svg-icons`, FontAwesome 4.7, Ionicons 2.0.1, Codicons.
  - Charts: `chart.js` + `react-chartjs-2`, plus `apexcharts` + `react-apexcharts` (used in Hyperv2).
  - Terminal & Editors: `xterm` (`4.19.0`) + addons (`fit`, `search`, `search-bar`, `unicode11`, `web-links`, `XtermScrollDownHelperAddon`), `codemirror` (`5.57.0`), `monaco-editor-webpack-plugin` (`public/assets/monaco/`), and lazy-loaded `prettier` (`standalone`, `yaml`, `postcss`, `html`, `markdown`, `typescript`, `babel`, `estree`) for code formatting.
  - Auth & Security: `reaptcha`, Cloudflare Turnstile (`Turnstile.*.js`), Passkeys/WebAuthn (`webauthn-json.browser-ponyfill`), `qrcode.react` (2FA TOTP setup), `boring-avatars`.
- **i18n:** `i18next` + `react-i18next` + `i18next-http-backend` + `i18next-multiload-backend-adapter`, with 17 prebuilt locale dictionaries in `public/DGEN/themes/Hyperv2/lang/*.json` (`ar`, `cn`, `de`, `en`, `es`, `fr`, `hi`, `hu`, `id`, `it`, `ja`, `pl`, `pt`, `ru`, `th`, `tr`, `tw`) — `en.json` contains **4,181** translation keys.
- **Bundling & Performance:** Webpack 5 (`webpack.config.js`), `webpack-assets-manifest` (with SRI `sha384` integrity hashes), gzipped chunks (`.js.gz`, `.css.gz`), route-level code splitting, SSR-inlined bootstrap payloads in `wrapper.blade.php` (`window.PterodactylUser`, `window.SiteConfiguration`, `window.HyperV2Theme`, `window.HyperV2AuthAddons`, `window.__I18N_DICT__`, `window.__HYPER_DASHBOARD_SERVERS__`), and LCP image `<link rel="preload" fetchpriority="high">` hints.

---

## 2. Styling System, CSS Variables & Typography

### 2.1 CSS Custom Properties (`--hyper-*` in `public/assets/css/hyper.css`)
All theme colors, surfaces, borders, buttons, typography, and effects are driven by CSS variables on `:root` (with optional `!important` enforcement via `theme.enforce`):

| Category | CSS Variables |
|---|---|
| **Brand & Accents** | `--hyper-primary` (`#df3050`), `--hyper-primary-hover` (`#e44b63`), `--hyper-primary-rgb`, `--hyper-secondary` (`#27272a`), `--hyper-accent` (`#292524`), `--hyper-destructive` (`#7f1d1d`), `--hyper-destructive-text` (`#ff0000`) |
| **Surfaces & Backgrounds** | `--hyper-background` (`#0c0a09`), `--hyper-background-rgb`, `--hyper-card` (`#191919cc`), `--hyper-surface` (`#1c19177a`), `--hyper-sidebar` (`#191919cc`), `--hyper-surface-sidebar-accent` (`#27272a`), `--hyper-muted` (`#262626`), `--hyper-glass` (`#87878746`), `--hyper-tooltip` (`#1f2937`) |
| **Borders** | `--hyper-border-default` (`#27272a`), `--hyper-border-strong` (`#df3050`), `--hyper-border-subtle` (`#292524`) |
| **Text** | `--hyper-text-primary` (`#ffffff`), `--hyper-text-secondary` (`#fafafa`), `--hyper-text-foreground` (`#f2f2f2`), `--hyper-text-muted` (`#a1a1aa`), `--hyper-text-destructive` (`#fef2f2`) |
| **Buttons (Primary & Secondary)** | `--hyper-button-primary-{bg,text,border}`, `--hyper-button-primary-hover-{bg,text,border}`, `--hyper-button-secondary-{bg,text,border}`, `--hyper-button-secondary-hover-{bg,text,border}` |
| **Opacity & Blur/Radius** | `--hyper-opacity-{10,30,50,60,70}`, `--hyper-white-rgb`, `--hyper-component-blur-default` (`16px`), `--hyper-component-blur-amount` (`0px`), `--hyper-component-radius-amount` (`8px`) |
| **Typography** | `--hyper-font-family` (`'Poppins', sans-serif`), `--hyper-font-url`, `--hyper-console-font` |

### 2.2 Bundled Fonts (`public/assets/fonts/` & `public/assets/css/fonts.css`)
- **UI Fonts:** `Poppins` (400/500/600/700/800), `IBM Plex Sans` (variable), `Rubik` (variable), plus selector support for Google Fonts (`Inter`, `Roboto`, `Montserrat`, `Open Sans`, `Lato`, `Nunito`, `Space Grotesk`).
- **Monospace / Console / Editor Fonts:** `JetBrains Mono` (400/500/600/700), `IBM Plex Mono`, `Source Code Pro`.
- **Icon Fonts:** `codicon`, `FontAwesome` 4.7, `Ionicons` 2.0.1.

### 2.3 Performance & Accessibility CSS Toggles
- `html.hyper-no-blur`: Disables `backdrop-filter` across glass cards, alerts, toasts, progress bars, screen blocks, and floating navs (with `.hyper-blur-keep` opt-out).
- `html.hyper-animations-off`: Disables/minimizes CSS transitions and animations (`.animate-shine`, `.animate-ping`, `.animate-pulse`, `.animate-fade`, `.page-transition`, `.sortable-list-item`) while preserving essential loading spinners (`.animate-spin`).

---

## 3. Complete Route & Page Inventory

### 3.1 Top-Level Routes (`App.tbqx0erg.js`)
| Route | Description |
|---|---|
| `/auth/*` | Authentication router (login, register, 2FA checkpoint, forgot/reset password) |
| `/status` | Public Node Status page (`PublicNodeStatus`) |
| `/server/:id/console/popout` | Standalone popout Server Console window (`ServerConsolePopout`) |
| `/server/console/:id` | Direct console route |
| `/server/:id/*` | Server management router (`ServerRouter`) |
| `/hyper/editor` | Live Theme & Visual Editor (`HyperEditor`) |
| `/*` | Main Dashboard & Account router (`DashboardRouter`) |

### 3.2 Authentication Routes (`/auth/*`)
- `/auth/login` (`LoginContainer`): Username/email + password (supports 2-step login flow), Passkey/WebAuthn login, SSO provider buttons (icon-only or labeled grid), Cloudflare Turnstile / Reaptcha, Demo Mode notice banner, Register & Forgot Password links.
- `/auth/register` (`RegisterContainer`, gated by `UserRegister` addon): First name, last name, username, email, password, captcha.
- `/auth/login/checkpoint` & `/auth/checkpoint` (`LoginCheckpointContainer`): TOTP 6-digit code & recovery code fallback.
- `/auth/password` (`ForgotPasswordContainer`): Request password reset email.
- `/auth/password/reset/:token` (`ResetPasswordContainer`): Set new password.

### 3.3 Dashboard & Account Routes (`DashboardRouter`)
- `/` (`DashboardContainer`):
  - Server list with **3 display modes**: `card`, `banner`, `row` (with per-egg/per-nest artwork in `public/DGEN/themes/Hyperv2/server/{banner,card}/*.webp` and customizable `serverRowVisibility`).
  - **Server Sorter** (sort by nest/name/etc., status filter `/api/client/servers/status-filter`, pagination, search modal `SearchContainer`).
  - **Site Alerts** (global announcement banners), **Ads Layout** slots, **Demo Mode Monitor**, **Background Effects Alert**, **Update Alert**.
- `/account/settings` (`AccountOverviewContainer`): Update email, username (gated by `AccountInfoUpdate`), password, language (`LanguageSelector`), 2FA TOTP setup/disable & recovery codes, country/details.
- `/account/api` (`AccountApiContainer`): Create/list/delete Client API keys with allowed IPs.
- `/account/ssh` (`AccountSSHContainer`): Add/list/delete SSH keys with SHA256 fingerprint.
- `/account/activity` (`ActivityLogContainer`): Account activity log & active session revocation.
- `/hyper/theme` (`ThemeSettings`): User-level theme preferences (primary color, light/dark mode, background effects toggle, animations toggle, compact mode, privacy blur, server layout, sidebar collapsed, notification sounds & volume) — gated by `userPermissions` (`colors`, `background`, `notifications`, `privacy`).
- `/hyper/theme-admin` (`HyperThemeSettings`): Admin Theme Settings dashboard.
- `/hyper/addon-settings` (`AddonSettings`): Admin Addon Manager & per-addon configuration UI.
- `/staff-request` (`StaffRequestDashboard`): Staff access request dashboard (accept/reject/view/auto-expire).
- `/addons/node-status` (`NodeStatusContainer`): Real-time node monitoring dashboard.
- `/billing/*` (`BillingContainer`): Storefront, plans, categories, checkout, promo codes, invoices, credits, auto-renewal, payment gateways (PayPal, Cashfree, etc.).
- `/ddos-alert` (`DdosAlertContainer`): Account-level DDoS attack statistics & webhook alert configuration.

### 3.4 Server Routes (`/server/:id/*`)
**Core Management (`General` / `Management` / `Configuration`):**
- `/` (`ServerConsoleContainer`): Live Xterm.js console, command history, power controls (Start/Restart/Stop/Kill), resource stat blocks (CPU, RAM, Disk, Network, Uptime), ApexCharts/Chart.js graphs, SFTP/connection details, Console Log Upload, Popout Console button, and conditional feature modals (`EulaModalFeature`, `JavaVersionModalFeature`, `PIDLimitModalFeature`, `SteamDiskSpaceFeature`, `GSLTokenModalFeature`, `HytaleOauthRequireFeature`).
- `/workspace` (`WorkspaceContainer`): Customizable drag-and-drop widget grid with responsive breakpoints, edit mode, presets (save/save-as/import/export JSON/reset), local vs. server storage, and modular widgets (Console, CPU/RAM graphs, Connection Info, Active Schedules, Backups Mini/Manager, Activity Log, etc.).
- `/files` (`FileManagerContainer`) & `/files/:action(edit|new)` (`FileEditContainer`): Full file manager with breadcrumbs, mass actions, chmod, compress/decompress, copy/rename/move, upload, **Direct Folder Upload**, **Upload from URL**, **Quick File Access** bookmarks, **Restrict Files**, **GitHub Source Control** (repo import, branches, commits, diffs), **Monaco & CodeMirror** editors with **Prettier** formatting.
- `/files/recycle-bin` (`RecycleBinContainer`): Soft-deleted file recovery & purge.
- `/databases` (`DatabasesContainer`): Create/delete databases, rotate passwords, connection info.
- `/schedules` (`ScheduleContainer`) & `/schedules/:id` (`ScheduleEditContainer`): Cron/Simple schedule builder, task chains, **Schedule Presets**, manual trigger.
- `/users` (`UsersContainer`): Subuser management with granular permissions & role presets (`PermissionRolesConfig`).
- `/backups` (`BackupContainer`): Create, lock/unlock, download, restore, delete backups.
- `/network` (`NetworkContainer`): Allocation list, primary allocation, notes, create/delete allocations.
- `/startup` (`StartupContainer`): Startup command, Docker image selector, environment variables, **Startup Presets**.
- `/settings` (`SettingsContainer`): Rename server, reinstall server, SFTP details.
- `/activity` (`ServerActivityLogContainer`): Per-server audit/activity log with metadata modal.
- `/config-editor` (`ConfigEditorContainer`): Structured config file editor.
- `/subdomain-manager` (`SubdomainManagerContainer`): Create/delete game subdomains with availability check.
- `/staff-request` (`StaffRequestServer`): Server-level staff access requests.
- `/server-importer` (`ServerImporterContainer`): Import files from external FTP/SFTP servers.
- `/addons/custom-mod-manager` (`CustomModManagerContainer`): Install prebuilt server templates.
- `/server-splitter` (`ServerSplitterContainer`): Split server CPU/RAM/Disk into sub-servers (with subuser sync).
- `/server-wiper` (`ServerWiperContainer`): Automated server wipe scheduler with game-specific map/data options.
- `/reverse-proxy` (`ReverseProxyContainer`): NGINX reverse proxy manager.
- `/fastdl` (`FastDLContainer`): Distributed FastDL manager.

**Security & Monitoring (`Security`):**
- `/network-statistics` (`NetworkStatisticsContainer`): Live & historical per-allocation traffic stats (powered by Wings Agent).
- `/firewall-manager` (`FirewallManagerContainer`): Server-scoped `nftables` firewall rule manager.
- `/radar` (`RadarContainer`): Server network & file security monitoring (powered by Wings Agent).

**Game-Specific Addon Pages:**
- **Minecraft (`Minecraft`):** `/minecraft/configuration`, `/minecraft/version-changer`, `/minecraft/plugin-installer`, `/minecraft/mod-installer`, `/minecraft/modpack-installer`, `/minecraft/world-manager`, `/minecraft/bedrock-addon-installer`, `/minecraft/bedrock-version-changer`, `/minecraft/player-manager` (includes health/food heart & hunger icons in `public/DGEN/addons/MinecraftPlayerManager/`), `/minecraft/votifier-tester`.
- **ARK (`Ark`):** `/ark/mod-installer`.
- **Hytale (`Hytale`):** `/hytale/mod-installer`, `/hytale/world-manager`.
- **Arma Reforger (`Arma Reforger`):** `/arma-reforger/mod-manager`, `/arma-reforger/config`, `/arma-reforger/admin-tools`.
- **FiveM (`FiveM`):** `/fivem-utils` (Cache, Build, TxAdmin, DB, Artifacts).

---

## 4. Theme Customizer, Live Editor & Visual Effects

### 4.1 Admin Theme Customizer (`/hyper/theme-admin`) & Live Visual Editor (`/hyper/editor`)
- **Live Preview Engine (`HyperEditor`):**
  - Responsive viewport switcher: `iPhone SE`, `iPhone XR`, `iPhone 12 Pro`, `iPhone 14 Pro Max`, `Pixel 7`, `Samsung Galaxy S20 Ultra`, `iPad Mini`, `iPad Air`, `iPad Pro`, `Surface Pro 7`, `Laptop`, `Laptop L`, `Desktop HD`, `4K`.
  - SessionStorage preview channel (`hyperv2:editor-preview-theme` + `?hyper_editor_preview=1` query param in `wrapper.blade.php`).
  - Media Library (`/api/client/theme/hyperv2/media`) for uploading/managing logos, backgrounds, and server banners.
  - Email Template Previewer (`Reset Pass`, `Account Created`, `Server Ready`, `Added`, `Removed`, `Test Email`).
- **Site & Branding Settings (`window.HyperV2Theme.site`):**
  - **Meta & SEO:** Title, Description, OG Image, Theme Color, Favicon URL, Indexability (`robots`).
  - **Logos:** Large/Small logo URL or Text mode, dimensions (`width`/`height`), "Remove Title" toggle, Auth-specific custom logo & placement (`navigation` vs. `form`).
  - **Navigation & Sidebar (`site.sidebar`):**
    - Layout: `hyper-default` vs. `hyper-minimal`; `floatingLayout` (frosted sticky topbar + floating sidebar); `collapseMode` (`collapsible`, `open`, `closed`).
    - Active Button Styles: `default`, `solid-accent`, `soft-fill`, `icon-accent`, `accent-pill`, `soft-pill`, `gradient-accent`, `gradient-clean`, plus `activeButtonFullCover`.
    - Category Layout: `default`, `compact`, `hidden`, `text`; custom categories, `category_order`, `button_order`, `button_category_overrides`.
    - Spacing & Typography: `fontSize`, `itemPadding`, `itemSpacing`, `itemHeight`, `showPageTitle`.
    - Server Navigation Mode: `default`, `sidebar`, `navbar` (with `serverNavigationSticky`).
  - **Auth Page Experience (`site.auth`):** Layout (`default`, `split`, `full-split`), split media (image/video + click URL + left/right side), custom auth background, disable auth navigation, primary/navbar buttons.
  - **Server Display (`site.serverLayout`, `site.serverCardView`, `site.serverRowVisibility`, `site.serverImages`):** Force layout (`card`/`banner`/`row`), separate IP & alias, per-egg/per-nest custom card/banner/row images.
  - **Custom Links & Copyright:** Billing, Knowledgebase, Support, Discord, Twitter, Status links; custom copyright owner, URL, years, tagline.
  - **Announcements / Site Alerts:** Banner message, CTA button (label, link, icon), type/color, closable, repeating interval, display duration.
  - **User Defaults & Permissions:** `userPermissions` (`colors`, `background`, `notifications`, `privacy`), `defaults.privacy.blur`, `defaults.performance` (`blurEnabled`, `blurAmount`, `radiusAmount`).

### 4.2 Animations & Visual Effects Components
- `StarsCanvas.*.js`: Animated starfield canvas background (configurable animate/stop-on-mobile/force).
- `Globe.*.js`: Interactive 3D WebGL (`ogl`) globe background effect.
- `Snowfall.*.js` & `winterMode`: Seasonal snowfall overlay + snow-capped button assets (`public/DGEN/themes/Hyperv2/img/button-snow-{up,down}.avif`).
- `Effect.*.js`: General background effect engine (grid, custom image/video with optional dark overlay).
- `ShineBorder.*.js`: Animated gradient border shimmer (`shimmer-slide`, `spin-around`, `shine` keyframes in `tailwind.config.js`).
- `BackgroundEffectsAlert.*.js`: Prompts users when background effects are active/disabled for performance.
- `IconPicker.*.js`: Visual icon selector for custom sidebar categories, alerts, and buttons.
- `NotificationBell.*.js`: Header notification center with unread badge & sound alerts.

---

## 5. Complete DGEN Addons Registry (61 Addons across 15 Categories)

Extracted from the compiled addon registry (`entry.mc0x9qjm.js`):

| Category | Addons (`key` — Name) |
|---|---|
| **Appearance** | `theme-settings` — Theme Settings |
| **Billing** | `billing` — Billing System (credits, storefront, plans, categories, promo codes, invoices, PayPal, Cashfree, auto-renewal) |
| **Database** | `database-manager` — Database Manager |
| **Essentials** | `upload-from-url` — Upload from URL; `pwa` — Progressive Web App (manifest, SW cache strategy, offline fallback page); `direct-folder-upload` — Direct Folder Upload; `ddos-alert` — DDOS Alert |
| **Management** | `notifications` (`SubdomainManager`) — Subdomain Manager; `staff-request` — Staff Request; `server-importer` — Server Importer; `restrict-files` — Restrict Files; `server-splitter` — Server Splitter; `server-type-changer` — Server Type Changer; `startup-presets` — Startup Presets; `schedule-presets` — Schedule Presets; `console-log-upload` — Console Log Upload; `move-files` — Move Files; `quick-file-access` — Quick File Access; `recycle-bin` — Recycle Bin; `SimpleSchedule` — Simple Schedule; `auto-suspend` — Auto Suspend; `server-wiper` — Server Wiper; `node-status` — Node Status; `discord-bot` — Discord Bot; `ads-layout` — Ads Layout; `referral` (`FastDL`) — FastDL Manager; `wings-addon` — Wings Agent |
| **Network** | `ReverseProxy` — Reverse Proxy |
| **Security** | `demo-mode` — Demo Mode; `CloudflareTurnstile` — Cloudflare Turnstile; `network-statistics` — Network Statistics; `firewall-manager` — Firewall Manager |
| **Special** | `custom-mod-manager` — Custom Mod Manager; `github-source-control` — GitHub Source Control; `radar` — Radar |
| **User Experience** | `Notifications` — System Notifications; `LanguageTranslations` — Language Translations; `ServerSorter` — Server Sorter; `SiteAlerts` — Site Alerts |
| **User Management** | `AccountInfoUpdate` — Account Info Update; `UserRegister` — User Registration |
| **Minecraft** | `MinecraftPlayerCount` — Minecraft Player Count; `minecraft-configuration` — Minecraft Configuration; `minecraft-motd-changer` — Minecraft MOTD Changer; `minecraft-icon-changer` — Minecraft Icon Changer; `minecraft-mod-installer` — Minecraft Mod Installer; `minecraft-modpack-installer` — Minecraft Modpack Installer; `minecraft-plugin-installer` — Minecraft Plugin Installer; `minecraft-version-changer` — Minecraft Version Changer; `minecraft-world-manager` — Minecraft World Manager; `minecraft-bedrock-map-manager` — Minecraft Bedrock Map Manager; `minecraft-bedrock-version-changer` — Minecraft Bedrock Version Changer; `minecraft-bedrock-pack-installer` — Minecraft Bedrock Pack Installer; `minecraft-bedrock-script-installer` — Minecraft Bedrock Script Installer; `minecraft-votifier-tester` — Minecraft Votifier Tester |
| **Ark** | `ark-mod-installer` — Ark Mod Installer |
| **Arma Reforger** | `arma-reforger-mod-manager` — Arma Reforger Mod Manager; `arma-reforger-admin-tools` — Arma Reforger Admin Tools |
| **FiveM** | `fivem-utils` — FiveM Utils |
| **Hytale** | `hytale-mod-installer` — Hytale Mod Installer; `hytale-world-manager` — Hytale World Manager |

---

## 6. Admin Panel UI & Blade Extensions (`resources/views/admin/`)

The Admin Panel uses AdminLTE + Bootstrap + jQuery (`layouts/admin.blade.php`), optionally themed by `public/themes/pterodactyl/css/admin-hyper.css` (`settings::app:admin_theme === 'hyperv2'`) which maps AdminLTE surfaces, sidebars, cards, tables, modals, and inputs onto `--hyper-*` CSS variables.

### 6.1 Stock + Custom Admin Views
- **Overview & Core:** `admin/index.blade.php`, `admin/settings/{index,mail,advanced}.blade.php`, `admin/api/{index,new}.blade.php`, `admin/databases/{index,view}.blade.php`, `admin/locations/{index,view}.blade.php`, `admin/mounts/{index,view}.blade.php`, `admin/nests/{index,new,view}.blade.php`, `admin/eggs/{new,view,scripts,variables}.blade.php`, `admin/users/{index,new,view}.blade.php`, `admin/servers/{index,new}.blade.php` + `admin/servers/view/{index,details,build,startup,database,mounts,manage,delete}.blade.php`.
- **Hyper/DGEN Admin Extensions:**
  - `admin/statistics/index.blade.php` — Panel-wide Statistics (servers, users, live node usage).
  - `admin/audit-log/index.blade.php` — Admin & Application API Audit Log.
  - `admin/panel-logs/index.blade.php` — Live viewer for Nginx, Laravel, and Pterodactyl log files.
  - `admin/nodes/view/firewall.blade.php` — Node `nftables` Firewall Manager.
  - `admin/nodes/view/radar.blade.php` — Node Radar Security Monitor.
  - `admin/nodes/view/wings-stats.blade.php` — Wings Agent Live Node Statistics.
  - `admin/nodes/view/wings-port-detail.blade.php` — Per-port Wings Agent Detail View.

---

## 7. Brand & Clean-Room Rebuild Notes for Seprator

When rebuilding these features cleanly for **Seprator** (`UNTILGAMER (UG88)`):
1. **Replace all DGEN/Hyper branding & endpoints:** Replace `hyperv2`, `DGEN`, `dgenx.net`, `hyper-saas`, and DGEN license/update/SSO checks with native Seprator configuration, branding, and assets.
2. **Modernize the stack:** Upgrade React 16 → React 18/19, unify on Tailwind CSS + CSS variables (drop `styled-components`/`twin.macro` and legacy AdminLTE/jQuery where appropriate, or unify Admin + Client into one cohesive SPA).
3. **Preserve high-value UX patterns:**
   - `--seprator-*` CSS variable token system with live visual editor & responsive device previewer.
   - 3-mode server list (`card`, `banner`, `row`) with per-game artwork & status filtering.
   - Customizable drag-and-drop Server Workspace with widget grid & JSON preset import/export.
   - Multi-tabbed File Manager with Monaco/CodeMirror, Prettier formatting, GitHub Source Control, Direct Folder Upload, Upload from URL, Quick Access, and Recycle Bin.
   - Modular game-specific toolkits (Minecraft Java/Bedrock, FiveM, Arma Reforger, ARK, Hytale) and Wings-powered security/monitoring (Firewall Manager, Network Statistics, Radar, Node Status).
