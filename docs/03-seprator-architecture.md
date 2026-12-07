# Seprator — Clean-Room Rust Architecture & Dual Pterodactyl v1/v2 Design

> **Project:** Seprator  
> **Author:** UNTILGAMER (UG88)  
> **Version:** `1.0.0`  
> **Inputs:** [01-hyper-backend-analysis.md](file:///G:/Seprator/docs/01-hyper-backend-analysis.md), [02-ui-features-inventory.md](file:///G:/Seprator/docs/02-ui-features-inventory.md)  
> **Design Principle:** 100% original, clean-room implementation. Zero IonCube, zero third-party license phone-home (`dgenx.net`), zero copied proprietary PHP/JS blobs.

---

## 1. Executive Summary & Environment Baseline

Seprator is a modern, clean-room theme, extension, and operations platform for **Pterodactyl Panel v1 (1.x)** and **Pterodactyl Panel v2 / Pelican**, authored by **UNTILGAMER (UG88)**. Instead of fragile bash scripts (`hyper-utility`, `hyper_fetch.sh`, `hyper_auto_update.sh`, `hyper_watcher.sh`) and IonCube-encoded PHP, Seprator splits responsibilities cleanly between:

1. **`seprator` (Rust CLI & Lifecycle Manager):** A single static binary for installation, environment diagnostics, atomic updates, automatic rollback, systemd/Supervisor/Nginx provisioning, and Pterodactyl v1/v2 detection & patching.
2. **`sepratord` (Rust Engine & Sidecar Server):** An `axum`/`tokio` service handling high-throughput tasks where PHP/Laravel struggles—live Wings telemetry multiplexing, log streaming, media serving, `--seprator-*` CSS token compilation, mod/plugin API caching, NBT/config parsing, and scheduled operations.
3. **`seprator-wasm` (Optional Browser WASM Module):** Client-side Rust compiled to `wasm32-unknown-unknown` for real-time theme contrast/token validation in the Visual Editor and binary NBT/config inspection in the File Manager.
4. **Modern React + Vite + Tailwind Frontend:** A clean-room TypeScript SPA with `--seprator-*` CSS variables, 3-mode server list, drag-and-drop Workspace, Monaco/CodeMirror File Manager, 17-language i18n, and modular game toolkits.

### 1.1 Local Windows Development Environment Audit
Checked on `2026-12-05` on the active workspace host (`G:\Seprator`):

| Tool | Status | Observed Version / Path | Notes |
| :--- | :--- | :--- | :--- |
| `node` / `npm` / `pnpm` | **Installed** | `node v22.22.2`, `npm 11.15.0`, `pnpm 11.10.0` | Ready for Vite/React frontend builds |
| `git` | **Installed** | `2.51.2.windows.1` | Ready |
| `gcc` (MinGW-w64) | **Installed** | `14.2.0` (`C:\mingw64\bin\gcc.exe`) | GNU toolchain available; `cl`/`clang` not installed |
| `cargo` / `rustc` / `rustup` | **Not Found** | Checked `PATH` and `%USERPROFILE%\.cargo\bin` | Must install `rustup` (`x86_64-pc-windows-gnu` or MSVC) before compiling Rust crates; add `x86_64-unknown-linux-gnu` / `musl` for Linux server targets |
| `php` / `composer` | **Not Found** | Not in `PATH` | Optional on Windows; PHP 8.2–8.4 + Composer required on target Linux panel hosts or Docker/WSL2 for Laravel integration tests |

---

## 2. Pterodactyl v1 vs. v2 (and Pelican) Dual-Support Architecture

Seprator supports both legacy **Pterodactyl v1** (e.g., `1.11.x`–`1.14.x`) and modern **Pterodactyl v2 / Pelican** from a single codebase via a dedicated **Compatibility & Adapter Layer (`seprator-compat`)**.

### 2.1 Structural & Technical Differences

| Dimension | Pterodactyl v1 (Legacy) | Pterodactyl v2 | Pelican Panel (v2-era Fork) |
| :--- | :--- | :--- | :--- |
| **PHP / Laravel** | PHP 8.1–8.4, Laravel 10 | PHP 8.3+, Modern Laravel | PHP 8.2/8.3+, Modern Laravel + FilamentPHP |
| **Database** | MySQL / MariaDB | MySQL 8+ / MariaDB 10.11+ | SQLite, MySQL/MariaDB, PostgreSQL |
| **Frontend Stack** | React 16/17 + TypeScript + `styled-components` | Unified React SPA + Tailwind CSS | FilamentPHP (Admin) + Modern React/Blade |
| **Asset Pipeline** | Webpack 5 / Laravel Mix (`webpack.config.js`) | **Vite** (`vite.config.js` -> `public/assets/`) | **Vite** (`vite.config.js` -> `public/assets/`) |
| **Theming Mechanism** | Blade overrides (`wrapper.blade.php`, `admin.blade.php`) + core JS rebuilds or Blueprint | Native `themes/<id>/` (`theme.json`, `tokens.css`, `assets/`) via `p:theme:apply` | Native Hub themes & Filament theme hooks |
| **Extension Mechanism** | Manual route/controller/migration patches | Native `extensions/<name>/` Extension SDK (`p:extension:make`) | Native Plugin Hub packages |
| **API Differences** | Legacy Application API (Nests + Eggs coupled) | Legacy Nest endpoints removed; granular `egg`/`tag` routes & stricter scopes | Refined Eloquent API resources, multi-DB |
| **Auth** | Session / Sanctum / 2FA TOTP | Passkeys, 2FA, OAuth | Passkeys, 11+ OAuth providers, 2FA |

### 2.2 Auto-Detection & Adapter Strategy (`seprator-compat`)
When `seprator install` or `seprator doctor` runs against a panel directory (e.g., `/var/www/pterodactyl`), `seprator-compat` probes:
1. `composer.json` & `config/app.php` (Laravel version, Filament presence, Pterodactyl version).
2. `vite.config.ts`/`js` vs `webpack.config.js` + `package.json`.
3. Presence of `themes/` and `extensions/` directories (Pterodactyl v2 native hooks).

It classifies the target into `PanelTarget::PterodactylV1`, `PanelTarget::PterodactylV2`, or `PanelTarget::Pelican`, and selects the matching adapter:

- **v1 Adapter (`compat/v1`):**
  - Injects minimal, idempotent Blade hooks in `resources/views/templates/wrapper.blade.php` and `resources/views/layouts/admin.blade.php` to load `--seprator-*` CSS variables, SSR bootstrap JSON (`window.SepratorConfig`), and Vite-built assets.
  - Registers a clean Laravel `SepratorServiceProvider` + `routes/seprator-*.php` that proxies or bridges Seprator endpoints to `sepratord`.
  - Applies `admin-seprator.css` variable mapping over AdminLTE so Admin views match the Client theme without rewriting stock Blade forms.
- **v2 Adapter (`compat/v2`):**
  - Emits a first-class, non-destructive theme package at `themes/seprator/` (`theme.json`, `tokens.css`, `assets/`) using v2 design tokens (`--background`, `--card`, `--primary`, `--radius`, mapped from `--seprator-*`).
  - Emits a native Extension SDK package at `extensions/seprator/` (`composer.json`, `package.json`, `src/Backend/`, `src/Frontend/`) registering React slot components and backend bridges—surviving panel core updates cleanly.
  - Normalizes Application API calls (using `egg`/`tag` endpoints on v2 while falling back to `nest`/`egg` endpoints on v1).

---

## 3. Cargo Workspace & Rust Crate Architecture

```text
seprator/
├── Cargo.toml                  # Workspace root (resolver = "2")
├── crates/
│   ├── seprator-core/          # Shared types, theme tokens, addon registry, i18n, config
│   ├── seprator-compat/        # Pterodactyl v1 / v2 / Pelican detection & adapters
│   ├── seprator-cli/           # `seprator` CLI binary (install, update, rollback, doctor, watch)
│   ├── seprator-server/        # `sepratord` Axum/Tokio engine & sidecar daemon
│   └── seprator-wasm/          # Optional browser WASM helpers (NBT parser, token validator)
├── frontend/                   # Clean-room React + Vite + Tailwind + TypeScript SPA
├── assets/                     # Original Seprator SVG brand assets (UNTILGAMER (UG88))
└── docs/                       # Architecture & feature specifications
```

### 3.1 `crates/seprator-core`
Pure library crate (no heavy runtime/OS coupling, compiles on Windows, Linux, and `wasm32`):
- **Theme & Design Token Engine (`tokens.rs`):**
  - Typed schema for `SepratorTheme` (`site`, `colors`, `surfaces`, `borders`, `buttons`, `typography`, `sidebar`, `auth`, `server_display`, `effects`, `performance`, `user_permissions`).
  - Compiles theme JSON into deterministic `--seprator-*` CSS custom properties (plus v2 `tokens.css` alias mappings) and validates WCAG contrast ratios.
- **Addon & Feature Registry (`addons.rs`):**
  - Declarative manifest of all **61 modular features across 15 categories** (Appearance, Billing, Database, Essentials, Management, Network, Security, Special, UX, User Management, Minecraft, Ark, Arma Reforger, FiveM, Hytale).
  - Each addon defines `id`, `category`, `v1_supported`, `v2_supported`, `required_permissions`, and `default_config`.
- **i18n Compiler (`i18n.rs`):**
  - Validates and bundles JSON translation dictionaries across all 17+ locales (`ar`, `cn`, `de`, `en`, `es`, `fr`, `hi`, `hu`, `id`, `it`, `ja`, `pl`, `pt`, `ru`, `th`, `tr`, `tw`), checking missing keys against `en.json`.
- **Shared API DTOs (`api.rs`):**
  - `serde` request/response structs shared between `sepratord`, `seprator-cli`, and `seprator-wasm` (with optional `ts-rs` export to `frontend/src/types/generated.ts`).

### 3.2 `crates/seprator-cli` (`seprator` binary)
Replaces `hyper-utility`, `hyper_fetch.sh`, `hyper_auto_update.sh`, and `hyper_watcher.sh` with one memory-safe, static Rust binary:

| Command | Responsibility |
| :--- | :--- |
| `seprator doctor` | Audits PHP version, extensions, DB connectivity, Nginx/Apache config, Wings reachability, file permissions, and detects Panel v1 vs v2. |
| `seprator install` | Interactive or `--non-interactive` installer: creates backup, runs `seprator-compat` adapter, installs/updates `sepratord` systemd service, configures Nginx reverse proxy + gzip/brotli, runs DB migrations. |
| `seprator update` | Checks signed release manifest (`Ed25519` signature + `SHA-256` checksum), supports `--channel stable|beta` and `--local-archive <path>`, creates atomic backup (pruned to `MAX_BACKUPS=5`), applies update, runs health probe. |
| `seprator rollback` | Restores latest verified backup archive + database snapshot if health check fails or on manual invocation. |
| `seprator watch` | Lightweight daemon (replaces `hyper_watcher.sh`) with `flock` locking, configurable poll interval, automatic update + health check + auto-rollback. |
| `seprator theme <subcmd>` | `apply`, `export`, `validate`, `compile-css` — compiles `--seprator-*` CSS & v2 `tokens.css`. |
| `seprator build` | Orchestrates `pnpm install && pnpm build` + `wasm-pack` (if enabled) + generates SRI `sha384` asset manifest. |

### 3.3 `crates/seprator-server` (`sepratord` daemon)
An async Rust daemon (`tokio` + `axum` + `tower-http` + `sqlx` + `reqwest`) listening on `127.0.0.1:8443` (or Unix domain socket `/run/seprator/sepratord.sock`), reverse-proxied by Nginx under `/api/seprator/*` and `/seprator-media/*`:

1. **Theme, Media & PWA Service:**
   - Serves compiled `--seprator-*` CSS, `/seprator-media/{scope}/{hash}/{file}` with `ETag` + `Cache-Control: immutable`, PWA `manifest.json` & `sw-config.js`, and live editor preview state.
2. **Wings Agent & Telemetry Multiplexer:**
   - Issues short-lived JWT tickets, streams live node CPU/RAM/disk/port stats over WebSocket/SSE, and proxies **Radar** (security/file scanner) & **Firewall Manager** (`nftables` rules) requests.
   - Streams Nginx/Laravel/Pterodactyl/Wings logs over SSE/WebSocket with ring-buffer history.
3. **Game Toolkit & Mod Registry Cache:**
   - Async `reqwest` + in-memory/SQLite-backed cache for Modrinth, CurseForge, Spigot/Hangar, Steam Workshop, Hytale, FiveM artifacts, and Arma Reforger mod dependencies.
   - Native Rust **NBT parser/writer** (for Minecraft player/world inspection) and structured config parsers (`.properties`, `.yaml`, `.toml`, `.json`, `.cfg`).
4. **File & Transfer Workers:**
   - Async FTP/SFTP Server Importer, Upload-from-URL with MIME/size validation, GitHub Source Control (via `git2` or GitHub API), and Recycle Bin expiry cleanup.
5. **Security, Audit & Automation:**
   - Rate limiting, WebAuthn/Passkey verification helpers, DDoS alert webhook receiver & deduplicator, scheduled Server Wiper, Auto-Suspend, and Discord Bot / Webhook dispatcher (`serenity` or `twilight` — replacing PHP `team-reflex/discord-php`!).

### 3.4 `crates/seprator-wasm` (Browser WASM)
Compiled to `wasm32-unknown-unknown` and lazy-loaded only when needed:
- **Editor Color & Contrast Engine:** Real-time WCAG AA/AAA contrast checking and palette harmony generation in `/seprator/editor`.
- **Client-Side NBT & Config Diffing:** Fast binary `.dat`/`.nbt` inspection and structured config diffing directly in the browser before upload.

---

## 4. Clean-Room Frontend & Asset Pipeline (`frontend/`)

- **Core Stack:** React 18/19, TypeScript 5.x, Vite 6, React Router v6/v7, TanStack Query (replacing `swr` + `easy-peasy`), Tailwind CSS, `@headlessui/react` / Radix primitives.
- **Styling & Effects:**
  - 100% `--seprator-*` CSS variables with `html.seprator-no-blur` and `html.seprator-animations-off` accessibility/performance toggles.
  - Modular lazy-loaded visual effects (`StarsCanvas`, `Globe`, `Snowfall`, `ShineBorder`, `BackgroundEffect`) that never block initial dashboard paint.
- **Editors & Terminal:**
  - `xterm.js` (v5+) with Fit, Search, Unicode11, WebLinks addons for Server Console & Popout Console.
  - `Monaco` / `CodeMirror 6` with lazy-loaded `Prettier` for File Manager & Config Editor.
  - `ApexCharts` / `Chart.js` for resource & network statistics graphs.
- **Asset Build Output:**
  - Vite outputs hashed, code-split chunks to `public/assets/seprator/` with pre-compressed `.gz` and `.br` files and an SRI `sha384` manifest consumed by both `compat/v1` (Blade) and `compat/v2` (Extension SDK).

---

## 5. Clean-Room Replacement Mapping (DGEN/Hyper -> Seprator)

| Legacy DGEN / Hyper Artifact | Seprator Clean-Room Replacement | Why Better |
| :--- | :--- | :--- |
| `hyper-utility` + `hyper_fetch.sh` + `hyper_auto_update.sh` + `hyper_watcher.sh` | `crates/seprator-cli` (`seprator` static binary) | Memory-safe, no bash fragility, signed releases, atomic rollback |
| IonCube-encoded `app/` PHP + `license.dgenx.net` phone-home | Open, auditable `crates/seprator-server` (`sepratord`) + `seprator-compat` | Zero IonCube, zero `opcache.jit=0` penalty, no external license lock-in |
| `--hyper-*` CSS vars + `hyper.css` + `admin-hyper.css` | `--seprator-*` token compiler in `seprator-core` | Type-checked, contrast-validated, emits both v1 CSS & v2 `tokens.css` |
| `public/DGEN/*` & `HyperV2` branding | `assets/seprator-*.svg` & `UNTILGAMER (UG88)` brand | 100% original brand identity |
| `php artisan DGEN:discord:run` (`discord-php`) | `sepratord` async Discord module (`twilight`/`serenity`) | Low memory footprint, native async WebSockets |
| Legacy React 16 + Webpack 5 + `styled-components` | React 18/19 + Vite 6 + Tailwind CSS | 10x faster builds, smaller bundles, native v2 compatibility |

---

## 6. Database & API Integration Strategy

- **Namespace Isolation:** All new tables use `seprator_*` prefixes (e.g., `seprator_themes`, `seprator_audit_logs`, `seprator_recycle_bin`, `seprator_subdomains`, `seprator_reverse_proxies`, `seprator_wipe_schedules`, `seprator_billing_*`), avoiding collisions with stock Pterodactyl v1, v2, or Pelican tables.
- **Database Support:** `sqlx` in `sepratord` supports MySQL/MariaDB (v1 & v2) and PostgreSQL/SQLite (Pelican).
- **Legacy Migration Path:** `seprator migrate-legacy` (optional CLI command) can import non-proprietary user settings (themes, quick-access bookmarks, recycle bin metadata) from an existing panel database without requiring any DGEN code.
- **API Contract:** All Seprator endpoints live under `/api/seprator/v1/*`, authenticated via Laravel Sanctum session/token verification or short-lived HMAC-signed internal tokens between Laravel and `sepratord`.

---

## 7. Phased Implementation Roadmap & Verification Plan

| Phase | Scope | Key Deliverables | Verification Gate |
| :--- | :--- | :--- | :--- |
| **Phase 0: Toolchain & Workspace** | Install Rust (`rustup`, `cargo`), initialize Cargo workspace & `frontend/` Vite scaffold | `Cargo.toml`, `crates/*` stubs, `frontend/package.json` | `cargo check --workspace` & `pnpm build` pass |
| **Phase 1: Core & CLI** | Implement `seprator-core` (tokens, addons, i18n) & `seprator-cli` (`doctor`, `install`, `update`, `rollback`, `watch`) | `seprator` binary + unit tests for token compiler & version comparison | `cargo test -p seprator-core -p seprator-cli` |
| **Phase 2: v1/v2 Compat Adapters** | Implement `seprator-compat` auto-detection + v1 Blade/Provider generator + v2 `themes/` & `extensions/` generator | Fixture tests against mock v1, v2, and Pelican directory trees | Snapshot/golden tests for generated v1 & v2 files |
| **Phase 3: `sepratord` Engine** | Implement `axum` server: media, token SSR, Wings WS proxy, log streaming, NBT/config parser, mod API cache | `sepratord` binary + integration tests (mock Wings & HTTP routes) | `cargo test -p seprator-server` |
| **Phase 4: Clean-Room Frontend** | Build React/Vite UI: Auth, 3-mode Dashboard, Workspace, File Manager, Visual Editor, i18n, WASM helpers | `frontend/` production bundle with SRI manifest | TypeScript `tsc --noEmit`, Vite build, Playwright smoke tests |
| **Phase 5: Game Toolkits & Ops** | Implement 5 game toolkits (MC, FiveM, Arma, ARK, Hytale), Security (Radar/Firewall), Billing, Discord | Full addon suite + `seprator doctor` E2E check | End-to-end tests on both Pterodactyl v1 and v2 targets |
