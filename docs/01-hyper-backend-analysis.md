# Hyper / dgenx Backend & Pterodactyl Integration Analysis

> **Source analyzed:** `G:\Seprator\pterodactyl` (read-only backup)  
> **Panel Base Version:** Pterodactyl `1.14.1` (`config/app.php`)  
> **Hyper Theme Version:** `v2.1.1` (`stable` channel, `hyper_version.json`)  
> **PHP Target:** PHP `8.4` (`composer.json`, `hyper_auto_update.sh`)

---

## 1. Executive Summary & Key Architectural Findings

1. **All `app/` PHP files are IonCube-encoded:**  
   Every `.php` file under `G:\Seprator\pterodactyl\app\` is protected with IonCube Loader (`HR+c...` payload, requiring `ioncube_loader_lin_8.4.so`, `opcache.jit=0` to avoid FPM deadlocks, and a runtime license key at `/etc/hyperv2/ioncube/hyperv2-release.key`). While `app/` internals cannot be read as plain PHP source, the **entire feature surface, architecture, endpoints, schemas, and integration hooks** are fully exposed through plain-text `routes/`, `database/migrations/`, `config/`, `resources/views/`, `composer.json`, `phpmyadmin_setup/`, and the shell automation (`hyper_fetch.sh`, `hyper_auto_update.sh`, `hyper_watcher.sh`).

2. **Two-tier distribution & licensing model:**  
   Hyper/dgenx distributes releases via `https://license.dgenx.net/api/v1/update-check` (App ID `7c4efcdc-986e-4e85-9b07-328d6ad6db52`) backed by `https://storage.decentralizedgen.com/DGEN_LICENSE/...` and `https://hyper-r2.dgenx.net/`. In-panel license verification is also exposed at `/api/application/license/{verify,status}` and enforced via `HyperV2LicenseGate` / `HyperV2LicenseService`.

3. **Deep Pterodactyl integration across 7 major domains:**
   - **Theme, Media & PWA:** Dynamic CSS variables (`--hyper-*`), media library (`/hyper-media/...`), public theme endpoint, PWA manifest & service worker config, AdminLTE `hyperv2` theme.
   - **Integrated Billing & Store:** Credits, categories/subcategories, game plans, hourly/stock/limit controls, promo codes, referrals, LitePay/SMEPay webhooks, auto-renewal, and server lifecycle hooks.
   - **Game-Specific Managers:** Minecraft (Java & Bedrock) version/plugin/mod/modpack/world/player/votifier tools, Ark mod installer, Hytale mod/world manager, FiveM utils, Arma Reforger mod manager/config editor/admin tools, Rust server wiper.
   - **Server & File Utilities:** Recycle bin, quick file access, subdomain manager (Cloudflare), reverse proxy (Nginx + SSL), server splitter, server importer (FTP/SFTP), server type changer, upload-from-URL, GitHub source control, FastDL, config/startup/schedule presets, command history, server time changer.
   - **Node / Wings Agent Extensions:** Wings Agent JWT tickets, live node/port stats, firewall manager, Radar security/file scanner, node/panel log streaming, automated node backups + global storage backends, enhanced agent-based server transfers, DDoS alert events, MOTD config.
   - **Auth, RBAC & Security:** Role-based admin permissions (`rolex_permission_roles`), staff access requests, SSO (Discord, WHMCS, DGEN Account, WemX), WebAuthn passkeys, user impersonation, login history & active session revocation, admin audit logs, account ban/suspension.
   - **Discord Bot & Addon Lifecycle:** Long-running `php artisan DGEN:discord:run` bot managed by Supervisor, Discord guild membership middleware (`EnsureDiscordMembership`), and `config/addons.php` post-install hooks.

---

## 2. CLI / Installer, Distribution & Auto-Update Infrastructure

### 2.1 User Installer (`hyper-utility`)
The user-noted installation command:
```bash
wget https://hyper-r2.dgenx.net/hyperv1/hyper-utility; chmod +x hyper-utility; ./hyper-utility
```
- `hyper-utility` is the external dgenx CLI bootstrapper/installer.
- `hyper_auto_update.sh` references it directly (`Using release URL provided by Hyper Utility`), showing that `hyper-utility` invokes `hyper_auto_update.sh` and can inject environment variables such as `HYPER_PANEL_VERSION` and `HYPER_PANEL_DOWNLOAD_URL`.

### 2.2 Release Metadata & Channel Files
| File | Purpose | Observed Content / Behavior |
| :--- | :--- | :--- |
| `hyper_version.json` | Current installed version & channel metadata | `{"version": "v2.1.1", "release_channel": "stable", "download_url": "https://storage.decentralizedgen.com/DGEN_LICENSE/7c4efcdc-986e-4e85-9b07-328d6ad6db52/default/c5b68f08-4721-4972-a91b-f732b13bc7bc-Hyper.zip"}` |
| `.hyper_release_channel` | Persisted release channel (`0644`, `www-data:www-data`) | `stable` (supports `stable` or `beta`) |
| `hyper_auto_update.log` | Main updater execution log | Timestamped log of PHP setup, backups, extraction, migrations, supervisor |
| `hyper_auto_update.d/` | Per-command diagnostic logs | Created by `run_and_log()` for individual command stdout/stderr |

