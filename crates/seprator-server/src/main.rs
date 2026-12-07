//! `sepratord` — Seprator async sidecar daemon entrypoint.

use std::path::PathBuf;

use seprator_core::{AUTHOR, PRODUCT_NAME, VERSION};
use seprator_server::{build_router, AppState, ServerConfig};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "seprator_server=info,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let bind_addr = std::env::var("SEPRATORD_BIND").unwrap_or_else(|_| "127.0.0.1:8443".to_string());
    let panel_root = std::env::var("SEPRATOR_PANEL_ROOT")
        .ok()
        .filter(|s| !s.is_empty())
        .map(PathBuf::from);
    let panel_origin = std::env::var("SEPRATOR_PANEL_ORIGIN")
        .ok()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "http://127.0.0.1".to_string());
    let media_dir = std::env::var("SEPRATOR_MEDIA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("assets"));

    let config = ServerConfig {
        bind_addr: bind_addr.clone(),
        panel_root,
        panel_origin,
        media_dir,
        telemetry_interval_ms: 1000,
    };

    let state = AppState::new(config);
    let app = build_router(state);

    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    tracing::info!(
        "{} v{} by {} listening on http://{}",
        PRODUCT_NAME,
        VERSION,
        AUTHOR,
        bind_addr
    );

    axum::serve(listener, app).await?;
    Ok(())
}
