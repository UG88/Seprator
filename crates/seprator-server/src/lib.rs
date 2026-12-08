//! Seprator `sepratord` HTTP server library (`axum` + `tokio` + `tower-http`).

pub mod console_assistant;
pub mod games;
pub mod handlers;
pub mod log_shares;
pub mod media;
pub mod panel_css;
pub mod state;
pub mod subdomains;
pub mod telemetry;

use axum::extract::DefaultBodyLimit;
use axum::routing::{get, post, put};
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
        .route(
            "/api/seprator/servers/{server_id}/addons/minecraft/content/{kind}",
            get(games::content::browse).post(games::content::install),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/minecraft/content/{kind}/{file}",
            axum::routing::delete(games::content::remove).patch(games::content::toggle),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/minecraft/players",
            get(games::players::list).post(games::players::moderate),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/minecraft/players/{uuid}/stats",
            get(games::players::stats),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/console-log/assistant",
            get(console_assistant::availability)
                .post(console_assistant::explain)
                .layer(DefaultBodyLimit::max(100 * 1024)),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/splitter",
            get(games::splitter::list).post(games::splitter::create),
        )
        .route("/health", get(handlers::health))
        .route(
            "/api/seprator/servers/{server_id}/addons/subdomains",
            get(subdomains::list).post(subdomains::create),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/subdomains/{record}",
            axum::routing::patch(subdomains::update).delete(subdomains::delete),
        )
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
        .route("/api/seprator/site-alert", get(handlers::get_site_alert))
        .route("/api/seprator/ads-layout", get(handlers::get_ads_layout))
        .route(
            "/api/seprator/addons/{id}",
            put(handlers::toggle_addon).patch(handlers::toggle_addon),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons",
            get(handlers::list_server_addons),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/console-log/preview",
            post(log_shares::preview).layer(DefaultBodyLimit::max(602 * 1024)),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/console-log/share",
            post(log_shares::create).layer(DefaultBodyLimit::max(602 * 1024)),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/{id}",
            put(handlers::toggle_server_addon).patch(handlers::toggle_server_addon),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/bedrock/version",
            get(games::bedrock::version::get).put(games::bedrock::version::pin),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/bedrock/version/install",
            post(games::bedrock::version::install),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/bedrock/worlds",
            get(games::bedrock::list),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/bedrock/worlds/{name}",
            get(games::bedrock::export).post(games::bedrock::import),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/reforger/mods",
            get(games::reforger::list)
                .put(games::reforger::update)
                .layer(DefaultBodyLimit::max(256 * 1024)),
        )
        .route(
            "/api/seprator/servers/{server_id}/addons/minecraft/status",
            get(handlers::minecraft_server_status),
        )
        .route(
            "/api/seprator/compat/detect",
            get(handlers::compat_detect_get).post(handlers::compat_detect_post),
        )
        .route(
            "/api/seprator/telemetry/stream",
            get(telemetry::telemetry_stream),
        )
        .route("/api/seprator/log-shares/{token}", get(log_shares::get))
        .route("/seprator-media/{*path}", get(media::serve_media))
        .layer(CompressionLayer::new())
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
