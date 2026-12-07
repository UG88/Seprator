# Seprator — Installation, Compatibility & Migration Guide

> **Project:** Seprator (`v1.0.0`)  
> **Author:** UNTILGAMER (UG88)  
> **Applies To:** Pterodactyl v1 (`1.11.x`–`1.14.x`), Pterodactyl v2, and Pelican Panel  
> **Related Docs:** [01-hyper-backend-analysis.md](file:///G:/Seprator/docs/01-hyper-backend-analysis.md), [03-seprator-architecture.md](file:///G:/Seprator/docs/03-seprator-architecture.md)

---

## 1. Seprator CLI Installation (Replacing `hyper-utility`)

Legacy DGEN/Hyper deployments relied on downloading an opaque binary (`hyper-utility`) and chaining root bash scripts (`hyper_fetch.sh`, `hyper_auto_update.sh`, `hyper_watcher.sh`) with IonCube Loader and `opcache.jit=0`.

Seprator replaces the entire toolchain with a single static Rust binary: **`seprator`**.

### 1.1 Installing `seprator` & `sepratord` on Linux

**Option A — Prebuilt Static Release (Verified with SHA-256):**
```bash
# Download release & checksum (replace <ARCH> with x86_64 or aarch64)
curl -fsSLO https://github.com/UNTILGAMER/Seprator/releases/download/v1.0.0/seprator-linux-<ARCH>.tar.gz
curl -fsSLO https://github.com/UNTILGAMER/Seprator/releases/download/v1.0.0/seprator-linux-<ARCH>.tar.gz.sha256

# Verify integrity before extracting
sha256sum -c seprator-linux-<ARCH>.tar.gz.sha256

# Install binaries
tar -xzf seprator-linux-<ARCH>.tar.gz
sudo install -m 0755 seprator /usr/local/bin/seprator
sudo install -m 0755 sepratord /usr/local/bin/sepratord
```

**Option B — Building from Source:**
```bash
git clone https://github.com/UNTILGAMER/Seprator.git
cd Seprator
cargo build --release -p seprator-cli -p seprator-server
sudo install -m 0755 target/release/seprator /usr/local/bin/seprator
sudo install -m 0755 target/release/sepratord /usr/local/bin/sepratord

# Build frontend assets
cd frontend && pnpm install && pnpm build
```

### 1.2 Pre-Flight Diagnostics
Run `seprator doctor` against your panel root before making any changes:
```bash
sudo seprator doctor --panel-path /var/www/pterodactyl
```
`doctor` checks:
- Detected panel target (`Pterodactyl v1`, `Pterodactyl v2`, or `Pelican`)
- PHP version & extensions, database reachability, and Nginx/systemd presence
- Write permissions and existing theme/extension hooks

---

## 2. Pterodactyl v1 vs. v2 / Pelican Installation & Compatibility

Seprator's `seprator-compat` layer automatically adapts to the detected panel version:

```bash
sudo seprator install --panel-path /var/www/pterodactyl
```

### 2.1 Pterodactyl v1 (`1.11.x`–`1.14.x`)
- **How it integrates:**
  - Inserts idempotent Blade hooks in `resources/views/templates/wrapper.blade.php` and `resources/views/layouts/admin.blade.php` to load `--seprator-*` CSS variables and Vite-built SPA assets.
  - Emits `SepratorServiceProvider` and `routes/seprator.php` to bridge client/admin API calls to `sepratord`.
  - Applies `admin-seprator.css` variable mapping over AdminLTE so the Admin panel matches your Client theme.
- **Note on upgrades:** When upgrading stock Pterodactyl v1 files, re-run `sudo seprator install --panel-path /var/www/pterodactyl` to re-verify Blade hooks.

### 2.2 Pterodactyl v2 & Pelican
- **How it integrates:**
  - Generates a non-destructive native theme package at `themes/seprator/` (`theme.json`, `tokens.css`, `assets/`), mapping `--seprator-*` variables onto v2 design tokens (`--background`, `--card`, `--primary`, `--radius`).
  - Generates a native Extension SDK package at `extensions/seprator/` (`composer.json`, `package.json`, `src/Backend/`, `src/Frontend/`).
  - Normalizes Application API calls (using `egg`/`tag` routes on v2 instead of legacy v1 `nest` routes).
- **Activating the v2 theme:**
  ```bash
  cd /var/www/pterodactyl
  php artisan p:theme:apply seprator
  ```

### 2.3 Atomic Updates & Rollbacks
```bash
# Check and apply a signed update (creates an atomic backup, keeping up to 5)
sudo seprator update --panel-path /var/www/pterodactyl --channel stable

# Roll back immediately to the latest verified backup
sudo seprator rollback --panel-path /var/www/pterodactyl

# Optional background watcher daemon (replaces hyper_watcher.sh)
sudo seprator watch --panel-path /var/www/pterodactyl
```

---

## 3. Nginx & `sepratord` Systemd Service Configuration

### 3.1 `sepratord` Systemd Unit (`/etc/systemd/system/sepratord.service`)
Create a dedicated, unprivileged service user (or run alongside `www-data`) and enable `sepratord`:

```ini
[Unit]
Description=Seprator Engine & Telemetry Sidecar (UNTILGAMER UG88)
After=network-online.target mysql.service mariadb.service
Wants=network-online.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/pterodactyl
Environment=SEPRATOR_BIND=127.0.0.1:8443
Environment=SEPRATOR_PANEL_PATH=/var/www/pterodactyl
Environment=RUST_LOG=info,seprator_server=info
ExecStart=/usr/local/bin/sepratord
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/www/pterodactyl/storage /var/www/pterodactyl/public

[Install]
WantedBy=multi-user.target
```

Enable and start the daemon:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now sepratord
curl -fsS http://127.0.0.1:8443/health
```

### 3.2 Nginx Reverse Proxy Configuration
Add the following `location` blocks inside your Pterodactyl `server { ... }` block (`/etc/nginx/sites-available/pterodactyl.conf`):

```nginx
# Seprator API & SSE Telemetry Stream
location /api/seprator/ {
    proxy_pass http://127.0.0.1:8443;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Required for SSE (/api/seprator/telemetry/stream) and WebSockets
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
}

# Seprator Immutable Media Assets
location /seprator-media/ {
    proxy_pass http://127.0.0.1:8443;
    proxy_set_header Host $host;
    expires 30d;
    add_header Cache-Control "public, immutable";
}

# Pre-compressed Vite Frontend Assets
location /assets/seprator/ {
    gzip_static on;
    expires 1y;
    add_header Cache-Control "public, immutable";
}
```

Test and reload Nginx:
```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 4. Safely Migrating from a dgen/Hyper Backup to Seprator v1.0.0

> [!CAUTION]
> Never run Seprator directly on top of an IonCube-encoded `app/` directory without restoring clean stock Pterodactyl PHP files first. Seprator is 100% clean-room and does **not** use IonCube.

### Step 1: Full Backup (Database + Files)
```bash
TS=$(date +%Y%m%d_%H%M%S)
mysqldump -u root -p panel > /root/panel_pre_seprator_${TS}.sql
tar -czf /root/pterodactyl_pre_seprator_${TS}.tar.gz -C /var/www pterodactyl
```

### Step 2: Stop DGEN/Hyper Background Services & Remove Sudoers/IonCube Hacks
```bash
sudo supervisorctl stop pterodactyl-discord pterodactyl-scheduler pterodactyl-worker || true
sudo rm -f /etc/sudoers.d/hyper_update
sudo rm -f /etc/php/8.4/cli/conf.d/00-ioncube.ini /etc/php/8.4/fpm/conf.d/00-ioncube.ini
sudo systemctl restart php8.4-fpm || true
```
*(Without IonCube, you can re-enable PHP OPcache JIT in `php.ini` for faster Laravel responses.)*

### Step 3: Restore Clean Stock Pterodactyl Core (`app/`, `routes/`, `resources/views/`)
1. Extract a clean stock Pterodactyl release matching your panel version (e.g., `v1.11.x`/`1.14.x` or `v2.x`) into a staging directory, preserving your existing `.env` and `storage/`.
2. Replace the IonCube-encoded `app/` directory and DGEN-modified `routes/` with clean stock files, then run:
   ```bash
   cd /var/www/pterodactyl
   composer install --no-dev --optimize-autoloader --no-interaction
   php artisan config:clear && php artisan route:clear && php artisan view:clear
   ```

### Step 4: Preserve & Export Existing Theme Preferences (Optional)
Before dropping old `DGEN` assets, export your current color palette and branding values from the `settings` table (`settings::app:theme:hyperv2`) so you can re-enter or map `--hyper-*` hex values into `--seprator-*` tokens via `seprator theme apply` or the Visual Theme Editor.

### Step 5: Install & Verify Seprator v1.0.0
```bash
sudo seprator doctor --panel-path /var/www/pterodactyl
sudo seprator install --panel-path /var/www/pterodactyl
sudo systemctl enable --now sepratord
sudo nginx -t && sudo systemctl reload nginx
```

### Step 6: Post-Migration Smoke Check
1. `curl -fsS http://127.0.0.1:8443/health` returns `Seprator v1.0.0` (`UNTILGAMER (UG88)`).
2. `https://<your-panel>/` loads with `--seprator-*` CSS variables and zero console/network errors.
3. Server console WebSocket, File Manager, and Admin panel load cleanly.
