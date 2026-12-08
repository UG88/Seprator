//! Shared authenticated server file operations for game addons.
use crate::{
    handlers::{
        authorize_server, enforce_scope, panel_request, scoped_addon, server_compatibility,
        server_ids,
    },
    AppState,
};
use axum::{
    http::{HeaderMap, StatusCode},
    Json,
};
use reqwest::{Method, RequestBuilder, Url};
use seprator_core::{find_addon, ApiError};
use serde::Deserialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::time::Duration;
pub(super) const TRANSFER_TIMEOUT: Duration = Duration::from_secs(300);
pub(super) type Error = (StatusCode, Json<ApiError>);
pub(super) type Result<T> = std::result::Result<T, Error>;

pub(super) fn error(status: StatusCode, message: impl Into<String>) -> Error {
    (
        status,
        Json(ApiError {
            code: "server_file_operation".into(),
            message: message.into(),
        }),
    )
}
pub(super) fn invalid(message: impl ToString) -> Error {
    error(StatusCode::UNPROCESSABLE_ENTITY, message.to_string())
}
pub(super) fn storage(_: impl std::fmt::Display) -> Error {
    error(
        StatusCode::INTERNAL_SERVER_ERROR,
        "Could not process temporary file data on the sidecar",
    )
}
pub(super) fn conflict(message: &str) -> Error {
    error(StatusCode::CONFLICT, message)
}

#[derive(Deserialize)]
pub(super) struct Envelope<T> {
    pub(super) attributes: T,
}

#[derive(Deserialize, PartialEq, Eq)]
pub(super) struct FileEntry {
    pub(super) name: String,
    pub(super) is_file: bool,
    pub(super) is_symlink: bool,
    pub(super) size: u64,
    pub(super) modified_at: String,
}

pub(super) struct Panel {
    pub(super) state: AppState,
    pub(super) headers: HeaderMap,
    pub(super) base: String,
    pub(super) server: String,
    pub(super) metadata: Value,
}

impl Panel {
    pub(super) async fn open(
        state: AppState,
        headers: HeaderMap,
        id: &str,
        addon: &str,
    ) -> Result<Self> {
        let server = authorize_server(&state, &headers, id).await?;
        if !server_compatibility(&server).supports(addon) {
            return Err(conflict(
                "This operation is unavailable for the current server egg",
            ));
        }
        {
            let settings = state.addons.read().map_err(storage)?;
            enforce_scope(&server, settings.get(addon))?;
            let default = find_addon(addon)
                .expect("registered server addon")
                .default_enabled;
            if !settings.get(addon).map_or(default, |s| s.enabled)
                || !scoped_addon(&settings, &server, addon).map_or(default, |s| s.enabled)
            {
                return Err(error(
                    StatusCode::FORBIDDEN,
                    "Enable the addon globally and on this server",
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
            metadata: server,
        })
    }
    pub(super) fn request(&self, method: Method, route: &str) -> RequestBuilder {
        panel_request(
            self.state
                .http_client
                .request(method, format!("{}/{route}", self.base)),
            &self.headers,
        )
    }
    pub(super) async fn directory(&self, path: &str) -> Result<Vec<FileEntry>> {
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
    pub(super) async fn require_offline(&self, message: &str) -> Result<()> {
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
    pub(super) async fn mutation(&self, method: Method, action: &str, data: Value) -> Result<()> {
        send(
            self.request(method, &format!("files/{action}"))
                .json(&data)
                .timeout(TRANSFER_TIMEOUT),
        )
        .await?;
        Ok(())
    }
    pub(super) async fn signed(&self, action: &str, file: Option<&str>) -> Result<Url> {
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
    pub(super) fn config_lock(&self) -> &tokio::sync::Mutex<()> {
        let index = usize::from(Sha256::digest(self.server.as_bytes())[0])
            % self.state.game_config_locks.len();
        &self.state.game_config_locks[index]
    }
    pub(super) fn permit(&self) -> Result<tokio::sync::OwnedSemaphorePermit> {
        self.state
            .world_transfers
            .clone()
            .try_acquire_owned()
            .map_err(|_| {
                error(
                    StatusCode::TOO_MANY_REQUESTS,
                    "Two file transfers are already active. Retry after one finishes.",
                )
            })
    }
}

pub(super) async fn send(request: RequestBuilder) -> Result<reqwest::Response> {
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
