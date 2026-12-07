use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::{write_file_ensuring_parent, CompatError, SEPRATOR_AUTHOR, SEPRATOR_VERSION};

const BLADE_START_MARKER: &str = "{{-- SEPRATOR:START --}}";
const BLADE_END_MARKER: &str = "{{-- SEPRATOR:END --}}";
const BODY_START_MARKER: &str = "{{-- SEPRATOR:BODY_START --}}";
const BODY_END_MARKER: &str = "{{-- SEPRATOR:BODY_END --}}";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct V1InstallOptions {
    pub sepratord_url: String,
}

impl Default for V1InstallOptions {
    fn default() -> Self {
        Self {
            sepratord_url: "http://127.0.0.1:8443".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct V1ApplyReport {
    pub updated_views: Vec<PathBuf>,
    pub generated_files: Vec<PathBuf>,
}

/// Applies the Pterodactyl v1 adapter:
/// 1. Idempotent Blade hooks in `wrapper.blade.php` and `admin.blade.php` (if present).
/// 2. `app/Providers/SepratorServiceProvider.php` and `routes/seprator.php`.
/// 3. `public/assets/seprator/admin-seprator.css` AdminLTE `--seprator-*` variable mapper.
pub fn apply_v1(
    panel_root: &Path,
    options: &V1InstallOptions,
) -> Result<V1ApplyReport, CompatError> {
    let mut updated_views = Vec::new();
    let mut generated_files = Vec::new();

    let wrapper_path = panel_root.join("resources/views/templates/wrapper.blade.php");
    if wrapper_path.is_file() {
        let snippet = render_wrapper_hook(options);
        inject_blade_block(&wrapper_path, &snippet, &["</head>", "@yield('scripts')"])?;
        inject_wrapper_body_hook(&wrapper_path)?;
        updated_views.push(wrapper_path);
    }

    let admin_blade_path = panel_root.join("resources/views/layouts/admin.blade.php");
    if admin_blade_path.is_file() {
        let snippet = render_admin_hook();
        inject_blade_block(&admin_blade_path, &snippet, &["</head>", "@show"])?;
        updated_views.push(admin_blade_path);
    }

    let provider_path = panel_root.join("app/Providers/SepratorServiceProvider.php");
    write_file_ensuring_parent(&provider_path, &render_service_provider(options))?;
    generated_files.push(provider_path);

    let config_app_path = panel_root.join("config/app.php");
    if config_app_path.is_file() {
        register_provider_in_config_app(&config_app_path)?;
    }

    let routes_path = panel_root.join("routes/seprator.php");
    write_file_ensuring_parent(&routes_path, &render_routes_php())?;
    generated_files.push(routes_path);

    let admin_css_path = panel_root.join("public/assets/seprator/admin-seprator.css");
    write_file_ensuring_parent(&admin_css_path, &render_admin_css())?;
    generated_files.push(admin_css_path);

    Ok(V1ApplyReport {
        updated_views,
        generated_files,
    })
}

fn inject_blade_block(
    path: &Path,
    block_body: &str,
    anchors: &[&str],
) -> Result<(), CompatError> {
    let content = fs::read_to_string(path).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })?;

    let wrapped = format!("{BLADE_START_MARKER}\n{block_body}\n{BLADE_END_MARKER}");
    let updated = if let (Some(start), Some(end)) = (
        content.find(BLADE_START_MARKER),
        content.find(BLADE_END_MARKER),
    ) {
        if end >= start {
            let after_end = end + BLADE_END_MARKER.len();
            format!("{}{wrapped}{}", &content[..start], &content[after_end..])
        } else {
            format!("{content}\n{wrapped}\n")
        }
    } else if let Some(pos) = anchors.iter().find_map(|a| content.find(a)) {
        format!("{}{wrapped}\n{}", &content[..pos], &content[pos..])
    } else {
        format!("{content}\n{wrapped}\n")
    };

    fs::write(path, updated).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })
}

