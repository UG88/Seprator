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
    egg_targets, find_addon, game_targets, AddonStateDto, AddonToggleRequest, ApiError,
    CompatDetectResponse, HealthResponse, MinecraftStatusResponse, PanelTarget, SepratorTheme,
    ThemeCompileResponse, ALL_ADDONS, AUTHOR, PRODUCT_NAME, VERSION,
};

use crate::panel_css::{compile_admin_css, compile_client_css, render_client_js};
use crate::state::{
    addons_path, map_compat_target, AddonOverride, AppState, PanelSettings, PanelThemeMode,
};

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
pub async fn get_theme(
    State(state): State<AppState>,
) -> Result<Json<SepratorTheme>, (StatusCode, Json<ApiError>)> {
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
            (
                header::CONTENT_TYPE,
                HeaderValue::from_static("text/css; charset=utf-8"),
            ),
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
    headers: HeaderMap,
    Query(query): Query<AddonsQuery>,
) -> Result<Json<Vec<AddonStateDto>>, (StatusCode, Json<ApiError>)> {
    let is_admin =
        if headers.contains_key(header::COOKIE) || headers.contains_key(header::AUTHORIZATION) {
            panel_is_admin(&state, &headers).await?
        } else {
            false
        };
    let overrides = state
        .addons
        .read()
        .map_err(|_| internal_error("addons_lock_poisoned", "Failed to read addon state"))?;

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
            let config = if is_admin {
                ov.map(|entry| entry.config.clone())
            } else {
                None
            };
            def.to_state_dto(ov.map(|entry| entry.enabled), config)
        })
        .collect();

    Ok(Json(items))
}

/// Public, field-filtered site alert data. Global alert configuration remains admin-only.
pub async fn get_site_alert(
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<ApiError>)> {
    let overrides = state
        .addons
        .read()
        .map_err(|_| internal_error("addons_lock_poisoned", "Failed to read addon state"))?;
    let definition = find_addon("site-alerts").expect("registered Site Alerts addon");
    let configured = overrides.get(definition.id);
    if !configured
        .map(|entry| entry.enabled)
        .unwrap_or(definition.default_enabled)
    {
        return Ok(Json(serde_json::json!({ "enabled": false })));
    }
    let config = configured.map(|entry| &entry.config);
    let text = |key: &str, max: usize| -> Option<String> {
        config
            .and_then(|value| value.get(key))
            .and_then(Value::as_str)
            .map(|value| {
                value
                    .chars()
                    .filter(|character| !character.is_control() || *character == '\n')
                    .take(max)
                    .collect()
            })
            .filter(|value: &String| !value.trim().is_empty())
    };
    let variant = config
        .and_then(|value| value.get("variant"))
        .and_then(Value::as_str)
        .filter(|value| matches!(*value, "info" | "warning" | "success"))
        .unwrap_or("info");
    let dismissible = config
        .and_then(|value| value.get("dismissible"))
        .and_then(Value::as_bool)
        .unwrap_or(true);
    Ok(Json(serde_json::json!({
        "enabled": true,
        "id": text("id", 80),
        "title": text("title", 120),
        "message": text("message", 800),
        "href": text("href", 2048),
        "action_label": text("action_label", 80),
        "variant": variant,
        "dismissible": dismissible,
        "expires_at": text("expires_at", 64),
    })))
}