### 2.3 DGEN License & Update API Endpoints
- **App ID:** `7c4efcdc-986e-4e85-9b07-328d6ad6db52`
- **Update Check API:** `https://license.dgenx.net/api/v1/update-check?app_id=<APP_ID>&file_slug=<SLUG>`
  - `default`: Stable Hyper panel archive (`Hyperv2.zip`)
  - `game-panel-beta`: Beta Hyper panel archive (`Hyper.zip`)
  - `game-auto-update`: Latest `hyper_auto_update.sh` script (used by `hyper_fetch.sh`)
  - `ioncube-key`: `Hyper-lic.zip` containing `hyperv2-release.key` and optional `hyperv2-ioncube.json`
- **Beta Version Metadata:** `https://hyper-r2.dgenx.net/hyperv2/beta/version.json` (polled by `hyper_watcher.sh` when channel is `beta`).

### 2.4 `hyper_fetch.sh`
- **Requires root (`EUID=0`).**
- Flags: `--stable`, `--beta`, `--channel <stable|beta>`.
- Resolves channel from CLI flag -> `.hyper_release_channel` -> `hyper_version.json` -> default `stable`, and persists `.hyper_release_channel`.
- Queries `license.dgenx.net` with `file_slug=game-auto-update`, downloads the latest `hyper_auto_update.sh` via `curl` (fallback `wget`), sets `0755` and `www-data:www-data`.

### 2.5 `hyper_auto_update.sh` (1,740 lines)
- **Requires root (`EUID=0`).**
- **CLI Flags:** `-p|--panel-path`, `-d|--debug`, `--local`, `--local-zip <PATH>`, `--skip-system`, `--diagnostic`, `--stable`, `--beta`, `--channel <stable|beta>`.
- **Execution Pipeline (`main()`):**
  1. `ensure_php84`: Installs PHP 8.4 + `cli`, `fpm`, `bcmath`, `curl`, `gd`, `mbstring`, `mysql`, `opcache`, `xml`, `zip` (Debian/Ubuntu via Sury/Ondrej PPA); installs `ioncube_loader_lin_8.4.so` and writes `/etc/php/8.4/{cli,fpm}/conf.d/00-ioncube.ini` with `opcache.jit=0` and `opcache.jit_buffer_size=0`; rewrites Nginx `fastcgi_pass` to `unix:/run/php/php8.4-fpm.sock` and reloads Nginx/PHP-FPM.
  2. `backup_hyperv2` & `backup_panel` & `manage_backups_auto`: Dumps full MySQL DB via `mysqldump`, archives `DGEN/`, `public/DGEN/`, `public/assets/hyper*` into `hyperv2_backup_<TS>.tar.gz`, archives full panel (excluding `vendor`, `node_modules`, `storage/logs`, `storage/framework/cache`) into `pterodactyl_backup_<TS>.tar.gz`, pruning to `MAX_BACKUPS=5`.
  3. `remove_old_assets`: Clears `*.js`, `*.json`, `*.js.map`, `*.gz`, `*.br` in `public/assets`.
  4. `download_and_extract`: Backs up `config/addons.php`, enables maintenance mode (`php artisan down --retry=3`), deletes `app/`, unzips release archive, restores `config/addons.php` if missing.
  5. `remove_selfhost_horizon_artifacts`: Removes `config/horizon.php` and `bootstrap/cache/{config,packages,services}.php`.
  6. `install_ioncube_runtime_key`: Downloads `Hyper-lic.zip` (`file_slug=ioncube-key`) or uses local zip, installs `hyperv2-release.key` (and `hyperv2-ioncube.json`) into `/etc/hyperv2/ioncube/` (`0750` dir, `0640` file, group `www-data`).
  7. `install_dependencies`: Ensures `intervention/image`, `laragear/webauthn`, `laravel/socialite`, `socialiteproviders/whmcs`, `team-reflex/discord-php`, then runs `composer install --no-dev --optimize-autoloader --no-interaction`.
  8. `migrate_db`: Runs `php artisan migrate --force`, `php artisan hyperv2:migrate-legacy-settings`, and runs `NestSeeder` / `EggSeeder` (temporarily commenting out stock `Minecraft`, `Source Engine`, `Voice Servers`, `Rust` nests/eggs so only Hyper-specific eggs/nests are seeded).
  9. `clear_cache`: Runs `config:clear`, `cache:clear`, `route:clear`, `view:clear`, `config:cache`, `event:cache`, `view:cache`, `queue:restart` as `www-data`.
  10. `download_version_file`, `set_permissions`, `set_log_level` (downgrades `LOG_LEVEL=debug` to `warning` in `.env`), `bring_panel_online` (`artisan up`), `restart_php_fpm_after_encoded_update`.
  11. **System Configuration** (unless `--skip-system`):
      - `set_fetch_permissions`: Creates `/etc/sudoers.d/hyper_update` (`0440`) granting `www-data ALL=(ALL) NOPASSWD: <PANEL_PATH>/hyper_fetch.sh, <PANEL_PATH>/hyper_auto_update.sh` (enabling UI-triggered updates).
      - `fix_cron`: Strips `artisan schedule:run` from crontabs/cron.d and creates Supervisor program `pterodactyl-scheduler` (`/etc/supervisor/conf.d/pterodactyl-scheduler.conf`) running `php artisan schedule:work`.
      - `configure_supervisor`: Creates Supervisor program `pterodactyl-discord` (`/etc/supervisor/conf.d/pterodactyl-discord.conf`) running `php artisan DGEN:discord:run`.
      - `configure_queue_worker`: Disables legacy `pteroq.conf` / `pterodactyl-queue.conf` and creates `pterodactyl-worker` (`/etc/supervisor/conf.d/pterodactyl-worker.conf`) running `artisan queue:work --queue=high,standard,default,low --sleep=3 --tries=3 --timeout=90 --memory=256`.
      - `setup_logrotate`: Configures `/etc/logrotate.d/pterodactyl` for `/var/log/pterodactyl/*.log` and `storage/logs/laravel-*.log`.
      - `configure_nginx_gzip`: Injects `gzip on; gzip_static on; ...` into Pterodactyl Nginx config.

