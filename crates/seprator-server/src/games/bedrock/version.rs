//! Bedrock eggs that use BEDROCK_VERSION in their panel installer.
use super::*;
use crate::handlers::authorize_server;
use serde::{Deserialize, Serialize};

const VERSION_ADDON: &str = "minecraft-bedrock-version-changer";
const VARIABLE: &str = "BEDROCK_VERSION";

#[derive(Deserialize, Serialize)]
struct Version {
    configured: String,
    editable: bool,
}

#[derive(Deserialize)]
pub struct Change {
    expected: String,
    version: String,
}

#[derive(Deserialize)]
pub struct Install {
    expected: String,
    confirm_server: String,
}

fn valid(value: &str) -> bool {
    if value == "latest" {
        return true;
    }
    let mut count = 0;
    for component in value.split('.') {
        if component.is_empty()
            || component.len() > 6
            || !component.bytes().all(|b| b.is_ascii_digit())
        {
            return false;
        }
        count += 1;
    }
    (3..=4).contains(&count)
}

async fn current(panel: &Panel) -> Result<Version> {
    let response = send(panel.request(Method::GET, "startup")).await?;
    let startup: Value = response
        .json()
        .await
        .map_err(|_| error(StatusCode::BAD_GATEWAY, "Invalid panel startup response"))?;
    let vars = startup["data"]
        .as_array()
        .ok_or_else(|| error(StatusCode::BAD_GATEWAY, "Expected panel startup variables"))?;
    let entry = vars
        .iter()
        .filter_map(|item| item.get("attributes"))
        .find(|v| v["env_variable"] == VARIABLE)
        .ok_or_else(|| {
            conflict("This egg must expose BEDROCK_VERSION and use it in the installation script")
        })?;
    let value = entry["server_value"]
        .as_str()
        .or_else(|| entry["default_value"].as_str())
        .unwrap_or("");
    Ok(Version {
        configured: value.to_owned(),
        editable: entry["is_editable"].as_bool().unwrap_or(false),
    })
}

fn view(version: Version) -> Response {
    ([(header::CACHE_CONTROL, "no-store")], Json(version)).into_response()
}

pub async fn get(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response> {
    let panel = Panel::open(state, headers, &id, VERSION_ADDON).await?;
    Ok(view(current(&panel).await?))
}

pub async fn pin(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(change): Json<Change>,
) -> Result<Response> {
    let panel = Panel::open(state, headers, &id, VERSION_ADDON).await?;
    if !valid(&change.version) {
        return Err(invalid(
            "Use latest or a three- or four-part numeric Bedrock version",
        ));
    }
    let _guard = panel.config_lock().lock().await;
    let existing = current(&panel).await?;
    if !existing.editable {
        return Err(error(
            StatusCode::FORBIDDEN,
            "The egg marks BEDROCK_VERSION read-only",
        ));
    }
    if existing.configured == change.version {
        return Ok(view(existing));
    }
    if existing.configured != change.expected {
        return Err(conflict(
            "The version pin changed. Reload the setting before saving.",
        ));
    }
    send(
        panel
            .request(Method::PUT, "startup/variable")
            .json(&json!({"key":VARIABLE,"value":change.version})),
    )
    .await?;
    let saved = current(&panel).await?;
    if saved.configured != change.version {
        return Err(conflict(
            "The panel did not retain the requested version. Reload the setting.",
        ));
    }
    Ok(view(saved))
}

pub async fn install(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(request): Json<Install>,
) -> Result<Response> {
    let panel = Panel::open(state, headers, &id, VERSION_ADDON).await?;
    if request.confirm_server != panel.server {
        return Err(invalid("Confirm the selected server before reinstalling"));
    }
    let _guard = panel.config_lock().lock().await;
    let server = authorize_server(&panel.state, &panel.headers, &panel.server).await?;
    let attrs = server.get("attributes").unwrap_or(&server);
    if attrs["is_installing"] == true
        || attrs["is_suspended"] == true
        || attrs["status"].as_str().is_some_and(|s| !s.is_empty())
    {
        return Err(conflict("This server already has a panel operation or restriction. Check its status before reinstalling."));
    }
    panel
        .require_offline("Stop the server before running its Bedrock installer")
        .await?;
    let existing = current(&panel).await?;
    if !valid(&existing.configured) || existing.configured != request.expected {
        return Err(conflict(
            "The saved version must match the version you confirmed. Reload the setting.",
        ));
    }
    let response = panel.request(Method::POST,"settings/reinstall").send().await.map_err(|_| {
        error(StatusCode::BAD_GATEWAY,"The panel did not confirm the reinstall request. Check installation activity before retrying.")
    })?;
    if !response.status().is_success() {
        return Err(error(response.status(),"The panel refused the reinstall request. Check server status and reinstall permission."));
    }
    Ok((
        StatusCode::ACCEPTED,
        Json(json!({"configured":existing.configured,"status":"accepted"})),
    )
        .into_response())
}