/// Public, field-filtered advertisement slots; scripts and provider secrets are never exposed.
pub async fn get_ads_layout(
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<ApiError>)> {
    let addons = state
        .addons
        .read()
        .map_err(|_| internal_error("addons_lock_poisoned", "Failed to read addon state"))?;
    let definition = find_addon("ads-layout").expect("registered Ads Layout addon");
    let configured = addons.get(definition.id);
    if !configured
        .map(|entry| entry.enabled)
        .unwrap_or(definition.default_enabled)
    {
        return Ok(Json(serde_json::json!({ "enabled": false, "slots": [] })));
    }
    let Some(slots) = configured
        .and_then(|entry| entry.config.get("slots"))
        .and_then(Value::as_array)
    else {
        return Ok(Json(serde_json::json!({ "enabled": true, "slots": [] })));
    };
    let safe_url = |value: Option<&Value>| -> Option<String> {
        let value = value.and_then(Value::as_str)?.trim();
        let safe = !value.contains('\\')
            && !value.chars().any(char::is_control)
            && (value.starts_with("https://")
                || (value.starts_with('/') && !value.starts_with("//")));
        safe.then(|| value.chars().take(2048).collect())
    };
    let filtered: Vec<Value> = slots.iter().take(12).filter_map(|slot| {
        if !slot.get("enabled").and_then(Value::as_bool).unwrap_or(true) { return None; }
        let placement = slot.get("placement").and_then(Value::as_str).filter(|value| matches!(*value, "banner" | "sidebar" | "footer"))?;
        let title: String = slot.get("title").and_then(Value::as_str)?.chars().filter(|c| !c.is_control()).take(100).collect();
        let body: String = slot.get("body").and_then(Value::as_str).unwrap_or("").chars().filter(|c| !c.is_control() || *c == '\n').take(400).collect();
        if title.trim().is_empty() { return None; }
        Some(serde_json::json!({
            "id": slot.get("id").and_then(Value::as_str).unwrap_or("sponsor").chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(64).collect::<String>(),
            "placement": placement,
            "title": title,
            "body": body,
            "href": safe_url(slot.get("href")),
            "image_url": safe_url(slot.get("image_url")),
            "alt_text": slot.get("alt_text").and_then(Value::as_str).map(|value| value.chars().filter(|c| !c.is_control()).take(160).collect::<String>()),
        }))
    }).collect();
    Ok(Json(
        serde_json::json!({ "enabled": true, "slots": filtered }),
    ))
}

/// `PUT /api/seprator/addons/{id}` — toggles an addon and updates its configuration.
pub async fn toggle_addon(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(payload): Json<AddonToggleRequest>,
) -> Result<Json<AddonStateDto>, (StatusCode, Json<ApiError>)> {
    authorize_admin(&state, &headers).await?;
    let Some(def) = find_addon(&id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(ApiError {
                code: "addon_not_found".to_string(),
                message: format!("Unknown addon '{id}'"),
            }),
        ));
    };

    save_addon(state, def, None, payload).await
}

/// `GET /api/seprator/servers/{server_id}/addons` — list addon settings scoped to one server.
pub async fn list_server_addons(
    State(state): State<AppState>,
    Path(server_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<Vec<AddonStateDto>>, (StatusCode, Json<ApiError>)> {
    validate_server_id(&server_id)?;
    let server = authorize_server(&state, &headers, &server_id).await?;
    let overrides = state
        .addons
        .read()
        .map_err(|_| internal_error("addons_lock_poisoned", "Failed to read addon state"))?;
    let compatibility = server_compatibility(&server);
    let items = ALL_ADDONS
        .iter()
        .filter(|def| {
            compatibility.supports(def.id)
                && crate::games::scope::matches(&server, overrides.get(def.id).map(|o| &o.config))
        })
        .map(|def| {
            let scoped = scoped_addon(&overrides, &server, def.id);
            def.to_state_dto(scoped.map(|o| o.enabled), scoped.map(|o| o.config.clone()))
        })
        .collect();
    Ok(Json(items))
}

/// `PUT /api/seprator/servers/{server_id}/addons/{id}` — enable/configure an addon for one server.
pub async fn toggle_server_addon(
    State(state): State<AppState>,
    Path((server_id, id)): Path<(String, String)>,
    headers: HeaderMap,
    Json(payload): Json<AddonToggleRequest>,
) -> Result<Json<AddonStateDto>, (StatusCode, Json<ApiError>)> {
    validate_server_id(&server_id)?;
    let Some(def) = find_addon(&id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(ApiError {
                code: "addon_not_found".into(),
                message: format!("Unknown addon '{id}'"),
            }),
        ));
    };
    let server = authorize_server(&state, &headers, &server_id).await?;
    save_addon(state, def, Some(server), payload).await
}