### 2.6 `hyper_watcher.sh`
- Daemon loop polling every `CHECK_INTERVAL=300s` (minimum `MIN_UPDATE_INTERVAL=3600s` between updates, guarded by `flock` on `/var/lock/hyper_update.lock`, state in `/var/lib/hyper/{last_update,last_version}`).
- Compares local `hyper_version.json` against remote version (`version_gt` using `sort -V`).
- Triggers `hyper_auto_update.sh`, then runs `wait_for_healthy` (checks `vendor/autoload.php` and `php artisan --version` for up to 120s).
- On failure, executes `do_rollback()`: moves broken directory aside, extracts newest `pterodactyl_backup_*.tar.gz`, runs `composer install`, clears/optimizes caches, and restarts `pterodactyl-discord`, `pterodactyl-scheduler`, and `nginx`.

---

## 3. Dependencies & Composer Configuration (`composer.json`)

Beyond stock Pterodactyl (`laravel/framework`, `laravel/sanctum`, `spatie/laravel-fractal`, `spatie/laravel-query-builder`, etc.), `composer.json` includes:
- **PHP Constraint:** `^8.2 || ^8.3 || ^8.4` (`config.platform.php = "8.4.0"`)
- **Added Runtime Packages:**
  - `intervention/image` (`^4.1`) — image processing (icons/media)
  - `laragear/webauthn` — WebAuthn / Passkey authentication
  - `laravel/socialite` & `socialiteproviders/whmcs` — OAuth/SSO providers (Discord, WHMCS, etc.)
  - `team-reflex/discord-php` — Discord bot runtime (`DGEN:discord:run`)
  - `laravel/horizon` (`^5.45`), `laravel/octane` (`^2.17`), `spiral/roadrunner` (`^2025.1`), `spiral/roadrunner-cli`, `spiral/roadrunner-http` (Horizon & Octane listed in `extra.laravel.dont-discover`)
- **Composer Scripts Hook:**
  - `post-install-cmd`: `@php artisan p:environment:addons:run-hooks post-install || true`

---

## 4. Database Schema & Migrations (`database/migrations/2025_*` & `2026_*`)

### 4.1 Billing, Store & Referrals
| Table / Alteration | Key Columns & Relationships |
| :--- | :--- |
| `game_category` | `id`, `title`, `description`, `image_url`, `logo_url`, `short_url` (unique), `hide`, `sort` |
| `billing_subcategories` | `id`, `category_id` -> `game_category`, `name`, `short_url` (unique), `description`, `icon`, `banner`, `order` |
| `games` | `id`, `name`, `category_id`, `subcategory_id`, `price`, `days`, `icon`, `egg_id`, `node_ids`, `cpu`, `memory`, `disk`, `swap`, `database_limit`, `backup_limit`, `allocation_limit`, `is_free`, `limit_per_user`, `auto_renew_enabled`, `is_hourly`, `split_limit`, `proxy_limit`, `stock` |
| `payments` | `id`, `payment_type`, `user_id` -> `users`, `amount`, `tax_amount`, `currency` (`USD`), `status` (`pending`), `description`, `invoice_number` (unique), `session_id` (indexed), `completed` |
| `promo_codes` | `id`, `code` (unique), `type` (`fixed`/`percent`), `discount`, `min_amount`, `uses_remaining`, `usage_count`, `expires_at`, `applicable_categories` (json), `applicable_plans` (json), `is_global`, `is_one_time_per_user` |
| `promo_code_usages` | `id`, `promo_code_id` -> `promo_codes`, `user_id` -> `users` |
| `referrals` | `id`, `user_id` -> `users`, `referred_id` -> `users`, `amount`, `type`, `custom_data` (json) |
| `users` (billing columns) | `credit` (`decimal(15,2)`), `country`, `address`, `zip_code`, `referrer_id`, `referral_balance`, `referral_code` (unique) |
| `servers` (billing columns) | `product_id` -> `games`, `expires_at`, `exp_date` (`datetime`), `auto_renew` (`boolean`) |

