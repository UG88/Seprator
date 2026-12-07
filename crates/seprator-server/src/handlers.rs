//! HTTP route handlers for `/health`, `/api/seprator/*`, and `/manifest.json`.

use std::path::PathBuf;

use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use seprator_compat::{detect_panel, AssetPipeline, CompatError};
use seprator_core::{
    find_addon, AddonStateDto, AddonToggleRequest, ApiError, CompatDetectResponse, HealthResponse,
    PanelTarget, SepratorTheme, ThemeCompileResponse, ALL_ADDONS, AUTHOR, PRODUCT_NAME, VERSION,
};

use crate::panel_css::{compile_admin_css, compile_client_css, render_client_js};
use crate::state::{map_compat_target, AddonOverride, AppState, PanelSettings, PanelThemeMode};

/// `GET /health` — returns Seprator version, author attribution, and detected panel target.
pub async fn health(State(state): State<AppState>) -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok".to_string(),
        product: PRODUCT_NAME.to_string(),
        author: AUTHOR.to_string(),
        version: VERSION.to_string(),
        panel_target: state.detect_configured_target(),
    })
}

/// `GET /api/seprator/theme` — returns the active `SepratorTheme` configuration.
pub async fn get_theme(State(state): State<AppState>) -> Result<Json<SepratorTheme>, (StatusCode, Json<ApiError>)> {
    let theme = state
        .theme
        .read()
        .map_err(|_| internal_error("theme_lock_poisoned", "Failed to read theme state"))?
        .clone();
    Ok(Json(theme))
}

/// `PUT /api/seprator/theme` — validates WCAG contrast, updates theme state, and returns compiled CSS.
pub async fn update_theme(
    State(state): State<AppState>,
    Json(new_theme): Json<SepratorTheme>,
) -> Result<Json<ThemeCompileResponse>, (StatusCode, Json<ApiError>)> {
    let contrast_report = new_theme.validate_contrast().map_err(|err| {
        (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(ApiError {
                code: "invalid_theme_token".to_string(),
                message: err.to_string(),
            }),
        )
    })?;

    let css = new_theme.compile_css();
    let v2_tokens_css = new_theme.compile_v2_tokens_css();

    let path = state.theme_path();
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| internal_error("theme_io_error", &e.to_string()))?;
        }
    }
    let theme_json = serde_json::to_string_pretty(&new_theme)
        .map_err(|e| internal_error("theme_serialize_error", &e.to_string()))?;
    tokio::fs::write(&path, theme_json)
        .await
        .map_err(|e| internal_error("theme_io_error", &e.to_string()))?;

    {
        let mut guard = state
            .theme
            .write()
            .map_err(|_| internal_error("theme_lock_poisoned", "Failed to update theme state"))?;
        *guard = new_theme;
    }

    Ok(Json(ThemeCompileResponse {
        css,
        v2_tokens_css,
        contrast_report,
    }))
}

#[derive(Debug, Default, Deserialize)]
pub struct ThemeCssQuery {
    pub format: Option<String>,
}

/// `GET /api/seprator/theme.css` — serves compiled `--seprator-*` CSS (or `?format=v2` tokens).
pub async fn get_theme_css(
    State(state): State<AppState>,
    Query(query): Query<ThemeCssQuery>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let theme = state
        .theme
        .read()
        .map_err(|_| internal_error("theme_lock_poisoned", "Failed to read theme state"))?
        .clone();

    let css = match query.format.as_deref() {
        Some("v2") => theme.compile_v2_tokens_css(),
        _ => theme.compile_css(),
    };

    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, HeaderValue::from_static("text/css; charset=utf-8")),
            (header::CACHE_CONTROL, HeaderValue::from_static("no-cache")),
        ],
        css,
    )
        .into_response())
}

#[derive(Debug, Default, Deserialize)]
pub struct AddonsQuery {
    pub category: Option<String>,
    pub target: Option<String>,
}

/// `GET /api/seprator/addons` — returns the 61-addon catalog merged with runtime toggle state.
pub async fn list_addons(
    State(state): State<AppState>,
    Query(query): Query<AddonsQuery>,
) -> Result<Json<Vec<AddonStateDto>>, (StatusCode, Json<ApiError>)> {
    let overrides = state
        .addons
        .read()
        .map_err(|_| internal_error("addons_lock_poisoned", "Failed to read addon state"))?
        .clone();

    let target_filter = match query.target.as_deref() {
        Some("v1" | "pterodactyl_v1") => Some(PanelTarget::PterodactylV1),
        Some("v2" | "pterodactyl_v2") => Some(PanelTarget::PterodactylV2),
        Some("pelican") => Some(PanelTarget::Pelican),
        _ => None,
    };

    let items = ALL_ADDONS
        .iter()
        .filter(|def| {
            if let Some(target) = target_filter {
                if !def.supports_target(target) {
                    return false;
                }
            }
            if let Some(ref cat_filter) = query.category {
                let serialized = serde_json::to_value(def.category)
                    .ok()
                    .and_then(|v| v.as_str().map(str::to_string));
                if serialized.as_deref() != Some(cat_filter.as_str()) {
                    return false;
                }
            }
            true
        })
        .map(|def| {
            let ov = overrides.get(def.id);
            def.to_state_dto(ov.map(|o| o.enabled), ov.map(|o| o.config.clone()))
        })
        .collect();

    Ok(Json(items))
}