async fn save_addon(
    state: AppState,
    def: &'static seprator_core::AddonDefinition,
    server: Option<Value>,
    payload: AddonToggleRequest,
) -> Result<Json<AddonStateDto>, (StatusCode, Json<ApiError>)> {
    tokio::task::spawn_blocking(move || {
        let mut entries = state
            .addons
            .write()
            .map_err(|_| internal_error("addons_lock_poisoned", "Failed to update addon state"))?;
        if let Some(server) = &server {
            if payload.enabled
                && (!server_compatibility(server).supports(def.id)
                    || !crate::games::scope::matches(
                        server,
                        entries.get(def.id).map(|o| &o.config),
                    ))
            {
                return Err((
                    StatusCode::CONFLICT,
                    Json(ApiError {
                        code: "addon_egg_incompatible".into(),
                        message: format!(
                            "{} is unavailable for this server's egg or nest",
                            def.name
                        ),
                    }),
                ));
            }
        }
        let key = server
            .as_ref()
            .map(|value| server_addon_key(server_ids(value).0, def.id))
            .unwrap_or_else(|| def.id.to_string());
        let existing = match &server {
            Some(value) => scoped_addon(&entries, value, def.id),
            None => entries.get(&key),
        };
        let config = payload.config.unwrap_or_else(|| {
            existing
                .map(|old| old.config.clone())
                .unwrap_or_else(|| serde_json::json!({}))
        });
        validate_addon_config(&config)?;
        if let Some(scope) = config.get("server_compatibility") {
            if server.is_some() {
                return Err((
                    StatusCode::UNPROCESSABLE_ENTITY,
                    Json(ApiError {
                        code: "global_setting_required".into(),
                        message: "Configure egg and nest restrictions in global addon settings"
                            .into(),
                    }),
                ));
            }
            crate::games::scope::validate(scope).map_err(|message| {
                (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    Json(ApiError {
                        code: "invalid_server_compatibility".into(),
                        message: message.into(),
                    }),
                )
            })?;
        }
        if matches!(def.id, "minecraft-mod-installer" | "minecraft-plugin-installer") {
            crate::games::content::validate(&config, def.id, server.is_none())?;
        }
        if def.id == "subdomain-manager" {
            crate::subdomains::validate(&config, server.is_none())?;
        }
        if def.id == "arma-reforger-mod-manager" {
            crate::games::reforger::config_path(config.get("config_path"))?;
        }
        let previous = entries.insert(
            key.clone(),
            AddonOverride {
                enabled: payload.enabled,
                config: config.clone(),
            },
        );
        let persist = || -> std::io::Result<()> {
            let path = addons_path(&state.config);
            let parent = path
                .parent()
                .filter(|p| !p.as_os_str().is_empty())
                .unwrap_or(std::path::Path::new("."));
            let mut temp = tempfile::NamedTempFile::new_in(parent)?;
            let mut writer = std::io::BufWriter::new(temp.as_file_mut());
            serde_json::to_writer_pretty(&mut writer, &*entries)?;
            std::io::Write::flush(&mut writer)?;
            drop(writer);
            temp.as_file().sync_all()?;
            temp.persist(path)?;
            Ok(())
        };
        if let Err(err) = persist() {
            if let Some(old) = previous {
                entries.insert(key, old);
            } else {
                entries.remove(&key);
            }
            return Err(internal_error("addons_persist_failed", &err.to_string()));
        }
        Ok(Json(def.to_state_dto(Some(payload.enabled), Some(config))))
    })
    .await
    .map_err(|err| internal_error("addons_worker_error", &err.to_string()))?
}