### 4.2 RBAC, Staff Access & Moderation
| Table / Alteration | Key Columns & Relationships |
| :--- | :--- |
| `rolex_permission_roles` | `id`, `name` (unique), `color`, `permissions` (json) |
| `users.permission_role_id` | FK -> `rolex_permission_roles.id` (`nullOnDelete`) |
| `staff_requests` | `id`, `staff_user_id`, `server_id`, `description`, `urgent`, `status` (`pending`/`accepted`/`rejected`/`auto_rejected`), `request_type` (`staff_request`/`owner_request`), `access_level` (`full`/`limited`), `permissions` (json), `expires_at` |
| `users` (suspension/ban) | `is_banned`, `ban_reason`, `suspended_until`, `suspension_reason` |
| `servers.suspended_by_account` | `boolean` tracking account-level suspension |

### 4.3 Auth, Security, Sessions & Audit
| Table / Alteration | Key Columns & Relationships |
| :--- | :--- |
| `webauthn_credentials` | WebAuthn passkey credentials (`laragear/webauthn`) |
| `user_integrations` | `id`, `user_id`, `provider`, `provider_id`, `provider_email`, `provider_name`, `provider_avatar`, `access_token`, `refresh_token`, `integrity_hash` (64-char) |
| `user_login_history` | `id`, `user_id`, `ip_address`, `user_agent`, `device_type`, `platform`, `browser`, `is_vpn`, `city`, `state`, `country`, `created_at` |
| `user_active_sessions` | `id`, `user_id`, `session_id` (unique), `login_token`, `ip_address`, `user_agent`, `device_type`, `platform`, `browser`, `is_vpn`, `city`, `state`, `country`, `is_revoked`, `last_active_at` |
| `admin_audit_logs` | `id`, `user_id`, `username`, `user_email`, `action`, `endpoint`, `ip_address`, `user_agent`, `response_status`, `api_key_id`, `api_key_identifier`, `request_type`, `details` |
| `github_source_control_accounts` | `id`, `user_id` (unique), `provider_id`, `username`, `avatar_url`, `token` |

### 4.4 Node Agent, Backups, Transfers & DDoS
| Table / Alteration | Key Columns & Relationships |
| :--- | :--- |
| `node_backup_configs` | `id`, `node_id` (unique), `enabled`, `schedule_type`, `interval_value`, `interval_unit`, `fixed_time`, `max_file_size_mb`, `retention_max_count`, `retention_max_days`, `whitelist_mode`, `storage_backends`, `default_global_backend_id`, `discord_webhook_url` |
| `node_backup_lists` | `id`, `node_id`, `server_id`, `list_type` |
| `node_backups` | `id`, `node_id`, `server_id`, `run_id` (uuid), `type`, `is_node_archive`, `status`, `size_bytes`, `storage_paths`, `checksum`, `is_deduplicated`, `error_message`, `started_at`, `completed_at` |
| `global_storage_backends` | `id`, `name`, `type`, `credentials`, `assigned_node_ids` |
| `agent_server_transfers` | `id`, `transfer_id` (uuid), `server_id`, `source_node_id`, `dest_node_id`, `old_allocation_id`, `new_allocation_id`, `old_additional_allocations`, `new_additional_allocations`, `include_native_backups`, `was_suspended`, `backup_uuids`, `status`, `phase`, `total_chunks`, `chunks_completed`, `total_bytes`, `bytes_transferred`, `total_files`, `files_completed`, `files_failed`, `source_cleaned`, `dest_verified_files`, `dest_verified_bytes`, `current_file`, `file_checksum`, `transfer_token`, `error_message` |
| `ddos_alert_events` | `id`, `attack_hash` (unique), `host`, `status`, `reason`, `peak_bps`, `peak_pps`, `started_at`, `ended_at`, `first_seen_at`, `last_seen_at`, `last_notified_at`, `raw_payload` |
| `nodes` (added columns) | `sftp_alias`, `sftp_port_alias`, `app_name`, `server_limit`, `sort` |
| `backups` (added columns) | `agent_external_path`, `is_deduplicated` |