/// `PUT /api/seprator/addons/{id}` — toggles an addon and updates its configuration.
pub async fn toggle_addon(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(payload): Json<AddonToggleRequest>,
) -> Result<Json<AddonStateDto>, (StatusCode, Json<ApiError>)> {
    let Some(def) = find_addon(&id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(ApiError {
                code: "addon_not_found".to_string(),
                message: format!("Unknown addon '{id}'"),
            }),
        ));
    };

    let mut guard = state
        .addons
        .write()
        .map_err(|_| internal_error("addons_lock_poisoned", "Failed to update addon state"))?;

    let next_config = payload.config.unwrap_or_else(|| {
        guard
            .get(def.id)
            .map(|existing| existing.config.clone())
            .unwrap_or_else(|| serde_json::json!({}))
    });

    guard.insert(
        def.id.to_string(),
        AddonOverride {
            enabled: payload.enabled,
            config: next_config.clone(),
        },
    );

    Ok(Json(def.to_state_dto(Some(payload.enabled), Some(next_config))))
}

#[derive(Debug, Default, Deserialize)]
pub struct CompatDetectParams {
    pub path: Option<String>,
}

/// `GET /api/seprator/compat/detect` — detects Pterodactyl v1, v2, or Pelican at `?path=...`.
pub async fn compat_detect_get(
    State(state): State<AppState>,
    Query(params): Query<CompatDetectParams>,
) -> Result<Json<CompatDetectResponse>, (StatusCode, Json<ApiError>)> {
    run_compat_detect(&state, params.path)
}

/// `POST /api/seprator/compat/detect` — detects Pterodactyl v1, v2, or Pelican for JSON `{ "path": "..." }`.
pub async fn compat_detect_post(
    State(state): State<AppState>,
    body: Option<Json<CompatDetectParams>>,
) -> Result<Json<CompatDetectResponse>, (StatusCode, Json<ApiError>)> {
    run_compat_detect(&state, body.and_then(|Json(p)| p.path))
}

fn run_compat_detect(
    state: &AppState,
    requested_path: Option<String>,
) -> Result<Json<CompatDetectResponse>, (StatusCode, Json<ApiError>)> {
    let target_path = requested_path
        .map(PathBuf::from)
        .or_else(|| state.config.panel_root.clone())
        .unwrap_or_else(|| PathBuf::from("."));

    let report = detect_panel(&target_path).map_err(|err| match err {
        CompatError::MissingPanelRoot(p) => (
            StatusCode::NOT_FOUND,
            Json(ApiError {
                code: "panel_root_not_found".to_string(),
                message: format!("Panel root does not exist: {p}"),
            }),
        ),
        other => (
            StatusCode::BAD_REQUEST,
            Json(ApiError {
                code: "compat_detect_failed".to_string(),
                message: other.to_string(),
            }),
        ),
    })?;

    Ok(Json(CompatDetectResponse {
        target: map_compat_target(report.target),
        panel_path: target_path.display().to_string(),
        laravel_version: report.laravel_version,
        has_vite: report.asset_pipeline == AssetPipeline::Vite,
        has_themes_dir: report.has_themes_dir,
        notes: report.notes,
    }))
}

#[derive(Debug, Serialize)]
struct PwaIcon {
    src: String,
    sizes: String,
    #[serde(rename = "type")]
    mime_type: String,
    purpose: String,
}

#[derive(Debug, Serialize)]
struct PwaManifest {
    name: String,
    short_name: String,
    description: String,
    author: String,
    version: String,
    start_url: String,
    display: String,
    background_color: String,
    theme_color: String,
    icons: Vec<PwaIcon>,
}