/// Queries a Minecraft Java server using the authenticated server's primary allocation.
pub async fn minecraft_server_status(
    State(state): State<AppState>,
    Path(server_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<MinecraftStatusResponse>, (StatusCode, Json<ApiError>)> {
    validate_server_id(&server_id)?;
    let server = authorize_server(&state, &headers, &server_id).await?;
    if !server_compatibility(&server).supports("minecraft-player-count") {
        return Err((
            StatusCode::CONFLICT,
            Json(ApiError {
                code: "addon_egg_incompatible".into(),
                message: "Minecraft Player Count requires a Minecraft Java egg".into(),
            }),
        ));
    }
    let def =
        find_addon("minecraft-player-count").expect("registered Minecraft player count addon");
    let (global_enabled, server_enabled) = {
        let addons = state
            .addons
            .read()
            .map_err(|_| internal_error("addons_lock_poisoned", "Failed to read addon state"))?;
        enforce_scope(&server, addons.get(def.id))?;
        (
            addons
                .get(def.id)
                .map(|entry| entry.enabled)
                .unwrap_or(def.default_enabled),
            scoped_addon(&addons, &server, def.id)
                .map(|entry| entry.enabled)
                .unwrap_or(def.default_enabled),
        )
    };
    if !global_enabled || !server_enabled {
        return Err((
            StatusCode::FORBIDDEN,
            Json(ApiError {
                code: "addon_disabled".into(),
                message: "Enable Minecraft Player Count for this server first".into(),
            }),
        ));
    }
    let attrs = server.get("attributes").unwrap_or(&server);
    let allocations = attrs
        .pointer("/relationships/allocations/data")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            (
                StatusCode::BAD_GATEWAY,
                Json(ApiError {
                    code: "allocation_unavailable".into(),
                    message: "Panel did not return server allocations".into(),
                }),
            )
        })?;
    let allocation = allocations
        .iter()
        .find(|allocation| {
            allocation
                .pointer("/attributes/is_default")
                .and_then(Value::as_bool)
                .unwrap_or(false)
        })
        .or_else(|| allocations.first())
        .ok_or_else(|| {
            (
                StatusCode::BAD_GATEWAY,
                Json(ApiError {
                    code: "allocation_unavailable".into(),
                    message: "Minecraft server has no allocation to query".into(),
                }),
            )
        })?;
    let allocation = allocation.get("attributes").unwrap_or(allocation);
    let host = allocation
        .get("ip_alias")
        .and_then(Value::as_str)
        .filter(|host| !host.is_empty())
        .or_else(|| allocation.get("ip").and_then(Value::as_str))
        .ok_or_else(|| {
            (
                StatusCode::BAD_GATEWAY,
                Json(ApiError {
                    code: "allocation_unavailable".into(),
                    message: "Minecraft server allocation has no host".into(),
                }),
            )
        })?;
    let port = allocation
        .get("port")
        .and_then(Value::as_u64)
        .and_then(|port| u16::try_from(port).ok())
        .filter(|port| *port > 0)
        .ok_or_else(|| {
            (
                StatusCode::BAD_GATEWAY,
                Json(ApiError {
                    code: "allocation_unavailable".into(),
                    message: "Minecraft server allocation has an invalid port".into(),
                }),
            )
        })?;
    let result = crate::games::minecraft::query_status(host, port)
        .await
        .map_err(|message| {
            (
                StatusCode::BAD_GATEWAY,
                Json(ApiError {
                    code: "minecraft_query_failed".into(),
                    message,
                }),
            )
        })?;
    Ok(Json(result))
}

