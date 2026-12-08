//! Transfers Bedrock Dedicated Server worlds through the authenticated panel and Wings file APIs.
mod archive;
pub mod version;

use self::archive::{valid_segment, WorldTree, MAX_ARCHIVE, MAX_BYTES, TRANSFER_ZIP};
use axum::{
    body::Body,
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use reqwest::{Method, RequestBuilder, Url};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{io::Seek, time::Duration};
use tokio::io::{AsyncSeekExt, AsyncWriteExt};
use tokio_stream::StreamExt;
use tokio_util::io::ReaderStream;
use zip::{write::SimpleFileOptions, ZipWriter};

use crate::handlers::{
    authorize_server, enforce_scope, panel_request, scoped_addon, server_compatibility, server_ids,
};
use crate::AppState;
use seprator_core::{find_addon, ApiError};

const ADDON: &str = "minecraft-bedrock-map-manager";
const TRANSFER_TIMEOUT: Duration = Duration::from_secs(300);
type Error = (StatusCode, Json<ApiError>);
type Result<T> = std::result::Result<T, Error>;

fn error(status: StatusCode, message: impl Into<String>) -> Error {
    (
        status,
        Json(ApiError {
            code: "bedrock_world_transfer".into(),
            message: message.into(),
        }),
    )
}
fn invalid(message: impl ToString) -> Error {
    error(StatusCode::UNPROCESSABLE_ENTITY, message.to_string())
}
fn storage(_: impl std::fmt::Display) -> Error {
    error(
        StatusCode::INTERNAL_SERVER_ERROR,
        "Could not process temporary world data on the sidecar",
    )
}
fn conflict(message: &str) -> Error {
    error(StatusCode::CONFLICT, message)
}

#[derive(Deserialize)]
struct Envelope<T> {
    attributes: T,
}

#[derive(Deserialize, PartialEq, Eq)]
struct FileEntry {
    name: String,
    is_file: bool,
    is_symlink: bool,
    size: u64,
    modified_at: String,
}

struct Panel {
    state: AppState,
    headers: HeaderMap,
    base: String,
    server: String,
}

impl Panel {
    async fn open(state: AppState, headers: HeaderMap, id: &str, addon: &str) -> Result<Self> {
        let server = authorize_server(&state, &headers, id).await?;
        if !server_compatibility(&server).supports(addon) {
            return Err(conflict(
                "This operation requires a Minecraft Bedrock server",
            ));
        }
        {
            let settings = state.addons.read().map_err(storage)?;
            enforce_scope(&server, settings.get(addon))?;
            let default = find_addon(addon)
                .expect("registered Bedrock addon")
                .default_enabled;
            if !settings.get(addon).map_or(default, |s| s.enabled)
                || !scoped_addon(&settings, &server, addon).map_or(default, |s| s.enabled)
            {
                return Err(error(
                    StatusCode::FORBIDDEN,
                    "Enable this Bedrock addon globally and on this server",
                ));
            }
        }
        let identifier = server_ids(&server).0.to_owned();
        let base = format!(
            "{}/api/client/servers/{identifier}",
            state.config.panel_origin.trim_end_matches('/')
        );
        Ok(Self {
            state,
            headers,
            base,
            server: identifier,
        })
    }
    fn request(&self, method: Method, route: &str) -> RequestBuilder {
        panel_request(
            self.state
                .http_client
                .request(method, format!("{}/{route}", self.base)),
            &self.headers,
        )
    }
    async fn directory(&self, path: &str) -> Result<Vec<FileEntry>> {
        #[derive(Deserialize)]
        struct Listing {
            data: Vec<Envelope<FileEntry>>,
        }
        let response = send(
            self.request(Method::GET, "files/list")
                .query(&[("directory", path)]),
        )
        .await?;
        let listing: Listing = response
            .json()
            .await
            .map_err(|_| error(StatusCode::BAD_GATEWAY, "Invalid panel file listing"))?;
        Ok(listing.data.into_iter().map(|v| v.attributes).collect())
    }
    async fn worlds_root(&self) -> Result<bool> {
        match self
            .directory("/")
            .await?
            .into_iter()
            .find(|v| v.name == "worlds")
        {
            None => Ok(false),
            Some(v) if !v.is_file && !v.is_symlink => Ok(true),
            _ => Err(conflict(
                "The worlds path must be a directory on this server",
            )),
        }
    }
    async fn require_offline(&self, message: &str) -> Result<()> {
        let response = send(self.request(Method::GET, "resources")).await?;
        let state: Value = response
            .json()
            .await
            .map_err(|_| error(StatusCode::BAD_GATEWAY, "Invalid panel resource response"))?;
        if state
            .pointer("/attributes/current_state")
            .and_then(Value::as_str)
            != Some("offline")
        {
            return Err(conflict(message));
        }
        Ok(())
    }
    async fn mutation(&self, method: Method, action: &str, data: Value) -> Result<()> {
        send(
            self.request(method, &format!("files/{action}"))
                .json(&data)
                .timeout(TRANSFER_TIMEOUT),
        )
        .await?;
        Ok(())
    }
    async fn signed(&self, action: &str, file: Option<&str>) -> Result<Url> {
        let mut request = self.request(Method::GET, &format!("files/{action}"));
        if let Some(file) = file {
            request = request.query(&[("file", file)]);
        }
        let response: Value = send(request)
            .await?
            .json()
            .await
            .map_err(|_| error(StatusCode::BAD_GATEWAY, "Invalid signed file response"))?;
        response
            .pointer("/attributes/url")
            .and_then(Value::as_str)
            .and_then(|s| Url::parse(s).ok())
            .filter(|u| {
                matches!(u.scheme(), "https" | "http")
                    && u.username().is_empty()
                    && u.password().is_none()
                    && u.host().is_some()
                    && u.query_pairs().any(|(k, v)| k == "token" && !v.is_empty())
            })
            .ok_or_else(|| {
                error(
                    StatusCode::BAD_GATEWAY,
                    "The panel did not issue a signed Wings transfer URL",
                )
            })
    }
    fn config_lock(&self) -> &tokio::sync::Mutex<()> {
        let index = usize::from(Sha256::digest(self.server.as_bytes())[0])
            % self.state.game_config_locks.len();
        &self.state.game_config_locks[index]
    }
    fn permit(&self) -> Result<tokio::sync::OwnedSemaphorePermit> {
        self.state
            .world_transfers
            .clone()
            .try_acquire_owned()
            .map_err(|_| {
                error(
                    StatusCode::TOO_MANY_REQUESTS,
                    "Two world transfers are already active. Retry after one finishes.",
                )
            })
    }
}

async fn send(request: RequestBuilder) -> Result<reqwest::Response> {
    let response = request.send().await.map_err(|_| {
        error(
            StatusCode::BAD_GATEWAY,
            "Could not reach the panel or Wings file endpoint",
        )
    })?;
    if !response.status().is_success() {
        let status = response.status();
        return Err(error(if status.is_redirection() { StatusCode::BAD_GATEWAY } else { status }, format!("Panel or Wings refused the request (HTTP {}). Check the server permissions and limits.",status.as_u16())));
    }
    Ok(response)
}

pub async fn list(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response> {
    let panel = Panel::open(state, headers, &id, ADDON).await?;
    let mut names = Vec::new();
    if panel.worlds_root().await? {
        names = panel
            .directory("/worlds")
            .await?
            .into_iter()
            .filter(|v| !v.is_file && !v.is_symlink && valid_segment(&v.name))
            .map(|v| v.name)
            .collect();
        names.sort();
    }
    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Json(json!({"worlds":names})),
    )
        .into_response())
}

