//! Read and update the ordered Workshop manifest in a Reforger server configuration.

use axum::extract::{Path, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashSet;

use crate::handlers::{
    authorize_server, enforce_scope, panel_request, scoped_addon, server_compatibility, server_ids,
};
use crate::AppState;
use seprator_core::{find_addon, ApiError};

const ADDON: &str = "arma-reforger-mod-manager";
const MAX_FILE: usize = 512 * 1024;
type Error = (StatusCode, Json<ApiError>);

fn error(status: StatusCode, code: &str, message: &str) -> Error {
    (
        status,
        Json(ApiError {
            code: code.into(),
            message: message.into(),
        }),
    )
}

fn invalid(message: &str) -> Error {
    error(
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_reforger_config",
        message,
    )
}

struct ConfigFile {
    url: String,
    path: String,
    lock: usize,
}

async fn config_file(state: &AppState, headers: &HeaderMap, id: &str) -> Result<ConfigFile, Error> {
    let server = authorize_server(state, headers, id).await?;
    if !server_compatibility(&server).supports(ADDON) {
        return Err(error(
            StatusCode::CONFLICT,
            "addon_egg_incompatible",
            "This operation requires an Arma Reforger egg",
        ));
    }
    let settings = state.addons.read().map_err(|_| {
        error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "addon_settings_unavailable",
            "Could not read addon settings",
        )
    })?;
    enforce_scope(&server, settings.get(ADDON))?;
    let default = find_addon(ADDON)
        .expect("registered Reforger mod manager")
        .default_enabled;
    let scoped = scoped_addon(&settings, &server, ADDON);
    if !settings.get(ADDON).map_or(default, |s| s.enabled) || !scoped.map_or(default, |s| s.enabled)
    {
        return Err(error(
            StatusCode::FORBIDDEN,
            "addon_disabled",
            "Enable the Reforger mod manager globally and on this server",
        ));
    }
    let path = config_path(
        scoped
            .and_then(|s| s.config.get("config_path"))
            .or_else(|| {
                settings
                    .get(ADDON)
                    .and_then(|s| s.config.get("config_path"))
            }),
    )?;
    let identifier = server_ids(&server).0;
    Ok(ConfigFile {
        url: format!(
            "{}/api/client/servers/{identifier}/files",
            state.config.panel_origin.trim_end_matches('/')
        ),
        path: path.to_owned(),
        lock: Sha256::digest(identifier.as_bytes())[0] as usize % state.game_config_locks.len(),
    })
}

pub(crate) fn config_path(value: Option<&Value>) -> Result<&str, Error> {
    let path = match value {
        None => "/config.json",
        Some(value) => value
            .as_str()
            .ok_or_else(|| invalid("config_path must be a server-local JSON file path"))?,
    };
    if path.len() > 512
        || !path.starts_with('/')
        || !path.ends_with(".json")
        || path.contains('\\')
        || path.chars().any(char::is_control)
        || path[1..]
            .split('/')
            .any(|part| matches!(part, "" | "." | ".."))
    {
        return Err(invalid(
            "Set config_path to the absolute JSON file path inside this server",
        ));
    }
    Ok(path)
}

async fn upstream(request: reqwest::RequestBuilder) -> Result<reqwest::Response, Error> {
    let response = request.send().await.map_err(|_| {
        error(
            StatusCode::BAD_GATEWAY,
            "panel_file_error",
            "Could not reach the panel file API",
        )
    })?;
    if !response.status().is_success() {
        return Err(error(response.status(), "panel_file_error", "The panel rejected the file operation. Check the config path and your file permissions."));
    }
    Ok(response)
}