fn render_wrapper_hook(options: &V1InstallOptions) -> String {
    format!(
        r#"@php
    $sepratorClientTheme = 'seprator';
    $sepratorSettingsPath = base_path('seprator-panel-settings.json');
    $sepratorRawSettings = is_file($sepratorSettingsPath) ? @file_get_contents($sepratorSettingsPath) : false;
    if ($sepratorRawSettings === false) {{
        try {{
            $ctx = stream_context_create(['http' => ['timeout' => 0.5]]);
            $sepratorRawSettings = @file_get_contents('{daemon}/api/seprator/panel-settings', false, $ctx);
        }} catch (\Throwable $e) {{}}
    }}
    if ($sepratorRawSettings) {{
        $parsed = json_decode($sepratorRawSettings, true);
        if (!empty($parsed['client_theme'])) {{
            $sepratorClientTheme = $parsed['client_theme'];
        }}
    }}
    $sepratorCssFiles = glob(public_path('seprator-app/assets/index-*.css')) ?: [];
    $sepratorJsFiles = glob(public_path('seprator-app/assets/index-*.js')) ?: [];
    $sepratorIsClientRoute = !request()->is('admin*');
    $useSepratorRoot = (Auth::check() || request()->is('auth/*')) && $sepratorIsClientRoute && $sepratorClientTheme === 'seprator' && !empty($sepratorJsFiles);
@endphp
<link rel="icon" type="image/svg+xml" href="/seprator-media/seprator-favicon.svg">
<link rel="manifest" href="/manifest.json">
<script>
(function () {{
    document.querySelectorAll('head link[rel*="icon"]').forEach(function (el) {{
        el.href = '/seprator-media/seprator-favicon.svg';
    }});
}})();
window.SepratorConfig = {{
    brand: "Seprator",
    author: "{SEPRATOR_AUTHOR}",
    version: "{SEPRATOR_VERSION}",
    daemonUrl: "{daemon}"
}};
</script>
@if(!empty($useSepratorRoot))
    <script>window.__SEPRATOR_ASSET_BASE__ = '/seprator-app/';</script>
    @foreach($sepratorCssFiles as $cssFile)
        <link rel="stylesheet" href="/seprator-app/assets/{{{{ basename($cssFile) }}}}">
    @endforeach
    <link rel="stylesheet" href="/api/seprator/theme.css">
@else
    <link rel="stylesheet" href="/api/seprator/client.css">
    <script defer src="/api/seprator/client.js"></script>
@endif"#,
        daemon = options.sepratord_url
    )
}

fn inject_wrapper_body_hook(path: &Path) -> Result<(), CompatError> {
    let content = fs::read_to_string(path).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })?;

    if content.contains(BODY_START_MARKER) {
        return Ok(());
    }

    let Some(body_open) = content.find("<body") else {
        return Ok(());
    };
    let Some(body_open_end_rel) = content[body_open..].find('>') else {
        return Ok(());
    };
    let inner_start = body_open + body_open_end_rel + 1;
    let Some(body_close) = content[inner_start..].rfind("</body>") else {
        return Ok(());
    };
    let inner_end = inner_start + body_close;
    let stock_inner = content[inner_start..inner_end].trim();

    let wrapped = format!(
        "\n{BODY_START_MARKER}\n@if(!empty($useSepratorRoot))\n    <div id=\"root\"></div>\n    <script type=\"module\" src=\"/seprator-app/assets/{{{{ basename($sepratorJsFiles[0]) }}}}\"></script>\n@else\n{stock_inner}\n@endif\n{BODY_END_MARKER}\n"
    );
    let updated = format!("{}{wrapped}{}", &content[..inner_start], &content[inner_end..]);
    fs::write(path, updated).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })
}