pub(crate) async fn authorize_server(
    state: &AppState,
    headers: &HeaderMap,
    server_id: &str,
) -> Result<Value, (StatusCode, Json<ApiError>)> {
    validate_server_id(server_id)?;
    let origin = state.config.panel_origin.trim_end_matches('/');
    let response = apply_forwarded_headers(
        state.http_client.get(format!(
            "{origin}/api/client/servers/{server_id}?include=egg"
        )),
        &extract_forwarded_headers(headers),
    )
    .send()
    .await
    .map_err(|err| {
        (
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_upstream_error".into(),
                message: format!("Could not verify server access: {err}"),
            }),
        )
    })?;
    let status = response.status();
    if !status.is_success() {
        let (status, code, message) = match status {
            StatusCode::UNAUTHORIZED => (
                status,
                "unauthenticated",
                "Panel session is not authenticated",
            ),
            StatusCode::FORBIDDEN | StatusCode::NOT_FOUND => (
                status,
                "server_unavailable",
                "This account cannot access the requested server",
            ),
            _ => (
                StatusCode::BAD_GATEWAY,
                "panel_client_error",
                "Could not verify panel server access",
            ),
        };
        return Err((
            status,
            Json(ApiError {
                code: code.into(),
                message: message.into(),
            }),
        ));
    }
    let server: Value = response.json().await.map_err(|_| {
        (
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_invalid_json".into(),
                message: "Invalid panel server response".into(),
            }),
        )
    })?;
    let (identifier, uuid) = server_ids(&server);
    if identifier.is_empty() || (identifier != server_id && uuid != Some(server_id)) {
        return Err((
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_server_mismatch".into(),
                message: "Panel returned an unexpected server identifier".into(),
            }),
        ));
    }
    Ok(server)
}

pub(crate) fn enforce_scope(
    server: &Value,
    global: Option<&AddonOverride>,
) -> Result<(), (StatusCode, Json<ApiError>)> {
    if crate::games::scope::matches(server, global.map(|o| &o.config)) {
        return Ok(());
    }
    Err((
        StatusCode::CONFLICT,
        Json(ApiError {
            code: "addon_egg_incompatible".into(),
            message: "This server does not meet the addon egg or nest restrictions".into(),
        }),
    ))
}

pub(crate) fn server_ids(server: &Value) -> (&str, Option<&str>) {
    let attrs = server.get("attributes").unwrap_or(server);
    (
        attrs
            .get("identifier")
            .and_then(Value::as_str)
            .unwrap_or(""),
        attrs.get("uuid").and_then(Value::as_str),
    )
}

pub(crate) fn scoped_addon<'a>(
    entries: &'a std::collections::HashMap<String, AddonOverride>,
    server: &Value,
    addon_id: &str,
) -> Option<&'a AddonOverride> {
    let (identifier, uuid) = server_ids(server);
    entries
        .get(&server_addon_key(identifier, addon_id))
        .or_else(|| uuid.and_then(|id| entries.get(&server_addon_key(id, addon_id))))
}

pub(crate) async fn authorize_admin(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(), (StatusCode, Json<ApiError>)> {
    if panel_is_admin(state, headers).await? {
        return Ok(());
    }
    Err((
        StatusCode::FORBIDDEN,
        Json(ApiError {
            code: "admin_required".into(),
            message: "Global addon settings require a panel administrator".into(),
        }),
    ))
}

async fn panel_is_admin(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<bool, (StatusCode, Json<ApiError>)> {
    let origin = state.config.panel_origin.trim_end_matches('/');
    let response = apply_forwarded_headers(
        state
            .http_client
            .get(format!("{origin}/api/client/account")),
        &extract_forwarded_headers(headers),
    )
    .send()
    .await
    .map_err(|err| {
        (
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_upstream_error".into(),
                message: format!("Could not verify panel administrator access: {err}"),
            }),
        )
    })?;
    if response.status() == reqwest::StatusCode::UNAUTHORIZED
        || response.status() == reqwest::StatusCode::FORBIDDEN
    {
        return Ok(false);
    }
    if !response.status().is_success() {
        return Err((
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_client_error".into(),
                message: format!(
                    "Could not verify panel account (HTTP {})",
                    response.status()
                ),
            }),
        ));
    }
    let account: Value = response.json().await.map_err(|err| {
        (
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_invalid_json".into(),
                message: format!("Invalid panel account response: {err}"),
            }),
        )
    })?;
    let attributes = account.get("attributes").unwrap_or(&account);
    Ok(attributes
        .get("admin")
        .and_then(Value::as_bool)
        .unwrap_or(false))
}

