//! Authenticated creation and token-only retrieval of short-lived redacted console logs.

use std::io::Write;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use chrono::{SecondsFormat, Utc};
use serde::{Deserialize, Serialize};

use seprator_core::{find_addon, ApiError};

use crate::handlers::{authorize_server, enforce_scope, scoped_addon, server_ids};
use crate::state::{log_shares_path, AppState};

const MAX_LOG_BYTES: usize = 100 * 1024;
const MAX_GLOBAL_SHARES: usize = 1_000;
const MAX_SERVER_SHARES: usize = 20;
const DEFAULT_TTL_HOURS: u64 = 24;

#[derive(Debug, Deserialize)]
pub struct CreateLogShareRequest {
    pub log: String,
    #[serde(default)]
    pub expires_in_hours: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct CreateLogShareResponse {
    pub url: String,
    pub expires_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct LogShareRecord {
    server_id: String,
    expires_at_unix: u64,
    expires_at: String,
    log: String,
}

async fn prepare_log(
    state: &AppState,
    headers: &axum::http::HeaderMap,
    server_id: &str,
    input: &str,
) -> Result<(String, String, Option<String>), (StatusCode, Json<ApiError>)> {
    let server = authorize_server(state, headers, server_id).await?;
    let addon = find_addon("console-log-upload").expect("registered console-log-upload addon");
    let (global_enabled, server_enabled) = {
        let enabled = state
            .addons
            .read()
            .map_err(|_| internal_error("addons_lock_poisoned", "Failed to read addon state"))?;
        enforce_scope(&server, enabled.get(addon.id))?;
        (
            enabled
                .get(addon.id)
                .map(|entry| entry.enabled)
                .unwrap_or(addon.default_enabled),
            scoped_addon(&enabled, &server, addon.id)
                .map(|entry| entry.enabled)
                .unwrap_or(addon.default_enabled),
        )
    };
    if !global_enabled || !server_enabled {
        return Err(api_error(
            StatusCode::FORBIDDEN,
            "addon_disabled",
            "Console Log Upload is disabled for this server",
        ));
    }
    if input.len() > MAX_LOG_BYTES {
        return Err(api_error(
            StatusCode::PAYLOAD_TOO_LARGE,
            "console_log_too_large",
            "Console log shares are limited to 100 KiB",
        ));
    }
    let mut log = redact_log(&sanitize_log(input));
    if log.len() > MAX_LOG_BYTES {
        let mut boundary = MAX_LOG_BYTES;
        while !log.is_char_boundary(boundary) {
            boundary -= 1;
        }
        log.truncate(boundary);
    }
    if log.trim().is_empty() {
        return Err(api_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "empty_console_log",
            "There is no console output to share",
        ));
    }
    let (identifier, uuid) = server_ids(&server);
    Ok((log, identifier.to_owned(), uuid.map(str::to_owned)))
}

pub async fn preview(
    State(state): State<AppState>,
    Path(server_id): Path<String>,
    headers: axum::http::HeaderMap,
    Json(payload): Json<CreateLogShareRequest>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let (log, _, _) = prepare_log(&state, &headers, &server_id, &payload.log).await?;
    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Json(serde_json::json!({ "log": log })),
    )
        .into_response())
}