### 4.5 Server Addons, Game Managers & Status
| Table / Alteration | Key Columns & Relationships |
| :--- | :--- |
| `server_recycle_bin` | `server_id`, `name`, `original_path`, `original_directory`, `is_file`, `size`, `modified_at`, `deleted_at`, `expires_at`, `mimetype`, `extension`, `recycle_bin_path` |
| `server_quick_access` | `server_id`, `name`, `path`, `directory`, `is_file` |
| `server_subdomains` | `server_id`, `user_id`, `subdomain`, `domain`, `allocation_id`, `allocation_ip`, `allocation_port`, `allocation_alias`, `game_type` (`minecraft_java`/`minecraft_bedrock`), `cloudflare_record`, `srv_record` |
| `subdomain_manager_whitelist` | `server_id` (unique), `subdomain_limit` |
| `server_imports` | `user_id`, `server_id`, `protocol` (`FTP`/`SFTP`), `host`, `port`, `username`, `password`, `remote_path` (+ `servers.meta`) |
| `server_splits` | `master_server_id`, `sub_server_id`, `allocated_memory`, `allocated_cpu`, `allocated_disk`, `allocated_network_allocations`, `allocated_database_limit`, `allocated_backup_limit`, `sub_server_name` (+ `servers.masterserver`) |
| `server_splitter_whitelist` | `server_id` (unique), `split_limit` |
| `reverse_proxies` | `server_id`, `allocation_id`, `domain` (unique), `ssl_type`, `ssl_certificate`, `ssl_key`, `ip_verified` |
| `reverse_proxy_whitelist` | `server_id` (unique), `proxy_limit` |
| `wipe_schedules` / `wipe_executions` / `rust_map_library` | Scheduled/recurring server wipes, execution history, Rust map URLs/seeds |
| `hyper_command_histories` | `server_id`, `user_id`, `command` |
| `servers.server_type_changer_allowed` | `boolean` per-server permission flag |
| `mods`, `mod_previews`, `mod_versions`, `mod_dependencies`, `mod_collections`, `mod_collection_members` | Arma Reforger mod cache, dependency graph, scenarios, and shared mod collections |
| `status_incidents`, `custom_monitors` | Public status page incidents & custom `http`/`tcp`/`udp` monitors |
| **Data/Egg Migrations** | `2026_01_04_065000_add_fivem_utils_variables_to_egg.php` (adds `GAME_BUILD` & `MYSQL_CONNECTION_STRING` to FiveM egg); `2026_01_25_195736_add_admin_theme_setting.php` (`settings::app:admin_theme = default`); `2026_06_02_120000_migrate_hyperv1_settings_to_hyperv2.php` (runs `HyperV2LegacySettingsMigrator`) |

---

## 5. Routes & API Endpoints Inventory

### 5.1 Public & Base Routes (`routes/base.php`)
- **Theme & Media:** `GET /theme/hyperv2` (`HyperV2ThemePublicController@show`), `GET /hyper-media/{scope}/{hash}/{file}` (`HyperV2MediaController@show`, stateless, `throttle:240,1`)
- **Public Info & Telemetry:** `GET /api/public/eggs`, `GET /status` (`PublicStatusPageController`), `GET /public/stats` (`PublicStatsController`), `GET /health` (`HealthController`), `GET /docs/{path?}`
- **Localization & Referrals:** `GET /language/available`, `PATCH /language`, `GET /referral/{code}`
- **Billing Webhooks:** `POST /api/public/litepay/webhook`, `POST /api/public/smepay/webhook` (`BillingController`)

### 5.2 Authentication, SSO & Passkeys (`routes/auth.php`)
- **Login Pre-check:** `POST /login/check-user`
- **SSO & Account Linking:** `GET /login/sso/{provider}`, `GET /login/sso/{provider}/callback`, `POST /login/sso/confirm-link`, `DELETE /account/sso/{provider}`, `GET /account/sso`, `GET /account/sso/dgen/start`, `GET /account/sso/dgen/callback`, `POST /account/sso/dgen/exchange` (`SSOLoginController`)
- **WemX SSO:** `GET /sso-wemx`, `GET /sso-wemx/{token}` (`WemxSsoController`)
- **Impersonation:** `GET /stop-impersonating` (paired with `POST /admin/users/view/{user}/impersonate`)
- **WebAuthn Passkeys:** `GET /passkey`, `POST /passkey/register/options`, `POST /passkey/register`, `DELETE /passkey/{id}`, `POST /passkey/login/options`, `POST /passkey/login` (`PasskeyController`)

### 5.3 Application API (`routes/api-application.php`)
- **License Management:** `POST /api/application/license/verify`, `GET /api/application/license/status` (`Application\LicenseController`)

### 5.4 Admin Web & Admin DGEN API (`routes/admin.php`)
- **Logs & Statistics:**
  - `/admin/audit-log` (`GET /`, `DELETE /clear` — `AuditLogController`)
  - `/admin/panel-logs` (`GET /`, `/list`, `/history`, `/stream` — `PanelLogsController`)
  - `/admin/statistics` (`GET /`, `/live-stats`, `/agent-endpoints` — `AdminStatisticsController`)