pub async fn import(
    State(state): State<AppState>,
    Path((id, name)): Path<(String, String)>,
    headers: HeaderMap,
    body: Body,
) -> Result<Response> {
    if !valid_segment(&name) {
        return Err(invalid("Choose a valid world folder name"));
    }
    if headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        != Some("application/octet-stream")
    {
        return Err(error(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "Send the .mcworld file as application/octet-stream",
        ));
    }
    let panel = Panel::open(state, headers, &id, ADDON).await?;
    let permit = panel.permit()?;
    let mut file = tokio::fs::File::from_std(tempfile::tempfile().map_err(storage)?);
    tokio::time::timeout(TRANSFER_TIMEOUT, async {
        let mut received = 0;
        let mut chunks = body.into_data_stream();
        while let Some(chunk) = chunks.next().await {
            let bytes = chunk.map_err(|_| invalid("Incomplete world upload"))?;
            received += bytes.len() as u64;
            if received > MAX_ARCHIVE {
                return Err(error(
                    StatusCode::PAYLOAD_TOO_LARGE,
                    "World archive exceeds the transfer limit",
                ));
            }
            file.write_all(&bytes).await.map_err(storage)?;
        }
        file.flush().await.map_err(storage)
    })
    .await
    .map_err(|_| error(StatusCode::REQUEST_TIMEOUT, "World upload timed out"))??;
    let input = file.into_std().await;
    // Once the upload is complete, finish or clean up staging even if the browser disconnects.
    tokio::spawn(async move {
        let _permit = permit;
        let packed = tokio::task::spawn_blocking(move || archive::prepare_import(input))
            .await
            .map_err(storage)?
            .map_err(invalid)?;
        let _guard = panel.config_lock().lock().await;
        if !panel.worlds_root().await? {
            panel
                .mutation(
                    Method::POST,
                    "create-folder",
                    json!({"root":"/","name":"worlds"}),
                )
                .await?;
        }
        ensure_unused(&panel, &name).await?;
        let mut random = [0u8; 16];
        getrandom::fill(&mut random).map_err(storage)?;
        let stage = format!(".seprator-import-{}", hex::encode(random));
        panel
            .mutation(
                Method::POST,
                "create-folder",
                json!({"root":"/worlds","name":stage}),
            )
            .await?;
        if let Err(original) = publish(&panel, &stage, &name, packed).await {
            if panel
                .mutation(
                    Method::POST,
                    "delete",
                    json!({"root":"/worlds","files":[stage]}),
                )
                .await
                .is_err()
            {
                return Err(error(
                    original.0,
                    format!(
                        "{} Check /worlds/{stage} for an incomplete staging folder.",
                        original.1.message
                    ),
                ));
            }
            return Err(original);
        }
        Ok((StatusCode::CREATED, Json(json!({"world":name}))).into_response())
    })
    .await
    .map_err(storage)?
}

