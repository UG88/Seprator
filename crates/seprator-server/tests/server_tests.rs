use std::fs;

use axum::body::{to_bytes, Body};
use axum::http::{header, Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::Value;
use tempfile::TempDir;
use tower::ServiceExt;

use seprator_core::{
    AddonStateDto, AddonToggleRequest, CompatDetectResponse, HealthResponse, PanelTarget,
    SepratorTheme, TelemetrySnapshot, ThemeCompileResponse,
};
use seprator_server::{build_router, AppState, PanelSettings, PanelThemeMode, ServerConfig};

fn test_app(media_dir: std::path::PathBuf, panel_root: Option<std::path::PathBuf>) -> axum::Router {
    build_router(AppState::new(ServerConfig {
        bind_addr: "127.0.0.1:0".to_string(),
        panel_root,
        panel_origin: "http://127.0.0.1".to_string(),
        media_dir,
        telemetry_interval_ms: 50,
    }))
}

#[tokio::test]
async fn health_returns_seprator_brand_and_version() {
    let tmp = TempDir::new().unwrap();
    let app = test_app(tmp.path().to_path_buf(), None);

    let res = app
        .oneshot(Request::builder().uri("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();

    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let health: HealthResponse = serde_json::from_slice(&body).unwrap();
    assert_eq!(health.status, "ok");
    assert_eq!(health.product, "Seprator");
    assert_eq!(health.author, "UNTILGAMER (UG88)");
    assert_eq!(health.version, "1.0.0");
    assert_eq!(health.panel_target, None);
}

#[tokio::test]
async fn theme_get_put_and_compiled_css() {
    let tmp = TempDir::new().unwrap();
    let app = test_app(tmp.path().to_path_buf(), Some(tmp.path().to_path_buf()));

    // GET default theme
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/theme")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let mut theme: SepratorTheme = serde_json::from_slice(&body).unwrap();

    // PUT updated theme
    theme.colors.primary = "#38BDF8".to_string();
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/seprator/theme")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(serde_json::to_vec(&theme).unwrap()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let compiled: ThemeCompileResponse = serde_json::from_slice(&body).unwrap();
    assert!(compiled.css.contains("--seprator-primary: #38BDF8"));
    assert!(compiled.v2_tokens_css.contains("--primary:"));
    assert!(tmp.path().join("seprator-theme.json").is_file());

    // Reloaded AppState picks up persisted theme in client.css & admin.css
    let reloaded = test_app(tmp.path().to_path_buf(), Some(tmp.path().to_path_buf()));
    let res = reloaded
        .oneshot(
            Request::builder()
                .uri("/api/seprator/client.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let reloaded_css = String::from_utf8(to_bytes(res.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap();
    assert!(reloaded_css.contains("--seprator-primary: #38BDF8"));

    // GET compiled CSS endpoint
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/theme.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        res.headers().get(header::CONTENT_TYPE).unwrap(),
        "text/css; charset=utf-8"
    );
    let css_bytes = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let css = String::from_utf8(css_bytes.to_vec()).unwrap();
    assert!(css.contains("--seprator-primary: #38BDF8"));

    // GET v2 tokens CSS format
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/theme.css?format=v2")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let v2_bytes = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let v2_css = String::from_utf8(v2_bytes.to_vec()).unwrap();
    assert!(v2_css.contains("--primary:"));

    // Invalid hex color rejected with 422
    theme.colors.text_primary = "not-a-color".to_string();
    let res = app
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/seprator/theme")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(serde_json::to_vec(&theme).unwrap()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn addons_catalog_has_61_items_and_toggles_persist() {
    let tmp = TempDir::new().unwrap();
    let app = test_app(tmp.path().to_path_buf(), None);

    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/addons")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let addons: Vec<AddonStateDto> = serde_json::from_slice(&body).unwrap();
    assert_eq!(addons.len(), 61);

    // Toggle billing addon on with config
    let toggle = AddonToggleRequest {
        enabled: true,
        config: Some(serde_json::json!({ "currency": "USD" })),
    };
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/seprator/addons/billing")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(serde_json::to_vec(&toggle).unwrap()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let updated: AddonStateDto = serde_json::from_slice(&body).unwrap();
    assert_eq!(updated.id, "billing");
    assert!(updated.enabled);
    assert_eq!(updated.config["currency"], "USD");

    // Unknown addon -> 404
    let res = app
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/seprator/addons/nonexistent-addon")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(serde_json::to_vec(&toggle).unwrap()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn compat_detect_identifies_v1_and_v2_fixtures() {
    let tmp = TempDir::new().unwrap();
    let v1_dir = tmp.path().join("panel-v1");
    fs::create_dir_all(v1_dir.join("config")).unwrap();
    fs::write(
        v1_dir.join("composer.json"),
        r#"{"name":"pterodactyl/panel","require":{"laravel/framework":"^10.0"}}"#,
    )
    .unwrap();
    fs::write(v1_dir.join("webpack.config.js"), "module.exports = {};").unwrap();

    let v2_dir = tmp.path().join("panel-v2");
    fs::create_dir_all(v2_dir.join("themes")).unwrap();
    fs::create_dir_all(v2_dir.join("extensions")).unwrap();
    fs::write(
        v2_dir.join("composer.json"),
        r#"{"name":"pterodactyl/panel","require":{"laravel/framework":"^11.0"}}"#,
    )
    .unwrap();
    fs::write(v2_dir.join("vite.config.ts"), "export default {};").unwrap();

    let app = test_app(tmp.path().to_path_buf(), Some(v1_dir.clone()));

    // GET using default configured panel_root (v1)
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/compat/detect")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let v1_resp: CompatDetectResponse = serde_json::from_slice(&body).unwrap();
    assert_eq!(v1_resp.target, Some(PanelTarget::PterodactylV1));
    assert!(!v1_resp.has_vite);

    // POST pointing to v2 fixture
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/seprator/compat/detect")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    serde_json::json!({ "path": v2_dir.display().to_string() }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let v2_resp: CompatDetectResponse = serde_json::from_slice(&body).unwrap();
    assert_eq!(v2_resp.target, Some(PanelTarget::PterodactylV2));
    assert!(v2_resp.has_vite);
    assert!(v2_resp.has_themes_dir);

    // Missing path -> 404
    let missing = tmp.path().join("does-not-exist");
    let res = app
        .oneshot(
            Request::builder()
                .uri(format!(
                    "/api/seprator/compat/detect?path={}",
                    missing.display()
                ))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn telemetry_stream_emits_sse_snapshot() {
    let tmp = TempDir::new().unwrap();
    let app = test_app(tmp.path().to_path_buf(), None);

    let res = app
        .oneshot(
            Request::builder()
                .uri("/api/seprator/telemetry/stream")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(res.status(), StatusCode::OK);
    let ct = res
        .headers()
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap();
    assert!(ct.starts_with("text/event-stream"));

    let mut body = res.into_body();
    let frame = body.frame().await.unwrap().unwrap();
    let data = frame.into_data().unwrap();
    let text = String::from_utf8(data.to_vec()).unwrap();
    assert!(text.contains("event: telemetry"));
    let json_line = text
        .lines()
        .find_map(|l| l.strip_prefix("data: "))
        .expect("SSE data line");
    let snapshot: TelemetrySnapshot = serde_json::from_str(json_line).unwrap();
    assert!(snapshot.cpu_percent >= 0.0 && snapshot.cpu_percent <= 100.0);
    assert!(snapshot.memory_total_bytes > 0);
}

#[tokio::test]
async fn media_serves_immutable_with_etag_and_rejects_traversal() {
    let tmp = TempDir::new().unwrap();
    let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>"#;
    fs::write(tmp.path().join("seprator-mark.svg"), svg).unwrap();

    let app = test_app(tmp.path().to_path_buf(), None);

    // 200 OK with immutable cache + ETag
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/seprator-media/seprator-mark.svg")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        res.headers().get(header::CONTENT_TYPE).unwrap(),
        "image/svg+xml"
    );
    assert_eq!(
        res.headers().get(header::CACHE_CONTROL).unwrap(),
        "public, max-age=31536000, immutable"
    );
    let etag = res
        .headers()
        .get(header::ETAG)
        .unwrap()
        .to_str()
        .unwrap()
        .to_string();

    // 304 Not Modified on matching If-None-Match
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/seprator-media/seprator-mark.svg")
                .header(header::IF_NONE_MATCH, etag)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::NOT_MODIFIED);

    // Path traversal rejected
    let res = app
        .oneshot(
            Request::builder()
                .uri("/seprator-media/../secret.txt")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn pwa_manifest_returns_valid_json() {
    let tmp = TempDir::new().unwrap();
    let app = test_app(tmp.path().to_path_buf(), None);

    let res = app
        .oneshot(
            Request::builder()
                .uri("/manifest.json")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        res.headers().get(header::CONTENT_TYPE).unwrap(),
        "application/manifest+json; charset=utf-8"
    );
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let manifest: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(manifest["name"], "Seprator");
    assert_eq!(manifest["author"], "UNTILGAMER (UG88)");
    assert_eq!(manifest["version"], "1.0.0");
    assert_eq!(manifest["display"], "standalone");
    assert_eq!(manifest["icons"][0]["src"], "/seprator-media/seprator-mark.svg");
}

#[tokio::test]
async fn panel_settings_persist_and_toggle_client_and_admin_css() {
    let tmp = TempDir::new().unwrap();
    let panel_dir = tmp.path().join("panel");
    fs::create_dir_all(&panel_dir).unwrap();
    let app = test_app(tmp.path().to_path_buf(), Some(panel_dir.clone()));

    // Defaults to both "seprator"
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/panel-settings")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let settings: PanelSettings = serde_json::from_slice(&body).unwrap();
    assert_eq!(settings.client_theme, PanelThemeMode::Seprator);
    assert_eq!(settings.admin_theme, PanelThemeMode::Seprator);

    // Client CSS includes #app rules and --seprator-* tokens
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/client.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        res.headers().get(header::CONTENT_TYPE).unwrap(),
        "text/css; charset=utf-8"
    );
    let client_css = String::from_utf8(to_bytes(res.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap();
    assert!(client_css.contains("--seprator-primary:"));
    assert!(client_css.contains("#app"));
    assert!(client_css.contains("FileObjectRow"));
    assert!(client_css.contains("AllocationRow"));
    assert!(client_css.contains("LoginFormContainer"));
    assert!(client_css.contains("@keyframes sepratorFadeUp"));
    assert!(client_css.contains("width: 230px;"));

    // Client JS enhancer is active when client_theme == "seprator"
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/client.js")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        res.headers().get(header::CONTENT_TYPE).unwrap(),
        "application/javascript; charset=utf-8"
    );
    let client_js = String::from_utf8(to_bytes(res.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap();
    assert!(client_js.contains("XSRF-TOKEN"));
    assert!(client_js.contains("/api/client/servers/"));
    assert!(!client_js.contains("Live Studio"));
    assert!(client_js.contains("SubNavigation"));
    assert!(client_js.contains(r#"window.location.pathname !== "/""#));
    assert!(client_js.contains("/seprator-media/seprator-mark.svg"));
    assert!(client_js.contains("el.children.length === 0"));
    assert!(client_js.contains(r#"window.location.assign("/")"#));
    assert!(client_js.contains("seprator:studio-logout"));
    assert!(client_js.contains("seprator:apply-css"));
    assert!(client_js.contains("Preview Blocked"));
    assert!(client_js.contains("#app #logo a"));
    assert!(client_js.contains("Back to Servers"));

    // Admin CSS includes AdminLTE overrides
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/admin.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let admin_css = String::from_utf8(to_bytes(res.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap();
    assert!(admin_css.contains(".content-wrapper"));
    assert!(admin_css.contains(".main-sidebar"));
    assert!(admin_css.contains(".box"));
    assert!(admin_css.contains(".nav-tabs-custom"));
    assert!(admin_css.contains(".select2-container"));
    assert!(admin_css.contains(".btn-group"));

    // Disable both via PUT /api/seprator/panel-settings
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/seprator/panel-settings")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    r#"{"client_theme":"pterodactyl","admin_theme":"pterodactyl"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert!(panel_dir.join("seprator-panel-settings.json").is_file());

    // Client & Admin CSS now return disabled comments
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/client.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let disabled_client = String::from_utf8(to_bytes(res.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap();
    assert_eq!(
        disabled_client.trim(),
        "/* Seprator client theme disabled (Pterodactyl default) */"
    );

    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/admin.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let disabled_admin = String::from_utf8(to_bytes(res.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap();
    assert_eq!(
        disabled_admin.trim(),
        "/* Seprator admin theme disabled (Pterodactyl default) */"
    );

    let res = app
        .oneshot(
            Request::builder()
                .uri("/api/seprator/client.js")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let disabled_js = String::from_utf8(to_bytes(res.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap();
    assert_eq!(
        disabled_js.trim(),
        "/* Seprator client enhancer disabled (Pterodactyl default) */"
    );

    // Reloading AppState from disk preserves persisted settings
    let reloaded = test_app(tmp.path().to_path_buf(), Some(panel_dir));
    let res = reloaded
        .oneshot(
            Request::builder()
                .uri("/api/seprator/panel-settings")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let reloaded_settings: PanelSettings = serde_json::from_slice(&body).unwrap();
    assert_eq!(reloaded_settings.client_theme, PanelThemeMode::Pterodactyl);
    assert_eq!(reloaded_settings.admin_theme, PanelThemeMode::Pterodactyl);
}

#[tokio::test]
async fn gzip_compression_is_applied_when_accepted() {
    let tmp = TempDir::new().unwrap();
    let app = test_app(tmp.path().to_path_buf(), None);

    let res = app
        .oneshot(
            Request::builder()
                .uri("/api/seprator/addons")
                .header(header::ACCEPT_ENCODING, "gzip")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(res.headers().get(header::CONTENT_ENCODING).unwrap(), "gzip");
}

#[tokio::test]
async fn brotli_compression_is_applied_when_accepted() {
    let tmp = TempDir::new().unwrap();
    let app = test_app(tmp.path().to_path_buf(), None);

    let res = app
        .oneshot(
            Request::builder()
                .uri("/api/seprator/addons")
                .header(header::ACCEPT_ENCODING, "br")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(res.headers().get(header::CONTENT_ENCODING).unwrap(), "br");
}

#[tokio::test]
async fn client_overview_fetches_servers_and_resources_concurrently() {
    use axum::routing::get;
    use axum::Json;

    let mock_panel = axum::Router::new()
        .route(
            "/api/client",
            get(|headers: axum::http::HeaderMap| async move {
                let cookie = headers
                    .get(header::COOKIE)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("");
                if !cookie.contains("pterodactyl_session=valid") {
                    return (
                        StatusCode::UNAUTHORIZED,
                        Json(serde_json::json!({ "error": "unauthenticated" })),
                    );
                }
                (
                    StatusCode::OK,
                    Json(serde_json::json!({
                        "object": "list",
                        "data": [
                            { "attributes": { "identifier": "srv-1", "name": "Alpha" } },
                            { "attributes": { "identifier": "srv-2", "name": "Beta" } }
                        ]
                    })),
                )
            }),
        )
        .route(
            "/api/client/servers/{id}/resources",
            get(|axum::extract::Path(id): axum::extract::Path<String>| async move {
                Json(serde_json::json!({
                    "object": "stats",
                    "attributes": {
                        "current_state": "running",
                        "resources": { "cpu_absolute": if id == "srv-1" { 12.5 } else { 44.0 } }
                    }
                }))
            }),
        );

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server_handle = tokio::spawn(async move {
        axum::serve(listener, mock_panel).await.unwrap();
    });

    let tmp = TempDir::new().unwrap();
    let app = build_router(AppState::new(ServerConfig {
        bind_addr: "127.0.0.1:0".to_string(),
        panel_root: None,
        panel_origin: format!("http://{addr}"),
        media_dir: tmp.path().to_path_buf(),
        telemetry_interval_ms: 50,
    }));

    // Unauthenticated -> 401
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/seprator/client/overview")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::UNAUTHORIZED);

    // Authenticated -> 200 with servers + concurrent resources
    let res = app
        .oneshot(
            Request::builder()
                .uri("/api/seprator/client/overview")
                .header(header::COOKIE, "pterodactyl_session=valid")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    let payload: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(payload["servers"]["data"].as_array().unwrap().len(), 2);
    assert_eq!(
        payload["resources"]["srv-1"]["attributes"]["resources"]["cpu_absolute"],
        12.5
    );
    assert_eq!(
        payload["resources"]["srv-2"]["attributes"]["resources"]["cpu_absolute"],
        44.0
    );

    server_handle.abort();
}