fn render_admin_hook() -> String {
    r#"@php
    $sepratorAdminTheme = 'seprator';
    $sepratorAdminSettingsPath = base_path('seprator-panel-settings.json');
    $sepratorAdminRaw = is_file($sepratorAdminSettingsPath) ? @file_get_contents($sepratorAdminSettingsPath) : false;
    if ($sepratorAdminRaw) {
        $parsedAdmin = json_decode($sepratorAdminRaw, true);
        if (!empty($parsedAdmin['admin_theme'])) {
            $sepratorAdminTheme = $parsedAdmin['admin_theme'];
        }
    }
@endphp
<link rel="icon" type="image/svg+xml" href="/seprator-media/seprator-favicon.svg">
@if($sepratorAdminTheme === 'seprator')
<link rel="stylesheet" href="/api/seprator/admin.css">
@endif
<script>
(function () {
    document.querySelectorAll('head link[rel*="icon"]').forEach(function (el) {
        el.href = '/seprator-media/seprator-favicon.svg';
    });
    var blocked = window.location.search.indexOf('studio_preview=1') !== -1 || window.self !== window.top;
    if (!blocked) return;
    document.addEventListener('DOMContentLoaded', function () {
        document.body.innerHTML = '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0f17;color:#e2e8f0;font-family:system-ui,sans-serif;padding:24px;text-align:center;">'
            + '<div style="max-width:460px;padding:28px;border-radius:14px;background:rgba(17,24,39,0.92);border:1px solid rgba(239,68,68,0.45);">'
            + '<h2 style="margin:0 0 10px;font-size:18px;color:#f87171;">Preview Blocked</h2>'
            + '<p style="margin:0;font-size:14px;color:#94a3b8;line-height:1.5;">Preview Blocked — Pterodactyl Admin Panel cannot be opened inside Seprator Studio mode.</p>'
            + '</div></div>';
    });
})();
</script>
@if(request()->is('admin/settings*'))
<script>
document.addEventListener('DOMContentLoaded', function () {
    if (document.getElementById('seprator-admin-settings-box')) return;
    var content = document.querySelector('.content-wrapper > section.content') || document.querySelector('section.content') || document.querySelector('.content');
    if (!content) return;
    var row = document.createElement('div');
    row.className = 'row';
    row.id = 'seprator-admin-settings-box';
    row.innerHTML = '<div class="col-xs-12">'
        + '<div class="box box-primary">'
        + '<div class="box-header with-border"><h3 class="box-title">Seprator Theme Settings</h3></div>'
        + '<div class="box-body">'
        + '<div class="row">'
        + '<div class="form-group col-md-3"><label class="control-label">Client Panel Theme</label>'
        + '<select id="sep-client-sel" class="form-control"><option value="seprator">Seprator</option><option value="pterodactyl">Pterodactyl Default</option></select></div>'
        + '<div class="form-group col-md-3"><label class="control-label">Admin Panel Theme</label>'
        + '<select id="sep-admin-sel" class="form-control"><option value="seprator">Seprator</option><option value="pterodactyl">Pterodactyl Default</option></select></div>'
        + '<div class="form-group col-md-3"><label class="control-label">Brand Name</label>'
        + '<input type="text" id="sep-brand-name" class="form-control" placeholder="Seprator"></div>'
        + '<div class="form-group col-md-3"><label class="control-label">Brand Logo URL</label>'
        + '<input type="text" id="sep-brand-logo" class="form-control" placeholder="/seprator-media/seprator-mark.svg"></div>'
        + '</div>'
        + '<p id="sep-theme-status" class="text-muted small" style="margin-bottom:0"></p>'
        + '</div>'
        + '<div class="box-footer">'
        + '<button type="button" id="sep-save-btn" class="btn btn-sm btn-primary">Save Theme Settings</button> '
        + '<a href="/seprator" target="_blank" class="btn btn-sm btn-default">Open Seprator Studio</a>'
        + '</div>'
        + '</div></div>';
    content.appendChild(row);
    var cSel = document.getElementById('sep-client-sel');
    var aSel = document.getElementById('sep-admin-sel');
    var bName = document.getElementById('sep-brand-name');
    var bLogo = document.getElementById('sep-brand-logo');
    var status = document.getElementById('sep-theme-status');
    var cachedTheme = null;
    fetch('/api/seprator/panel-settings').then(function (r) { return r.json(); }).then(function (d) {
        if (d.client_theme) cSel.value = d.client_theme;
        if (d.admin_theme) aSel.value = d.admin_theme;
    }).catch(function () {});
    fetch('/api/seprator/theme').then(function (r) { return r.json(); }).then(function (t) {
        cachedTheme = t;
        if (t && t.site) {
            if (t.site.title) bName.value = t.site.title;
            if (t.site.logo_url) bLogo.value = t.site.logo_url;
        }
    }).catch(function () {});
    document.getElementById('sep-save-btn').addEventListener('click', function () {
        status.textContent = 'Saving...';
        var p1 = fetch('/api/seprator/panel-settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_theme: cSel.value, admin_theme: aSel.value })
        });
        var themeObj = cachedTheme || { site: {} };
        themeObj.site = themeObj.site || {};
        if (bName.value.trim()) themeObj.site.title = bName.value.trim();
        if (bLogo.value.trim()) themeObj.site.logo_url = bLogo.value.trim();
        var p2 = fetch('/api/seprator/theme', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(themeObj)
        });
        Promise.all([p1, p2]).then(function (res) {
            if (!res[0].ok || !res[1].ok) throw new Error('HTTP ' + res[0].status + '/' + res[1].status);
            status.textContent = 'Saved. Reloading...';
            window.location.reload();
        }).catch(function (e) {
            status.textContent = 'Save failed: ' + e.message;
        });
    });
});
</script>
@endif"#
        .to_string()
}