/// `GET /manifest.json` — serves the Seprator PWA Web App Manifest.
pub async fn pwa_manifest(State(state): State<AppState>) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let theme = state
        .theme
        .read()
        .map_err(|_| internal_error("theme_lock_poisoned", "Failed to read theme state"))?
        .clone();

    let name = if theme.site.title.trim().is_empty() {
        PRODUCT_NAME.to_string()
    } else {
        theme.site.title.clone()
    };

    let manifest = PwaManifest {
        name,
        short_name: PRODUCT_NAME.to_string(),
        description: theme.site.description,
        author: AUTHOR.to_string(),
        version: VERSION.to_string(),
        start_url: "/".to_string(),
        display: "standalone".to_string(),
        background_color: theme.surfaces.background,
        theme_color: theme.colors.primary,
        icons: vec![
            PwaIcon {
                src: "/seprator-media/seprator-mark.svg".to_string(),
                sizes: "128x128".to_string(),
                mime_type: "image/svg+xml".to_string(),
                purpose: "any".to_string(),
            },
            PwaIcon {
                src: "/seprator-media/seprator-favicon.svg".to_string(),
                sizes: "64x64".to_string(),
                mime_type: "image/svg+xml".to_string(),
                purpose: "any maskable".to_string(),
            },
        ],
    };

    let body = serde_json::to_string_pretty(&manifest)
        .map_err(|err| internal_error("manifest_serialize_error", &err.to_string()))?;

    Ok((
        StatusCode::OK,
        [(
            header::CONTENT_TYPE,
            HeaderValue::from_static("application/manifest+json; charset=utf-8"),
        )],
        body,
    )
        .into_response())
}

/// `GET /api/seprator/panel-settings` — returns persisted Client/Admin panel theme modes.
pub async fn get_panel_settings(
    State(state): State<AppState>,
) -> Result<Json<PanelSettings>, (StatusCode, Json<ApiError>)> {
    let settings = state
        .panel_settings
        .read()
        .map_err(|_| internal_error("panel_settings_lock_poisoned", "Failed to read panel settings"))?
        .clone();
    Ok(Json(settings))
}

/// `PUT /api/seprator/panel-settings` — updates and persists Client/Admin panel theme modes.
pub async fn update_panel_settings(
    State(state): State<AppState>,
    Json(new_settings): Json<PanelSettings>,
) -> Result<Json<PanelSettings>, (StatusCode, Json<ApiError>)> {
    let path = state.panel_settings_path();
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| internal_error("panel_settings_io_error", &e.to_string()))?;
        }
    }

    let json = serde_json::to_string_pretty(&new_settings)
        .map_err(|e| internal_error("panel_settings_serialize_error", &e.to_string()))?;
    tokio::fs::write(&path, json)
        .await
        .map_err(|e| internal_error("panel_settings_io_error", &e.to_string()))?;

    {
        let mut guard = state.panel_settings.write().map_err(|_| {
            internal_error("panel_settings_lock_poisoned", "Failed to update panel settings")
        })?;
        *guard = new_settings.clone();
    }

    Ok(Json(new_settings))
}

/// `GET /api/seprator/client.css` — serves Pterodactyl v1 `#app` CSS or disabled comment.
pub async fn get_client_css(
    State(state): State<AppState>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let mode = state
        .panel_settings
        .read()
        .map_err(|_| internal_error("panel_settings_lock_poisoned", "Failed to read panel settings"))?
        .client_theme;

    let css = match mode {
        PanelThemeMode::Pterodactyl => {
            "/* Seprator client theme disabled (Pterodactyl default) */\n".to_string()
        }
        PanelThemeMode::Seprator => {
            let theme = state
                .theme
                .read()
                .map_err(|_| internal_error("theme_lock_poisoned", "Failed to read theme state"))?
                .clone();
            compile_client_css(&theme)
        }
    };

    Ok(css_response(css))
}

/// `GET /api/seprator/admin.css` — serves Pterodactyl v1 AdminLTE CSS or disabled comment.
pub async fn get_admin_css(
    State(state): State<AppState>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let mode = state
        .panel_settings
        .read()
        .map_err(|_| internal_error("panel_settings_lock_poisoned", "Failed to read panel settings"))?
        .admin_theme;

    let css = match mode {
        PanelThemeMode::Pterodactyl => {
            "/* Seprator admin theme disabled (Pterodactyl default) */\n".to_string()
        }
        PanelThemeMode::Seprator => {
            let theme = state
                .theme
                .read()
                .map_err(|_| internal_error("theme_lock_poisoned", "Failed to read theme state"))?
                .clone();
            compile_admin_css(&theme)
        }
    };

    Ok(css_response(css))
}

