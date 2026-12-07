//! Seprator `sepratord` HTTP server library (`axum` + `tokio` + `tower-http`).

pub mod handlers;
pub mod media;
pub mod panel_css;
pub mod state;
pub mod telemetry;

use axum::routing::{get, put};
use axum::Router;
use tower_http::compression::CompressionLayer;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;

pub use state::{AddonOverride, AppState, PanelSettings, PanelThemeMode, ServerConfig};

/// Builds the complete `sepratord` Axum `Router` with CORS and tracing middleware.
pub fn build_router(state: AppState) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .route("/health", get(handlers::health))
        .route("/manifest.json", get(handlers::pwa_manifest))
        .route(
            "/api/seprator/pwa/manifest.json",
            get(handlers::pwa_manifest),
        )
        .route(
            "/api/seprator/theme",
            get(handlers::get_theme).put(handlers::update_theme),
        )
        .route("/api/seprator/theme.css", get(handlers::get_theme_css))
        .route(
            "/api/seprator/panel-settings",
            get(handlers::get_panel_settings).put(handlers::update_panel_settings),
        )
        .route("/api/seprator/client.css", get(handlers::get_client_css))
        .route("/api/seprator/client.js", get(handlers::get_client_js))
        .route(
            "/api/seprator/client/overview",
            get(handlers::client_overview),
        )
        .route("/api/seprator/admin.css", get(handlers::get_admin_css))
        .route("/api/seprator/addons", get(handlers::list_addons))
        .route(
            "/api/seprator/addons/{id}",
            put(handlers::toggle_addon).patch(handlers::toggle_addon),
        )
        .route(
            "/api/seprator/compat/detect",
            get(handlers::compat_detect_get).post(handlers::compat_detect_post),
        )
        .route(
            "/api/seprator/telemetry/stream",
            get(telemetry::telemetry_stream),
        )
        .route("/seprator-media/{*path}", get(media::serve_media))
        .layer(CompressionLayer::new())
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