pub async fn create(
    State(state): State<AppState>,
    Path(server_id): Path<String>,
    headers: axum::http::HeaderMap,
    Json(payload): Json<CreateLogShareRequest>,
) -> Result<Response, (StatusCode, Json<ApiError>)> {
    let (log, server_id, uuid) = prepare_log(&state, &headers, &server_id, &payload.log).await?;
    let ttl_hours = match payload.expires_in_hours.unwrap_or(DEFAULT_TTL_HOURS) {
        1 | 24 | 168 => payload.expires_in_hours.unwrap_or(DEFAULT_TTL_HOURS),
        _ => {
            return Err(api_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "invalid_share_expiry",
                "Choose a share expiry of 1, 24, or 168 hours",
            ))
        }
    };

    let _guard = state.log_share_lock.lock().await;
    let directory = log_shares_path(&state.config);
    tokio::fs::create_dir_all(&directory)
        .await
        .map_err(|err| internal_error("log_share_storage_error", &err.to_string()))?;
    let now = unix_now();
    let (global_count, server_count) =
        cleanup_and_count(&directory, now, &server_id, uuid.as_deref()).await?;
    if server_count >= MAX_SERVER_SHARES {
        return Err(api_error(
            StatusCode::TOO_MANY_REQUESTS,
            "server_share_quota",
            "This server already has 20 active log shares; wait for one to expire",
        ));
    }
    if global_count >= MAX_GLOBAL_SHARES {
        return Err(api_error(
            StatusCode::INSUFFICIENT_STORAGE,
            "share_storage_quota",
            "The log-share storage quota is full",
        ));
    }

    let mut random = [0_u8; 32];
    getrandom::fill(&mut random)
        .map_err(|err| internal_error("share_token_error", &err.to_string()))?;
    let token = hex::encode(random);
    let expiry = Utc::now() + chrono::Duration::hours(ttl_hours as i64);
    let record = LogShareRecord {
        server_id: server_id.to_string(),
        expires_at_unix: now.saturating_add(ttl_hours.saturating_mul(3_600)),
        expires_at: expiry.to_rfc3339_opts(SecondsFormat::Secs, true),
        log,
    };
    let bytes = serde_json::to_vec(&record)
        .map_err(|err| internal_error("share_serialize_error", &err.to_string()))?;
    let path = directory.join(format!("{token}.json"));
    write_private_file(path.clone(), bytes)
        .await
        .map_err(|err| internal_error("log_share_write_error", &err))?;

    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Json(CreateLogShareResponse {
            url: format!("/api/seprator/log-shares/{token}"),
            expires_at: record.expires_at,
        }),
    )
        .into_response())
}

pub async fn get(State(state): State<AppState>, Path(token): Path<String>) -> Response {
    if token.len() != 64
        || !token
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return StatusCode::NOT_FOUND.into_response();
    }
    let path = log_shares_path(&state.config).join(format!("{token}.json"));
    let bytes = match tokio::fs::read(&path).await {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            return StatusCode::NOT_FOUND.into_response()
        }
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    let record: LogShareRecord = match serde_json::from_slice(&bytes) {
        Ok(record) => record,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };
    if record.expires_at_unix <= unix_now() {
        let _ = tokio::fs::remove_file(path).await;
        return StatusCode::GONE.into_response();
    }
    Response::builder()
        .status(StatusCode::OK)
        .header(
            header::CONTENT_TYPE,
            HeaderValue::from_static("text/plain; charset=utf-8"),
        )
        .header(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-store, private"),
        )
        .header(
            header::CONTENT_DISPOSITION,
            HeaderValue::from_static("inline; filename=\"redacted-console.log\""),
        )
        .header(
            "x-content-type-options",
            HeaderValue::from_static("nosniff"),
        )
        .header("referrer-policy", HeaderValue::from_static("no-referrer"))
        .header(
            "content-security-policy",
            HeaderValue::from_static("default-src 'none'; sandbox"),
        )
        .body(Body::from(redact_log(&record.log)))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn cleanup_and_count(
    directory: &std::path::Path,
    now: u64,
    server_id: &str,
    uuid: Option<&str>,
) -> Result<(usize, usize), (StatusCode, Json<ApiError>)> {
    let mut entries = tokio::fs::read_dir(directory)
        .await
        .map_err(|err| internal_error("log_share_storage_error", &err.to_string()))?;
    let mut global_count = 0;
    let mut server_count = 0;
    while let Some(entry) = entries
        .next_entry()
        .await
        .map_err(|err| internal_error("log_share_storage_error", &err.to_string()))?
    {
        if entry.path().extension().and_then(|value| value.to_str()) != Some("json") {
            continue;
        }
        let bytes = match tokio::fs::read(entry.path()).await {
            Ok(bytes) => bytes,
            Err(_) => continue,
        };
        let record = match serde_json::from_slice::<LogShareRecord>(&bytes) {
            Ok(record) => record,
            Err(_) => continue,
        };
        if record.expires_at_unix <= now {
            let _ = tokio::fs::remove_file(entry.path()).await;
            continue;
        }
        global_count += 1;
        if record.server_id == server_id || Some(record.server_id.as_str()) == uuid {
            server_count += 1;
        }
    }
    Ok((global_count, server_count))
}

async fn write_private_file(path: PathBuf, bytes: Vec<u8>) -> Result<(), String> {
    tokio::task::spawn_blocking(move || {
        let mut options = std::fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&path).map_err(|err| err.to_string())?;
        if let Err(err) = file.write_all(&bytes).and_then(|_| file.sync_all()) {
            let _ = std::fs::remove_file(path);
            return Err(err.to_string());
        }
        Ok(())
    })
    .await
    .map_err(|err| err.to_string())?
}

