//! Minecraft Java player history, access lists and moderation through the panel client API.
use super::panel::*;
use crate::AppState;
use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
const ADDON: &str = "minecraft-player-count";
fn username(s: &str) -> bool {
    (1..=16).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
}
fn uuid(s: &str) -> bool {
    s.len() == 36
        && s.bytes().enumerate().all(|(i, b)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                b == b'-'
            } else {
                b.is_ascii_hexdigit()
            }
        })
}
async fn file(panel: &Panel, path: &str) -> Result<Option<Vec<u8>>> {
    let request = panel
        .request(Method::GET, "files/contents")
        .query(&[("file", path)])
        .header(header::ACCEPT, "text/plain");
    let mut res = match send(request).await {
        Ok(r) => r,
        Err((StatusCode::NOT_FOUND, _)) => return Ok(None),
        Err(e) => return Err(e),
    };
    let mut bytes = Vec::new();
    while let Some(chunk) = res
        .chunk()
        .await
        .map_err(|_| invalid("Incomplete player data file."))?
    {
        if bytes.len() + chunk.len() > 2 * 1024 * 1024 {
            return Err(error(
                StatusCode::PAYLOAD_TOO_LARGE,
                "Player data file exceeds 2 MiB.",
            ));
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(Some(bytes))
}
pub async fn list(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response> {
    let p = Panel::open(state, headers, &id, ADDON).await?;
    let (cache, ops, allow, bans) = tokio::try_join!(
        file(&p, "/usercache.json"),
        file(&p, "/ops.json"),
        file(&p, "/whitelist.json"),
        file(&p, "/banned-players.json")
    )?;
    let mut players = BTreeMap::new();
    for (data, flag) in [
        (cache, None),
        (ops, Some("operator")),
        (allow, Some("whitelisted")),
        (bans, Some("banned")),
    ] {
        let Some(bytes) = data else { continue };
        let items: Vec<Value> = serde_json::from_slice(&bytes)
            .map_err(|_| invalid("Invalid player list JSON on this server."))?;
        for item in items {
            let (Some(name), Some(id)) = (
                item["name"].as_str().filter(|s| username(s)),
                item["uuid"].as_str().filter(|s| uuid(s)),
            ) else {
                continue;
            };
            let player=players.entry(id.to_ascii_lowercase()).or_insert_with(||json!({"name":name,"uuid":id,"operator":false,"whitelisted":false,"banned":false}));
            if let Some(flag) = flag {
                player[flag] = json!(true);
            }
        }
    }
    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Json(json!({"players":players.into_values().collect::<Vec<_>>()})),
    )
        .into_response())
}
pub async fn stats(
    State(state): State<AppState>,
    Path((id, player)): Path<(String, String)>,
    headers: HeaderMap,
) -> Result<Response> {
    if !uuid(&player) {
        return Err(invalid("Invalid player UUID."));
    }
    let p = Panel::open(state, headers, &id, ADDON).await?;
    let props = file(&p, "/server.properties").await?.unwrap_or_default();
    let text = String::from_utf8_lossy(&props);
    let world = text
        .lines()
        .filter_map(|l| l.trim().strip_prefix("level-name="))
        .next_back()
        .unwrap_or("world")
        .trim();
    if world.is_empty()
        || world.len() > 128
        || world.starts_with('.')
        || world.contains(['/', '\\', ':'])
        || world.chars().any(char::is_control)
    {
        return Err(invalid("Unsupported world directory in server.properties."));
    }
    let bytes = file(
        &p,
        &format!("/{world}/stats/{}.json", player.to_ascii_lowercase()),
    )
    .await?
    .ok_or_else(|| {
        error(
            StatusCode::NOT_FOUND,
            "No saved statistics for this player in the configured world.",
        )
    })?;
    let data: Value =
        serde_json::from_slice(&bytes).map_err(|_| invalid("Invalid player statistics JSON."))?;
    let stats = data["stats"]["minecraft:custom"]
        .as_object()
        .ok_or_else(|| invalid("No Java custom statistics found."))?;
    let filtered: BTreeMap<_, _> = stats
        .iter()
        .filter_map(|(k, v)| v.as_u64().map(|v| (k, v)))
        .collect();
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(filtered)).into_response())
}
#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum Action {
    Kick,
    Ban,
    Pardon,
    WhitelistAdd,
    WhitelistRemove,
    Op,
    Deop,
}
impl Action {
    fn prefix(&self) -> &str {
        match self {
            Self::Kick => "kick",
            Self::Ban => "ban",
            Self::Pardon => "pardon",
            Self::WhitelistAdd => "whitelist add",
            Self::WhitelistRemove => "whitelist remove",
            Self::Op => "op",
            Self::Deop => "deop",
        }
    }
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Command {
    action: Action,
    name: String,
}
pub async fn moderate(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(cmd): Json<Command>,
) -> Result<StatusCode> {
    if !username(&cmd.name) {
        return Err(invalid("Enter a Minecraft Java username."));
    }
    let p = Panel::open(state, headers, &id, ADDON).await?;
    send(
        p.request(Method::POST, "command")
            .json(&json!({"command":format!("{} {}",cmd.action.prefix(),cmd.name)})),
    )
    .await?;
    Ok(StatusCode::ACCEPTED)
}