#[derive(Default)]
pub(crate) struct GameCompatibility {
    family: Option<&'static str>,
    edition: Option<&'static str>,
}

impl GameCompatibility {
    pub(crate) fn supports(&self, id: &str) -> bool {
        let games = game_targets(id);
        let editions = egg_targets(id);
        (games.is_empty() || self.family.is_some_and(|family| games.contains(&family)))
            && (editions.is_empty()
                || self
                    .edition
                    .is_some_and(|edition| editions.contains(&edition)))
    }
}

fn metadata_name(value: &Value) -> Option<&str> {
    if let Some(name) = value.as_str() {
        return Some(name);
    }
    if let Some(first) = value.as_array().and_then(|items| items.first()) {
        return metadata_name(first);
    }
    value
        .get("name")
        .and_then(Value::as_str)
        .or_else(|| value.get("attributes").and_then(metadata_name))
        .or_else(|| value.get("data").and_then(metadata_name))
}

fn classify_game(text: &str) -> GameCompatibility {
    let folded = text.to_ascii_lowercase();
    let words = folded
        .split(|c: char| !c.is_ascii_alphanumeric())
        .collect::<Vec<_>>();
    let has = |tokens: &[&str]| tokens.iter().any(|token| words.contains(token));
    let bedrock = has(&["bedrock", "bds", "bedrockserver", "pocketmine", "nukkit"]);
    let java = has(&[
        "paper",
        "papermc",
        "purpur",
        "spigot",
        "bukkit",
        "fabric",
        "forge",
        "neoforge",
        "velocity",
        "waterfall",
    ]);
    let family = if has(&["reforger", "armareforger", "armareforgerserver"]) {
        Some("arma-reforger")
    } else if has(&["ark", "shootergameserver", "arkascendedserver"]) {
        Some("ark")
    } else if has(&["fivem", "citizenfx", "cfx", "fxserver"]) {
        Some("fivem")
    } else if has(&["hytale"]) {
        Some("hytale")
    } else if bedrock || java || has(&["minecraft"]) {
        Some("minecraft")
    } else {
        None
    };
    let edition = if family != Some("minecraft") {
        None
    } else if bedrock {
        Some("minecraft-bedrock")
    } else if java || has(&["java", "vanilla"]) {
        Some("minecraft-java")
    } else {
        None
    };
    GameCompatibility { family, edition }
}

pub(crate) fn server_compatibility(server: &Value) -> GameCompatibility {
    let attrs = server.get("attributes").unwrap_or(server);
    let egg = attrs
        .pointer("/relationships/egg")
        .and_then(metadata_name)
        .or_else(|| attrs.get("egg").and_then(metadata_name))
        .unwrap_or("");
    let nest = attrs
        .pointer("/relationships/nest")
        .and_then(metadata_name)
        .or_else(|| attrs.get("nest").and_then(metadata_name))
        .or_else(|| {
            [
                "/relationships/egg/attributes/nest_name",
                "/relationships/egg/data/attributes/nest_name",
                "/egg/nest_name",
            ]
            .iter()
            .find_map(|path| attrs.pointer(path).and_then(Value::as_str))
        })
        .unwrap_or("");
    let runtime = format!(
        "{} {}",
        attrs
            .get("docker_image")
            .and_then(Value::as_str)
            .unwrap_or(""),
        attrs
            .get("invocation")
            .and_then(Value::as_str)
            .unwrap_or("")
    );
    let egg_game = classify_game(egg);
    let nest_game = classify_game(nest);
    let runtime_game = classify_game(&runtime);
    let family = egg_game.family.or(nest_game.family).or(runtime_game.family);
    let edition = if family == Some("minecraft") {
        egg_game
            .edition
            .or(nest_game.edition)
            .or(runtime_game.edition)
            .or_else(|| {
                let evidence = format!("{egg} {runtime}").to_ascii_lowercase();
                evidence
                    .split(|c: char| !c.is_ascii_alphanumeric())
                    .any(|word| word == "java" || word == "vanilla")
                    .then_some("minecraft-java")
            })
    } else {
        None
    };
    GameCompatibility { family, edition }
}