pub(crate) fn sanitize_log(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(character) = chars.next() {
        if character == '\u{1b}' {
            match chars.next() {
                Some('[') => {
                    for code in chars.by_ref() {
                        if ('@'..='~').contains(&code) {
                            break;
                        }
                    }
                }
                Some(']') => {
                    let mut previous_escape = false;
                    for code in chars.by_ref() {
                        if code == '\u{7}' || (previous_escape && code == '\\') {
                            break;
                        }
                        previous_escape = code == '\u{1b}';
                    }
                }
                Some(_) => {}
                None => {}
            }
            continue;
        }
        if character == '\r' {
            continue;
        }
        if character.is_control() && character != '\n' && character != '\t' {
            continue;
        }
        output.push(character);
    }
    output
}

const MASK: &str = "[REDACTED]";

pub(crate) fn redact_log(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut private_key = false;
    for (index, line) in input.lines().enumerate() {
        if index > 0 {
            output.push('\n');
        }
        let folded = line.to_ascii_lowercase();
        if folded.contains("-----begin ") && folded.contains("private key-----") {
            private_key = true;
        }
        if private_key {
            output.push_str(MASK);
            if folded.contains("-----end ") && folded.contains("private key-----") {
                private_key = false;
            }
        } else if let Some(end) = sensitive_prefix_end(&folded) {
            output.push_str(&line[..end]);
            output.push_str(MASK);
        } else {
            output.push_str(line);
        }
    }
    output
}

// Keep the diagnostic prefix. Values can contain whitespace, quotes or multiple
// authentication parameters, so the remainder of a matching line is private.
fn sensitive_prefix_end(line: &str) -> Option<usize> {
    let bytes = line.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if !bytes[i].is_ascii_alphanumeric() && bytes[i] != b'_' {
            i += 1;
            continue;
        }
        let start = i;
        while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
            i += 1;
        }
        let word = &line[start..i];
        let tail = &line[i..];
        if word == "https"
            && [
                "://discord.com/api/webhooks/",
                "://discordapp.com/api/webhooks/",
            ]
            .iter()
            .any(|prefix| tail.starts_with(prefix))
        {
            return Some(start);
        }
        if word == "bearer" && tail.starts_with(char::is_whitespace) {
            return Some(line.len() - tail.trim_start().len());
        }
        let sensitive = matches!(
            word,
            "password"
                | "passwd"
                | "pwd"
                | "token"
                | "secret"
                | "api_key"
                | "apikey"
                | "access_key"
                | "authorization"
                | "cookie"
        ) || word.ends_with("_password")
            || word.ends_with("_secret")
            || word.ends_with("_token")
            || (word == "key" && line[..start].ends_with("api-"));
        if sensitive {
            let rest = tail.trim_start_matches(['"', '\'', '`', ' ', '\t']);
            if rest.starts_with(['=', ':']) {
                return Some(line.len() - rest.len() + 1);
            }
        }
    }
    None
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0)
}

fn api_error(status: StatusCode, code: &str, message: &str) -> (StatusCode, Json<ApiError>) {
    (
        status,
        Json(ApiError {
            code: code.into(),
            message: message.into(),
        }),
    )
}

fn internal_error(code: &str, message: &str) -> (StatusCode, Json<ApiError>) {
    api_error(StatusCode::INTERNAL_SERVER_ERROR, code, message)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn credentials_are_removed_without_losing_adjacent_diagnostics() {
        for (line, expected) in [
            ("送信 Bearer abc", "送信 Bearer [REDACTED]"),
            ("Authorization: Basic YWJj", "Authorization:[REDACTED]"),
            ("Authorization: Bearer abc", "Authorization:[REDACTED]"),
            (
                r#"{"client_secret": "two words"}"#,
                r#"{"client_secret":[REDACTED]"#,
            ),
            ("PASSWORD = 'two words'", "PASSWORD =[REDACTED]"),
            (
                "webhook https://discord.com/api/webhooks/1/a",
                "webhook [REDACTED]",
            ),
        ] {
            let input = format!("before\n{line}\nafter");
            let redacted = redact_log(&input);
            assert_eq!(redacted, format!("before\n{expected}\nafter"));
            assert_eq!(redact_log(&redacted), redacted);
        }
    }

    #[test]
    fn private_key_blocks_and_terminal_formatting_are_handled() {
        let log = "\x1b[31mpassword\x1b[0m=x\n-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----\nready";
        assert_eq!(
            redact_log(&sanitize_log(log)),
            "password=[REDACTED]\n[REDACTED]\n[REDACTED]\n[REDACTED]\nready"
        );
    }
}