- **Users:** Session revocation (`DELETE /users/view/{user}/session/{session}`, `DELETE /users/view/{user}/sessions`), impersonation (`POST /users/view/{user}/impersonate`).
- **Servers:** Mass actions & transfers (`POST /servers/mass/{action,transfer}`), enhanced transfer workflow (`force-clear`, `progress`, `verify-dest`, `confirm-delete-source`, `cancel-confirmation`, `resync`, `force-transfer`).
- **Nodes (Wings Agent & Extensions):**
  - Reordering & mass controls: `POST /nodes/reorder`, `POST /nodes/mass/{app-name,wings-control}`
  - Wings Stats & Service: `/nodes/view/{node}/wings-stats/*`, `/wings-agent/{ticket,version,update}`, `/wings-daemon/{version,update}`, `/wings-service/{status,control}`, `/system/reboot`, `/motd/{config,status}`
  - Radar Security: `/nodes/view/{node}/radar/{status,findings,network,processes,scan,scan-all,file-action,baseline,lock/apply,lock/release}` (`RadarController`)
  - Firewall: `/nodes/view/{node}/firewall/{rules,chains,rule/add,rule/delete,flush,port/{port},port/{port}/block,port/{port}/allow}`
  - Logs: `/nodes/view/{node}/logs/{list,history,stream}`
  - Automated Node Backups: `/nodes/view/{node}/backups/{config,trigger,restore,restore-status,test-backend,delete,history,history-by-run,run/{runId},progress,status,stats,list,list/add,list/remove,available-servers,check-runs,run/{runId},entry/{backupId}}`, `/transfer/test` (`NodeBackupController`)
- **Global Storage Backends:** `/admin/api/global-storage-backends` (CRUD, `test`, `{id}/test-secure`, `assign-node`, `unassign-node`, `set-default-for-node`, `clear-default-for-node` — `GlobalStorageBackendController`)
- **Nests:** Remote egg import (`GET /nests/egg/remote`, `POST /nests/egg/remote/import` — `EggRemoteController`)
- **DGEN Admin API (`/admin/api/DGEN`):**
  - Roles & Members: `/roles`, `/permissions`, `/members`, `/members/{user}/{assign,unassign}` (`PermissionRoleController`)
  - Billing Catalog: `/billing/{categories,subcategories,games}` (`AdminBillingController`), `/billing/promocodes` (`PromoCodeController`)

### 5.5 Client API (`routes/api-client.php`)
- **Global / Account:**
  - `GET /api/client/public/node-status` (unauthenticated)
  - `PUT /api/client/account/info`, `/account/login-activity` (`GET /`, `POST /revoke/{sessionId}`)
  - `/api/client/discord-verification` (`GET /`, `POST /refresh`, `GET /account`, `POST /account/refresh`)
  - `/api/client/pwa/{manifest.json,sw-config.js}` (`PwaController`)
- **Theme & Addons Configuration (guarded by `EnforceHyperV2PanelAccess`):**
  - `/theme/hyperv2` (`GET/PUT /`, `/media` CRUD, `/version`, `POST /update`, `/update/status`, `/sidebar`, `/sso/{exchange,info,disconnect}`)
  - `/addons` (`GET/PUT /`, `/defaults`, `/export-raw`, `/check-server-availability`)
  - `/addons/subdomain-manager/{test-connection,fetch-domains,fetch-all-subdomains,subdomains/{id}}`
  - `/addons/custom-mod-manager/mods` (CRUD)
  - `/addons/discord-bot/{stats,sync,bot-status,restart}`
  - `/addons/wings/check-status`
  - `GET /admin/addons/server-type-changer/all-nests-eggs` & `GET /admin/users/search`
- **Global Addon Endpoints:**
  - `/addons/server-importer/{test-connection,imports}`
  - `/addons/upload-from-url/query`
  - `/addons/github-source-control/{account,repositories}`
  - `/addons/node-status` & `/addons/node-status/monitors` (CRUD)
  - `/addons/login-activity`
  - `POST /addons/DGEN/server-stats` (batch)
  - `/addons/billing`: `balance`, `top-up`, `verify`, `transactions`, `admin/{stats,transactions,users-with-credits,referrals}`, `store/{categories,nodes,categories/{shortUrl}}`, `order/{create,renew/{serverUuid}}`, `services/{...}/{auto-renew,cancel,reactivate}`, `promocodes/validate`, `discount`, `referral/{,code,withdraw}`
  - `/addons/ddos-alert/{summary,attacks,charts,sync-now}`
  - `/addons/staff-request/{requests,requests/count,owner-requests,auto-reject,servers,my-servers}`
  - `/addons/server-splitter/{whitelist,legacy-splits,users,hook}`
  - `/addons/server-type-changer/whitelist`
  - `/addons/reverse-proxy/{whitelist,search}`
  - `/addons/fastdl-nginx/{setup,remove,status}`