async fn read_file(
    state: &AppState,
    headers: &HeaderMap,
    file: &ConfigFile,
) -> Result<(String, Value), Error> {
    let request = state
        .http_client
        .get(format!("{}/contents", file.url))
        .query(&[("file", &file.path)]);
    let mut response =
        upstream(panel_request(request, headers).header(header::ACCEPT, "text/plain")).await?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| {
        error(
            StatusCode::BAD_GATEWAY,
            "panel_read_error",
            "Could not finish reading the config file",
        )
    })? {
        if bytes.len() + chunk.len() > MAX_FILE {
            return Err(invalid("The Reforger config exceeds 512 KiB"));
        }
        bytes.extend_from_slice(&chunk);
    }
    let config: Value = serde_json::from_slice(&bytes)
        .map_err(|_| invalid("The selected file must contain valid Reforger JSON"))?;
    if !config.get("game").is_some_and(Value::is_object)
        || config.pointer("/game/mods").is_some_and(|v| !v.is_array())
    {
        return Err(invalid(
            "The file must contain a game object and game.mods must be an array when present",
        ));
    }
    Ok((hex::encode(Sha256::digest(&bytes)), config))
}

fn view(path: &str, revision: &str, config: &Value) -> Response {
    ([(header::CACHE_CONTROL, "no-store")], Json(json!({
        "path": path, "revision": revision, "mods": config.pointer("/game/mods").cloned().unwrap_or_else(|| json!([]))
    }))).into_response()
}

pub async fn list(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, Error> {
    let file = config_file(&state, &headers, &id).await?;
    let (revision, config) = read_file(&state, &headers, &file).await?;
    Ok(view(&file.path, &revision, &config))
}

#[derive(Deserialize)]
pub struct UpdateManifest {
    revision: String,
    path: String,
    mods: Vec<Value>,
}

fn validate_mods(mods: &[Value]) -> Result<(), Error> {
    if mods.len() > 512 {
        return Err(invalid("The mod list is limited to 512 entries"));
    }
    let mut seen = HashSet::new();
    for entry in mods {
        let id = entry.get("modId").and_then(Value::as_str).unwrap_or("");
        if id.len() != 16
            || !id.bytes().all(|c| c.is_ascii_hexdigit())
            || !seen.insert(id.to_ascii_uppercase())
        {
            return Err(invalid(
                "Each mod needs a unique 16-digit hexadecimal modId",
            ));
        }
        for (key, limit) in [("name", 256), ("version", 64)] {
            if entry.get(key).is_some_and(|v| {
                !v.as_str()
                    .is_some_and(|s| s.len() <= limit && !s.chars().any(char::is_control))
            }) {
                return Err(invalid(
                    "Mod names and versions must be short strings without control characters",
                ));
            }
        }
        if entry.get("required").is_some_and(|v| !v.is_boolean()) {
            return Err(invalid("The required field must be a boolean"));
        }
    }
    Ok(())
}

pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(change): Json<UpdateManifest>,
) -> Result<Response, Error> {
    let file = config_file(&state, &headers, &id).await?;
    validate_mods(&change.mods)?;
    let _guard = state.game_config_locks[file.lock].lock().await;
    let (revision, mut config) = read_file(&state, &headers, &file).await?;
    if change.revision != revision || change.path != file.path {
        return Err(error(
            StatusCode::CONFLICT,
            "stale_config",
            "The server config changed. Reload it before saving.",
        ));
    }
    config["game"]["mods"] = Value::Array(change.mods);
    let mut bytes =
        serde_json::to_vec_pretty(&config).map_err(|_| invalid("Could not encode the config"))?;
    bytes.push(b'\n');
    if bytes.len() > MAX_FILE {
        return Err(invalid("The updated config exceeds 512 KiB"));
    }
    let revision = hex::encode(Sha256::digest(&bytes));
    let request = state
        .http_client
        .post(format!("{}/write", file.url))
        .query(&[("file", &file.path)])
        .header(header::CONTENT_TYPE, "text/plain")
        .body(bytes);
    upstream(panel_request(request, &headers)).await?;
    Ok(view(&file.path, &revision, &config))
}
