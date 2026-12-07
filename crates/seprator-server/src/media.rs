//! Static/immutable media handler for `/seprator-media/*`.

use std::path::{Component, Path, PathBuf};

use axum::body::Body;
use axum::extract::{Path as AxumPath, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use sha2::{Digest, Sha256};

use seprator_core::ApiError;

use crate::state::AppState;

/// Serves static media assets with `ETag`, `If-None-Match` (`304`), and `Cache-Control: immutable`.
pub async fn serve_media(
    State(state): State<AppState>,
    AxumPath(raw_path): AxumPath<String>,
    headers: HeaderMap,
) -> Response {
    let Some(rel_path) = sanitize_relative_path(&raw_path) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(ApiError {
                code: "invalid_media_path".to_string(),
                message: "Media path must be a clean relative path".to_string(),
            }),
        )
            .into_response();
    };

    let full_path = state.config.media_dir.join(&rel_path);
    if !full_path.is_file() {
        return (
            StatusCode::NOT_FOUND,
            Json(ApiError {
                code: "media_not_found".to_string(),
                message: format!("Media asset '{}' not found", rel_path.display()),
            }),
        )
            .into_response();
    }

    let bytes = match tokio::fs::read(&full_path).await {
        Ok(b) => b,
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ApiError {
                    code: "media_read_error".to_string(),
                    message: format!("Failed to read media asset: {err}"),
                }),
            )
                .into_response();
        }
    };

    let etag = compute_etag(&bytes);
    if let Some(if_none_match) = headers.get(header::IF_NONE_MATCH).and_then(|v| v.to_str().ok()) {
        if if_none_match == etag || if_none_match == "*" {
            return (
                StatusCode::NOT_MODIFIED,
                [
                    (header::ETAG, etag),
                    (
                        header::CACHE_CONTROL,
                        "public, max-age=31536000, immutable".to_string(),
                    ),
                ],
            )
                .into_response();
        }
    }

    let mime = content_type_for_path(&full_path);
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, HeaderValue::from_static(mime))
        .header(
            header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=31536000, immutable"),
        )
        .header(header::ETAG, etag)
        .body(Body::from(bytes))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

fn sanitize_relative_path(raw: &str) -> Option<PathBuf> {
    if raw.is_empty() || raw.contains('\0') || raw.contains('\\') {
        return None;
    }
    let mut clean = PathBuf::new();
    for comp in Path::new(raw).components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => return None,
        }
    }
    if clean.as_os_str().is_empty() {
        None
    } else {
        Some(clean)
    }
}

fn compute_etag(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let digest = hex::encode(hasher.finalize());
    format!("\"{}\"", &digest[..16])
}

fn content_type_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("ico") => "image/x-icon",
        Some("css") => "text/css; charset=utf-8",
        Some("js" | "mjs") => "application/javascript; charset=utf-8",
        Some("json") => "application/json; charset=utf-8",
        Some("woff2") => "font/woff2",
        _ => "application/octet-stream",
    }
}