async fn ensure_unused(panel: &Panel, name: &str) -> Result<()> {
    let folded = name.to_lowercase();
    if panel
        .directory("/worlds")
        .await?
        .iter()
        .any(|entry| entry.name.to_lowercase() == folded)
    {
        return Err(conflict("A file or world with this name already exists"));
    }
    Ok(())
}

async fn publish(
    panel: &Panel,
    stage: &str,
    name: &str,
    packed: archive::PreparedWorld,
) -> Result<()> {
    let root = format!("/worlds/{stage}");
    let mut upload = panel.signed("upload", None).await?;
    upload.query_pairs_mut().append_pair("directory", &root);
    let size = packed.zip.metadata().map_err(storage)?.len();
    let part =
        reqwest::multipart::Part::stream_with_length(tokio::fs::File::from_std(packed.zip), size)
            .file_name(TRANSFER_ZIP);
    send(
        panel
            .state
            .http_client
            .post(upload)
            .multipart(reqwest::multipart::Form::new().part("files", part))
            .timeout(TRANSFER_TIMEOUT),
    )
    .await?;
    panel
        .mutation(
            Method::POST,
            "decompress",
            json!({"root":root,"file":TRANSFER_ZIP}),
        )
        .await?;
    panel
        .mutation(
            Method::POST,
            "delete",
            json!({"root":root,"files":[TRANSFER_ZIP]}),
        )
        .await?;
    let staged: std::collections::BTreeMap<_, _> = inventory(panel, stage)
        .await?
        .into_iter()
        .filter(|(_, entry)| entry.is_file)
        .map(|(path, entry)| (path, entry.size))
        .collect();
    if staged != packed.files {
        return Err(conflict("Wings did not extract the complete world"));
    }
    ensure_unused(panel, name).await?;
    panel
        .mutation(
            Method::PUT,
            "rename",
            json!({"root":"/worlds","files":[{"from":stage,"to":name}]}),
        )
        .await
}