fn server_addon_key(server_id: &str, addon_id: &str) -> String {
    format!("server:{server_id}:{addon_id}")
}

fn validate_server_id(server_id: &str) -> Result<(), (StatusCode, Json<ApiError>)> {
    if server_id.is_empty()
        || server_id.len() > 64
        || !server_id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ApiError {
                code: "invalid_server_id".into(),
                message: "Server identifier contains unsupported characters".into(),
            }),
        ));
    }
    Ok(())
}

fn validate_addon_config(config: &Value) -> Result<(), (StatusCode, Json<ApiError>)> {
    fn within_limits(value: &Value, depth: usize) -> bool {
        if depth > 16 {
            return false;
        }
        match value {
            Value::String(value) => value.len() <= 8_192,
            Value::Array(items) => {
                items.len() <= 512 && items.iter().all(|item| within_limits(item, depth + 1))
            }
            Value::Object(items) => {
                items.len() <= 256
                    && items
                        .iter()
                        .all(|(key, value)| key.len() <= 256 && within_limits(value, depth + 1))
            }
            _ => true,
        }
    }
    if !config.is_object() {
        return Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(ApiError {
                code: "invalid_addon_config".into(),
                message: "Addon options must be a JSON object".into(),
            }),
        ));
    }
    let encoded = serde_json::to_vec(config)
        .map_err(|err| internal_error("addon_config_serialize_failed", &err.to_string()))?;
    if encoded.len() > 65_536 || !within_limits(config, 0) {
        return Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(ApiError {
                code: "addon_config_too_large".into(),
                message: "Addon options exceed the supported size or nesting limits".into(),
            }),
        ));
    }
    Ok(())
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
pub async fn pwa_manifest(
    State(state): State<AppState>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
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
        .map_err(|_| {
            internal_error(
                "panel_settings_lock_poisoned",
                "Failed to read panel settings",
            )
        })?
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
            internal_error(
                "panel_settings_lock_poisoned",
                "Failed to update panel settings",
            )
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
        .map_err(|_| {
            internal_error(
                "panel_settings_lock_poisoned",
                "Failed to read panel settings",
            )
        })?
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
        .map_err(|_| {
            internal_error(
                "panel_settings_lock_poisoned",
                "Failed to read panel settings",
            )
        })?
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
        .map_err(|_| {
            internal_error(
                "panel_settings_lock_poisoned",
                "Failed to read panel settings",
            )
        })?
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
            (
                header::CONTENT_TYPE,
                HeaderValue::from_static("text/css; charset=utf-8"),
            ),
            (header::CACHE_CONTROL, HeaderValue::from_static("no-cache")),
        ],
        css,
    )
        .into_response()
}

#[derive(Deserialize)]
pub struct OverviewQuery {
    resources: Option<bool>,
    #[serde(rename = "type")]
    list_type: Option<AdminServerList>,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "kebab-case")]
enum AdminServerList {
    Admin,
    AdminAll,
}