- **Per-Server Endpoints (`/api/client/servers/{server}/...`, guarded by `EnsureDiscordMembership`):**
  - **Minecraft:** `/minecraft/player-count`, `/configuration`, `/icon`, `/motd`, `/properties`, `/config`, `/files`, `/yaml`, `/debug-scan`; `/version-changer/*`; `/plugin-installer/*` (+ `/cache/*`); `/mod-installer/*` (+ `/cache/*`); `/modpack-installer/*` (+ `/cache/*`, `/restore`); `/world-manager/*` (+ `/cache/*`, `/level-name`, `/inspect`); `/bedrock-addon-installer/*` (+ `/cache/*`); `/bedrock-version-changer/*`; `/player-manager/*` & `/players/*` & `/players/java/*` (RCON/NBT/server rules); `/minecraft/votifier-tester/test`.
  - **Ark:** `/ark/mod-installer/*` (+ `/cache/*`).
  - **Hytale:** `/hytale/mod-installer/*`, `/hytale/world-manager/*` (+ `/cache/*`).
  - **FiveM:** `/fivem-utils/{components,cache,build,txadmin,txadmin-port,database,artifact}`.
  - **Arma Reforger:** `/arma-reforger/mod-manager/*` (search, install, uninstall, dependencies, batch-details, diagnose, webhook-settings, collections, members, reorder, send-to-discord, addons-size), `/arma-reforger/config-editor/*`, `/arma-reforger/admin-tools/*` (priority-queue, stats, scoreboard, webhook-config).
  - **Enhanced Files & Backups:** `/files/recent-edits`, `/files/{search,replace,folder-size,folder-size-batch}` (`WingsAddonController`), `/files/recycle/*`, `/files/subdomain-manager/*`, `/files/addons/auto-suspend/expiry`, `/files/quick-access/*`, `/backups/auto/*`, `/backups/{backup}/force-fail`, `/schedules/{schedule}/export`.
  - **Server Addons:** `/addons/custom-mod-manager/*`, `/addons/github-source-control/{status,branches,commits,diff,clone,fetch,pull,push,stage,unstage,discard,commit}`, `/addons/server-time-changer/{status,set}`, `/addons/staff-request/*`, `/addons/server-importer/*`, `/addons/server-type-changer/*`, `/addons/upload-from-url/upload`, `/addons/server-splitter/splits/*`, `/config-editor/*`, `/addons/startup-presets/*`, `/addons/schedule-presets/*`, `/addons/server-wiper/*`, `/addons/reverse-proxy/*`, `/addons/wings-agent/ticket`, `/addons/network-statistics/*`, `/addons/firewall-manager/*`, `/DGEN/command-history`, `/addons/DGEN/fastdl/*`, `/databases/{db}/{clear,import,export,download,import-remote}`.

---

## 6. Backend `app/` Components Inventory (IonCube-Protected)