/// `GET /api/seprator/client.js` — serves Pterodactyl v1 `#app` DOM enhancer or disabled comment.
pub async fn get_client_js(
    State(state): State<AppState>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let mode = state
        .panel_settings
        .read()
        .map_err(|_| internal_error("panel_settings_lock_poisoned", "Failed to read panel settings"))?
        .client_theme;

    let js = match mode {
        PanelThemeMode::Pterodactyl => {
            "/* Seprator client enhancer disabled (Pterodactyl default) */\n".to_string()
        }
        PanelThemeMode::Seprator => {
            let theme = state
                .theme
                .read()
                .map_err(|_| internal_error("theme_lock_poisoned", "Failed to read theme state"))?
                .clone();
            render_client_js(&theme)
        }
    };

    Ok((
        StatusCode::OK,
        [
            (
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/javascript; charset=utf-8"),
            ),
            (header::CACHE_CONTROL, HeaderValue::from_static("no-cache")),
        ],
        js,
    )
        .into_response())
}

fn css_response(css: String) -> Response {
    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, HeaderValue::from_static("text/css; charset=utf-8")),
            (header::CACHE_CONTROL, HeaderValue::from_static("no-cache")),
        ],
        css,
    )
        .into_response()
}

/// `GET /api/seprator/client/overview` — fetches `/api/client` and all server `/resources` concurrently.
pub async fn client_overview(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<ApiError>)> {
    let origin = state.config.panel_origin.trim_end_matches('/').to_string();
    let client_url = format!("{origin}/api/client");

    let forwarded = extract_forwarded_headers(&headers);
    let resp = apply_forwarded_headers(state.http_client.get(&client_url), &forwarded)
        .send()
        .await
        .map_err(|err| {
            (
                StatusCode::BAD_GATEWAY,
                Json(ApiError {
                    code: "panel_upstream_error".to_string(),
                    message: format!("Failed to reach panel origin: {err}"),
                }),
            )
        })?;

    let status = resp.status();
    if status == reqwest::StatusCode::UNAUTHORIZED
        || status == reqwest::StatusCode::FORBIDDEN
        || status.is_redirection()
    {
        let code = if status == reqwest::StatusCode::FORBIDDEN {
            StatusCode::FORBIDDEN
        } else {
            StatusCode::UNAUTHORIZED
        };
        return Err((
            code,
            Json(ApiError {
                code: "unauthenticated".to_string(),
                message: "Panel session is not authenticated".to_string(),
            }),
        ));
    }

    if !status.is_success() {
        let axum_status = StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
        return Err((
            axum_status,
            Json(ApiError {
                code: "panel_client_error".to_string(),
                message: format!("Upstream /api/client returned HTTP {}", status.as_u16()),
            }),
        ));
    }

    let servers_json: Value = resp.json().await.map_err(|err| {
        (
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_invalid_json".to_string(),
                message: format!("Invalid JSON from /api/client: {err}"),
            }),
        )
    })?;

    let server_ids: Vec<String> = servers_json
        .get("data")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| {
                    item.get("attributes")
                        .and_then(|a| a.get("identifier").or_else(|| a.get("uuid")))
                        .and_then(Value::as_str)
                        .map(str::to_string)
                })
                .collect()
        })
        .unwrap_or_default();

    let mut join_set = tokio::task::JoinSet::new();
    for id in server_ids {
        let http = state.http_client.clone();
        let url = format!("{origin}/api/client/servers/{id}/resources");
        let fwd = forwarded.clone();
        join_set.spawn(async move {
            let res = apply_forwarded_headers(http.get(&url), &fwd).send().await;
            match res {
                Ok(r) if r.status().is_success() => r.json::<Value>().await.ok().map(|v| (id, v)),
                _ => None,
            }
        });
    }

    let mut resources_map = serde_json::Map::new();
    while let Some(joined) = join_set.join_next().await {
        if let Ok(Some((id, val))) = joined {
            resources_map.insert(id, val);
        }
    }

    Ok(Json(serde_json::json!({
        "servers": servers_json,
        "resources": resources_map,
    })))
}

#[derive(Clone)]
struct ForwardedHeaders {
    pairs: Vec<(String, String)>,
}

fn extract_forwarded_headers(headers: &HeaderMap) -> ForwardedHeaders {
    let mut pairs = Vec::new();
    for name in ["cookie", "x-xsrf-token", "authorization", "host"] {
        if let Some(val) = headers.get(name).and_then(|v| v.to_str().ok()) {
            pairs.push((name.to_string(), val.to_string()));
        }
    }
    ForwardedHeaders { pairs }
}

fn apply_forwarded_headers(
    mut req: reqwest::RequestBuilder,
    forwarded: &ForwardedHeaders,
) -> reqwest::RequestBuilder {
    req = req.header("accept", "application/json");
    for (k, v) in &forwarded.pairs {
        req = req.header(k.as_str(), v.as_str());
    }
    req
}

fn internal_error(code: &str, message: &str) -> (StatusCode, Json<ApiError>) {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(ApiError {
            code: code.to_string(),
            message: message.to_string(),
        }),
    )
}