/// `GET /api/seprator/client/overview` — fetches `/api/client` and all server `/resources` concurrently.
pub async fn client_overview(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<OverviewQuery>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let origin = state.config.panel_origin.trim_end_matches('/').to_string();
    let forwarded = extract_forwarded_headers(&headers);
    if query.list_type.is_some() && !panel_is_admin(&state, &headers).await? {
        return Err((
            StatusCode::FORBIDDEN,
            Json(ApiError {
                code: "admin_required".into(),
                message: "This server view requires a panel administrator.".into(),
            }),
        ));
    }
    let mut servers = fetch_server_page(&state, &origin, &forwarded, 1, query.list_type).await?;
    let pages = servers
        .pointer("/meta/pagination/total_pages")
        .and_then(Value::as_u64)
        .unwrap_or(1);
    let mut entries = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for page in 1..=pages.max(1) {
        let mut response;
        let current = if page == 1 {
            &mut servers
        } else {
            response = fetch_server_page(&state, &origin, &forwarded, page, query.list_type).await?;
            &mut response
        };
        let items = current
            .get_mut("data")
            .and_then(Value::as_array_mut)
            .ok_or_else(|| {
                (
                    StatusCode::BAD_GATEWAY,
                    Json(ApiError {
                        code: "panel_invalid_list".into(),
                        message: "Expected a panel server list".into(),
                    }),
                )
            })?;
        if items.is_empty() {
            break;
        }
        for entry in items.drain(..) {
            let attrs = entry.get("attributes").unwrap_or(&entry);
            if let Some(id) = attrs
                .get("identifier")
                .or_else(|| attrs.get("uuid"))
                .and_then(Value::as_str)
            {
                validate_server_id(id)?;
                if seen.insert(id.to_owned()) {
                    entries.push(entry);
                }
            }
        }
    }
    let mut resources = serde_json::Map::new();
    let mut tasks = tokio::task::JoinSet::new();
    for id in seen.into_iter().filter(|_| query.resources.unwrap_or(true)) {
        if tasks.len() >= 12 {
            if let Some(Ok(Some((id, value)))) = tasks.join_next().await {
                resources.insert(id, value);
            }
        }
        let http = state.http_client.clone();
        let url = format!("{origin}/api/client/servers/{id}/resources");
        let headers = forwarded.clone();
        tasks.spawn(async move {
            let response = apply_forwarded_headers(http.get(url), &headers)
                .send()
                .await
                .ok()?;
            if !response.status().is_success() {
                return None;
            }
            Some((id, response.json::<Value>().await.ok()?))
        });
    }
    while let Some(result) = tasks.join_next().await {
        if let Ok(Some((id, value))) = result {
            resources.insert(id, value);
        }
    }
    if let Some(meta) = servers.get_mut("meta").and_then(Value::as_object_mut) {
        meta.remove("pagination");
    }
    servers["data"] = Value::Array(entries);
    Ok((
        [(header::CACHE_CONTROL, "private, no-store")],
        Json(serde_json::json!({ "servers": servers, "resources": resources })),
    )
        .into_response())
}

async fn fetch_server_page(
    state: &AppState,
    origin: &str,
    forwarded: &ForwardedHeaders,
    page: u64,
    list_type: Option<AdminServerList>,
) -> Result<Value, (StatusCode, Json<ApiError>)> {
    let mut request = state
            .http_client
            .get(format!("{origin}/api/client"))
            .query(&[
                ("include", "egg"),
                ("per_page", "100"),
                ("page", &page.to_string()),
            ]);
    if let Some(scope) = list_type {
        let panel_type = match scope {
            AdminServerList::Admin => "admin",
            AdminServerList::AdminAll => "admin-all",
        };
        request = request.query(&[("type", panel_type)]);
    }
    let resp = apply_forwarded_headers(request, forwarded)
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

    resp.json().await.map_err(|err| {
        (
            StatusCode::BAD_GATEWAY,
            Json(ApiError {
                code: "panel_invalid_json".to_string(),
                message: format!("Invalid JSON from /api/client: {err}"),
            }),
        )
    })
}

pub(crate) fn panel_request(
    request: reqwest::RequestBuilder,
    headers: &HeaderMap,
) -> reqwest::RequestBuilder {
    apply_forwarded_headers(request, &extract_forwarded_headers(headers))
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