async fn inventory(panel: &Panel, world: &str) -> Result<Vec<(String, FileEntry)>> {
    let mut dirs = vec![String::new()];
    let mut files = Vec::new();
    let mut tree = WorldTree::default();
    let mut total = 0u64;
    while let Some(dir) = dirs.pop() {
        for entry in panel.directory(&format!("/worlds/{world}/{dir}")).await? {
            if entry.is_symlink || !valid_segment(&entry.name) {
                return Err(invalid("World contains a link or unsupported filename"));
            }
            let path = if dir.is_empty() {
                entry.name.clone()
            } else {
                format!("{dir}/{}", entry.name)
            };
            tree.register(&path, !entry.is_file).map_err(invalid)?;
            if entry.is_file {
                total = total
                    .checked_add(entry.size)
                    .filter(|n| *n <= MAX_BYTES)
                    .ok_or_else(|| invalid("World exceeds the 1 GiB expanded limit"))?;
            } else {
                dirs.push(path.clone());
            }
            files.push((path, entry));
        }
    }
    tree.finish().map_err(invalid)?;
    files.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(files)
}

pub async fn export(
    State(state): State<AppState>,
    Path((id, name)): Path<(String, String)>,
    headers: HeaderMap,
) -> Result<Response> {
    if !valid_segment(&name) {
        return Err(invalid("Invalid world folder name"));
    }
    let panel = Panel::open(state, headers, &id, ADDON).await?;
    let permit = panel.permit()?;
    if !panel.worlds_root().await?
        || !panel
            .directory("/worlds")
            .await?
            .iter()
            .any(|e| e.name == name && !e.is_file && !e.is_symlink)
    {
        return Err(error(StatusCode::NOT_FOUND, "World folder not found"));
    }
    panel
        .require_offline(
            "Stop the server before exporting a world so its LevelDB files are consistent",
        )
        .await?;
    let files = inventory(&panel, &name).await?;
    let mut zip = ZipWriter::new(tempfile::tempfile().map_err(storage)?);
    for (path, entry) in &files {
        if !entry.is_file {
            zip.add_directory(path, SimpleFileOptions::default())
                .map_err(storage)?;
            continue;
        }
        let url = panel
            .signed("download", Some(&format!("/worlds/{name}/{path}")))
            .await?;
        let mut response = send(panel.state.http_client.get(url).timeout(TRANSFER_TIMEOUT)).await?;
        let mut data = tokio::fs::File::from_std(tempfile::tempfile().map_err(storage)?);
        let mut size = 0;
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|_| conflict("Incomplete Wings download"))?
        {
            size += chunk.len() as u64;
            if size > entry.size {
                return Err(conflict("World changed during export"));
            }
            data.write_all(&chunk).await.map_err(storage)?;
        }
        if size != entry.size {
            return Err(conflict("World changed during export"));
        }
        data.rewind().await.map_err(storage)?;
        let file = data.into_std().await;
        let path = path.clone();
        zip = tokio::task::spawn_blocking(move || {
            archive::add_file(&mut zip, &path, file, size)?;
            anyhow::Ok(zip)
        })
        .await
        .map_err(storage)?
        .map_err(invalid)?;
    }
    panel
        .require_offline(
            "Stop the server before exporting a world so its LevelDB files are consistent",
        )
        .await?;
    if files != inventory(&panel, &name).await? {
        return Err(conflict(
            "World changed during export. Retry while it is offline.",
        ));
    }
    let mut output = zip.finish().map_err(storage)?;
    output.rewind().map_err(storage)?;
    let length = output.metadata().map_err(storage)?.len();
    let stream = ReaderStream::new(tokio::fs::File::from_std(output)).map(move |chunk| {
        let _keep_slot = &permit;
        chunk
    });
    let encoded: String = name
        .bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() {
                char::from(b).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect();
    Response::builder()
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .header(
            header::CONTENT_DISPOSITION,
            format!("attachment; filename=\"world.mcworld\"; filename*=UTF-8''{encoded}.mcworld"),
        )
        .header(header::CONTENT_LENGTH, length)
        .body(Body::from_stream(stream))
        .map_err(storage)
}