fn register_provider_in_config_app(path: &Path) -> Result<(), CompatError> {
    let content = fs::read_to_string(path).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })?;
    let entry = "Pterodactyl\\Providers\\SepratorServiceProvider::class,";
    if content.contains(entry) {
        return Ok(());
    }
    let anchor = "AppServiceProvider::class,";
    let updated = if let Some(pos) = content.find(anchor) {
        let insert_at = pos + anchor.len();
        format!("{}\n        {entry}{}", &content[..insert_at], &content[insert_at..])
    } else {
        return Ok(());
    };
    fs::write(path, updated).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })
}

fn render_service_provider(options: &V1InstallOptions) -> String {
    format!(
        r#"<?php

namespace Pterodactyl\Providers;

use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/**
 * Clean-room Seprator Service Provider
 * Author: {SEPRATOR_AUTHOR} | Version: {SEPRATOR_VERSION}
 */
class SepratorServiceProvider extends ServiceProvider
{{
    public function register(): void
    {{
        config(['seprator.daemon_url' => env('SEPRATOR_DAEMON_URL', '{}')]);
        config(['seprator.version' => '{SEPRATOR_VERSION}']);
    }}

    public function boot(): void
    {{
        if (file_exists(base_path('routes/seprator.php'))) {{
            Route::middleware('web')->group(base_path('routes/seprator.php'));
        }}

        // Allow same-origin iframe previews in Seprator Studio (overrides Pterodactyl DENY).
        Event::listen(RequestHandled::class, function (RequestHandled $event) {{
            $event->response->headers->set('X-Frame-Options', 'SAMEORIGIN', true);
            $csp = $event->response->headers->get('Content-Security-Policy');
            if (is_string($csp) && str_contains($csp, 'frame-ancestors')) {{
                $csp = preg_replace("/frame-ancestors[^;]*/i", "frame-ancestors 'self'", $csp);
                $event->response->headers->set('Content-Security-Policy', $csp, true);
            }}
        }});
    }}
}}
"#,
        options.sepratord_url
    )
}

fn render_routes_php() -> String {
    format!(
        r#"<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;

/**
 * Clean-room Seprator bridge routes to sepratord
 * Author: {SEPRATOR_AUTHOR} | Version: {SEPRATOR_VERSION}
 */
Route::get('admin/seprator', function () {{
    return redirect('/seprator');
}});

Route::prefix('api/seprator')->group(function () {{
    Route::any('{{path}}', function (Request $request, string $path = '') {{
        $base = rtrim((string) config('seprator.daemon_url', 'http://127.0.0.1:8443'), '/');
        $target = $base . '/api/seprator/' . ltrim($path, '/');

        $response = Http::withHeaders([
            'X-Seprator-User-Id' => (string) optional($request->user())->id,
            'X-Seprator-Bridge' => 'laravel-v1',
        ])->send($request->method(), $target, [
            'query' => $request->query(),
            'body' => $request->getContent(),
        ]);

        return response($response->body(), $response->status())
            ->withHeaders($response->headers());
    }})->where('path', '.*');
}});
"#
    )
}

fn render_admin_css() -> String {
    format!(
        r#"/*
 * Seprator AdminLTE Variable Mapper (Pterodactyl v1)
 * Author: {SEPRATOR_AUTHOR} | Version: {SEPRATOR_VERSION}
 */
body.skin-blue,
body.skin-blue .wrapper {{
    background-color: var(--seprator-bg, #0b0f17);
    color: var(--seprator-text, #e2e8f0);
    font-family: var(--seprator-font-sans, Inter, system-ui, sans-serif);
}}

.skin-blue .main-header .navbar,
.skin-blue .main-header .logo {{
    background-color: var(--seprator-surface-elevated, #111827);
    border-bottom: 1px solid var(--seprator-border, rgba(148, 163, 184, 0.16));
}}

.skin-blue .main-sidebar,
.skin-blue .left-side {{
    background-color: var(--seprator-sidebar-bg, #0f172a);
    border-right: 1px solid var(--seprator-border, rgba(148, 163, 184, 0.16));
}}

.content-wrapper {{
    background-color: var(--seprator-bg, #0b0f17);
}}

.box {{
    background-color: var(--seprator-surface, #111827);
    border-top: 2px solid var(--seprator-primary, #6366f1);
    border-radius: var(--seprator-radius, 0.5rem);
    color: var(--seprator-text, #e2e8f0);
}}

.btn-primary {{
    background-color: var(--seprator-primary, #6366f1);
    border-color: var(--seprator-primary, #6366f1);
    color: var(--seprator-primary-foreground, #ffffff);
}}

.form-control {{
    background-color: var(--seprator-input-bg, #0f172a);
    border-color: var(--seprator-border, rgba(148, 163, 184, 0.2));
    color: var(--seprator-text, #e2e8f0);
}}
"#
    )
}