- **Console Commands (`app/Console/Commands/`):**
  - `HyperV2MigrateLegacySettingsCommand` (`hyperv2:migrate-legacy-settings`)
  - `Environment\Addons\RunHooksCommand` (`p:environment:addons:run-hooks`)
  - `DGEN\`: `RunDiscordBot` (`DGEN:discord:run`), `SyncDiscordRoles`, `CheckNodeStatusCommand`, `SyncServerStatsCommand`, `SyncServerSplitsCommand`, `SyncDdosAlertsCommand`, `TestDdosWebhookCommand`, `SeedDdosDemoCommand`, `ArmaReforgerWebhookLogCommand`, `Billing\AutoRenewalCommand`, `Billing\CleanupPendingPaymentsCommand`
  - `Maintenance\CleanRecycleBinCommand`, `Server\AutoRejectExpiredStaffRequestsCommand`, `Server\AutoSuspendCommand`, `Server\BulkPowerActionCommand`, `Server\CleanupOrphanedSubdomainsCommand`, `CheckScheduledWipes`, `ProcessScheduledWipes`
- **Middleware (`app/Http/Middleware/`):** `EnforceHyperV2PanelAccess`, `HyperV2LicenseGate`, `HyperV2SecurityMonitor`, `Api\Client\Server\EnsureDiscordMembership`
- **Jobs & Listeners:** `HyperV2UpdateJob`, `SendHyperV2SecurityAlert`, `TrackAutomatedNodeBackupRestore`, `DGEN\CalculateRecycleBinFolderSizes`, `DGEN\DiagnoseArmaReforgerBadModJob`, `DGEN\EggSwappingInstallationJob`, `DGEN\StartCustomModManagerInstallJob`, `ArmaReforgerWebhookListener`, `HyperV2SecurityLogListener`
- **Core Services (`app/Services/`):**
  - HyperV2 Core: `AddonConfigService`, `HyperV2AddonDefaultsService`, `HyperV2DataSanitizerService`, `HyperV2IntegrityService`, `HyperV2LegacySettingsMigrator`, `HyperV2LicenseService`, `HyperV2MediaService`, `HyperV2PublicAuthSettingsService`, `HyperV2RequiredUpdateService`, `HyperV2SecurityAlertService`, `HyperV2ValidationRules`
  - DGEN & Addons: `DGEN\WingsAgentService`, `DGEN\WingsAgentEndpointResolver`, `DGEN\WingsNodeDaemonTokenService`, `DGEN\DiscordBotService`, `DGEN\PermissionRegistryService`, `DGEN\NodeStatusService`, `DGEN\DdosAlertService`, `DGEN\AutoSuspendService`, `DGEN\CommandHistoryService`, `DGEN\FastDLService`, `DGEN\FastDLNginxService`, `DGEN\FiveMUtilsService`, `DGEN\MinecraftPlayerManagerService`, `DGEN\Helpers\{NbtParser,NbtWriter}`, `DGEN\Billing\{BillingService,OrderService,PaymentGatewayService,StoreService}`, `ArmaReforger\{ArmaReforgerService,ArmaReforgerWingsAgentService}`, `ReverseProxy\{NginxConfigService,ReverseProxyService,SslService}`, `ServerImporter\TestConnectionService`, `SubdomainManager\CloudflareService`, `MinecraftPlayerCountService`, `MinecraftVotifierTesterService`, `ServerSplitterService`, `ServerWiperService`
- **Models & Observers:** `AdminAuditLog`, `AuditLog`, `GithubSourceControlAccount`, `GlobalStorageBackend`, `HyperCommandHistory`, `NodeBackup`, `NodeBackupConfig`, `NodeBackupList`, `ReverseProxy`, `ServerRecycleBin`, `ServerSubdomain`, `StaffRequest`, `DGEN\{DdosAlertEvent,Game,GameCategory,Payment,PermissionRole,ReverseProxyWhitelist,ServerSplitterWhitelist,Subcategory,SubdomainManagerWhitelist}`; Observers: `ReverseProxyLimitObserver`, `ServerSplitterLimitObserver`, `ServerSplitterObserver`, `StockObserver`, `SubdomainManagerLimitObserver`, `UserIntegrationObserver`.

---

## 7. Configuration, Pterodactyl Hooks & phpMyAdmin Integration

### 7.1 Configuration Files (`config/`)
- `config/addons.php`: `hooks_enabled` (`ADDONS_HOOKS_ENABLED`, default `false`) — controls execution of `addons/<name>/hooks/<event>` via `p:environment:addons:run-hooks`.
- `config/pterodactyl.php`:
  - `wings_agent`: `WINGS_AGENT_VERIFY_TLS` (default `false`), `WINGS_AGENT_PORT`
  - `hyper_update`: `HYPER_UPDATE_PANEL_PATH`, `HYPER_UPDATE_USE_LOCAL`, `HYPER_UPDATE_LOCAL_ZIP`, `HYPER_UPDATE_SKIP_FETCH`, `HYPER_UPDATE_SKIP_SYSTEM`, `HYPER_UPDATE_TEST_MODE`, `HYPER_UPDATE_TEST_REMOTE_VERSION` (`99.0.0`)
  - `reverse_proxy.ip`: `REVERSE_PROXY_IP`
- `config/services.php`: `curseforge.key` (`CURSEFORGE_API_KEY`), `github.token` (`GITHUB_TOKEN`), `dgen_cloud.{app_id,public_key}`, `cloudflare.{api_token,zone_id}`, `redis_peers` (`REDIS_SENTINEL_{1,2,3}`).
- `config/egg_features/eula.php`: Empty array stub for egg EULA feature configuration.

### 7.2 Blade View Integration (`resources/views/`)
- `resources/views/templates/wrapper.blade.php`: Reads `settings::app:theme:hyperv2` and `settings::app:addons:hyperv2` from `SettingsRepository`, injects PWA meta tags (`hyper-pwa-manifest`), OpenGraph/meta tags, theme colors, and caches `toVueObject()` with `permissionRole` loaded.
- `resources/views/layouts/admin.blade.php`: Supports `settings::app:admin_theme` (`default` vs `hyperv2`, loading `/assets/css/hyper.css` and `themes/pterodactyl/css/admin-hyper.css`), injects `--hyper-*` CSS custom properties, and adds Admin sidebar items for **Statistics** (`admin.statistics`), **Audit Log** (`admin.audit-log`), and **Panel Logs** (`admin.panel-logs`).
- `resources/views/admin/settings/index.blade.php`: Exposes the **Admin Theme** selector (`app:admin_theme`).
- `resources/views/vendor/notifications/hyper.blade.php`: Custom Hyper notification email template.

### 7.3 phpMyAdmin Auto-Login (`phpmyadmin_setup/`)
- `phpmyadmin_setup/pma-login.php` & `phpmyadmin_setup/README.md`:
  - Designed to be copied to `/var/www/phpmyadmin/pma-login.php` with `auth_type = 'signon'`, `SignonSession = 'PMA_signon_session'`.
  - Accepts `username`, `password`, `server`, `port`, and `db` query parameters, populates `$_SESSION['PMA_single_signon_*']`, and redirects to `./index.php`.
  - Configured in Admin Panel -> Theme Settings -> Database Manager Configuration using:  
    `https://<YOUR_DOMAIN>/pma-login.php?server={host}&port={port}&username={username}&password={password}&db={database}`
