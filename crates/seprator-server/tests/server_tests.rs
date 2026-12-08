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
async fn scoped_addons_use_the_panel_egg_and_the_callers_file_permissions() {
    use axum::{
        extract::{Path, Query},
        http::HeaderMap,
        routing::{get, post},
        Json, Router,
    };
    use std::{
        collections::HashMap,
        sync::{Arc, Mutex},
    };
    let file = Arc::new(Mutex::new(String::from(
        r#"{"game":{"mods":[],"passwordAdmin":"fixture-private"}}"#,
    )));
    let reader = file.clone();
    let writer = file.clone();
    let panel = Router::new()
        .route("/api/client/servers/{id}", get(|Path(id): Path<String>, headers: HeaderMap| async move {
            if !headers.contains_key(header::AUTHORIZATION) { return Err(StatusCode::UNAUTHORIZED); }
            let egg = match id.as_str() {
                "armashort" | "arma-long-uuid" | "armablocked" => "Arma Reforger",
                _ => return Err(StatusCode::NOT_FOUND),
            };
            Ok(Json(serde_json::json!({"attributes":{"identifier": if id == "armablocked" { "armablocked" } else { "armashort" }, "uuid":if id == "armablocked" { "blocked-uuid" } else { "arma-long-uuid" }, "egg_id":if id == "armablocked" { 19 } else { 42 },
                "relationships":{"egg":{"attributes":{"name":egg}}}}})))
        }))
        .route("/api/client/servers/armashort/files/contents", get(move |Query(query): Query<HashMap<String,String>>| {
            let reader = reader.clone();
            async move {
                if query.get("file").map(String::as_str) != Some("/config.json") { return Err(StatusCode::NOT_FOUND); }
                Ok(reader.lock().unwrap().clone())
            }
        }))
        .route("/api/client/servers/armashort/files/write", post(move |headers: HeaderMap, content: String| {
            let writer = writer.clone();
            async move {
                if headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()) != Some("Bearer writer") { return StatusCode::FORBIDDEN; }
                *writer.lock().unwrap() = content;
                StatusCode::NO_CONTENT
            }
        }));
    let tmp = TempDir::new().unwrap();
    fs::write(tmp.path().join("seprator-addons.json"), r#"{"arma-reforger-mod-manager":{"enabled":true,"config":{"server_compatibility":{"egg_ids":[42]}}},"server:arma-long-uuid:arma-reforger-mod-manager":{"enabled":true,"config":{}}}"#).unwrap();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let handle = tokio::spawn(async move { axum::serve(listener, panel).await.unwrap() });
    let app = build_router(AppState::new(ServerConfig {
        bind_addr: "127.0.0.1:0".into(),
        panel_root: Some(tmp.path().to_owned()),
        panel_origin: format!("http://{addr}"),
        media_dir: tmp.path().join("media"),
        telemetry_interval_ms: 50,
    }));
    let call = |method: &'static str, path: String, auth: &'static str, body: Value| {
        let app = app.clone();
        async move {
            let mut req = Request::builder()
                .method(method)
                .uri(path)
                .header(header::CONTENT_TYPE, "application/json");
            if !auth.is_empty() {
                req = req.header(header::AUTHORIZATION, auth);
            }
            let response = app
                .oneshot(req.body(Body::from(body.to_string())).unwrap())
                .await
                .unwrap();
            let status = response.status();
            let body = to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
            (status, String::from_utf8(body.to_vec()).unwrap())
        }
    };
    let base = "/api/seprator/servers/armashort/addons";
    let (status, _) = call("GET", base.into(), "", Value::Null).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (_, catalog) = call("GET", base.into(), "Bearer writer", Value::Null).await;
    assert!(catalog.contains("arma-reforger-mod-manager"));
    assert!(!catalog.contains("minecraft-player-count"));
    let (status, _) = call(
        "PUT",
        format!("{base}/minecraft-player-count"),
        "Bearer writer",
        serde_json::json!({"enabled":true}),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    let blocked = "/api/seprator/servers/armablocked/addons";
    let (_, catalog) = call("GET", blocked.into(), "Bearer writer", Value::Null).await;
    assert!(!catalog.contains("arma-reforger-mod-manager"));
    assert_eq!(
        call(
            "GET",
            format!("{blocked}/reforger/mods"),
            "Bearer writer",
            Value::Null
        )
        .await
        .0,
        StatusCode::CONFLICT
    );
    assert_eq!(
        call(
            "PUT",
            format!("{blocked}/arma-reforger-mod-manager"),
            "Bearer writer",
            serde_json::json!({"enabled":true})
        )
        .await
        .0,
        StatusCode::CONFLICT
    );
    let route = format!("{base}/reforger/mods");
    let (status, body) = call("GET", route.clone(), "Bearer writer", Value::Null).await;
    assert_eq!(status, StatusCode::OK);
    assert!(!body.contains("fixture-private"));
    let mut update: Value = serde_json::from_str(&body).unwrap();
    update["mods"] =
        serde_json::json!([{"modId":"12345678abcdef01","version":"1.2.3","required":true}]);
    assert_eq!(
        call("PUT", route.clone(), "Bearer reader", update.clone())
            .await
            .0,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        call("PUT", route.clone(), "Bearer writer", update.clone())
            .await
            .0,
        StatusCode::OK
    );
    assert_eq!(
        call("PUT", route, "Bearer writer", update).await.0,
        StatusCode::CONFLICT
    );
    let saved: Value = serde_json::from_str(&file.lock().unwrap()).unwrap();
    assert_eq!(saved["game"]["passwordAdmin"], "fixture-private");
    assert_eq!(saved["game"]["mods"][0]["version"], "1.2.3");
    let log = serde_json::json!({"log":"ready\nAuthorization: Bearer demo"});
    let (status, body) = call(
        "POST",
        format!("{base}/console-log/preview"),
        "Bearer reader",
        log,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(!body.contains("demo"));
    let review: Value = serde_json::from_str(&body).unwrap();
    assert!(!tmp.path().join("seprator-log-shares").exists());
    let (_, shared) = call(
        "POST",
        format!("{base}/console-log/share"),
        "Bearer reader",
        review.clone(),
    )
    .await;
    let shared: Value = serde_json::from_str(&shared).unwrap();
    let (_, public) = call(
        "GET",
        shared["url"].as_str().unwrap().into(),
        "",
        Value::Null,
    )
    .await;
    assert_eq!(review["log"], public);
    // Turning it off by UUID also disables creation using the short identifier.
    let (status, _) = call(
        "PUT",
        "/api/seprator/servers/arma-long-uuid/addons/console-log-upload".into(),
        "Bearer writer",
        serde_json::json!({"enabled":false}),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        call(
            "POST",
            format!("{base}/console-log/share"),
            "Bearer reader",
            review
        )
        .await
        .0,
        StatusCode::FORBIDDEN
    );
    handle.abort();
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
    let mock_panel = axum::Router::new().route(
        "/api/client/account",
        axum::routing::get(|headers: axum::http::HeaderMap| async move {
            let admin = headers
                .get(header::AUTHORIZATION)
                .and_then(|value| value.to_str().ok())
                == Some("Bearer fixture-admin");
            axum::Json(serde_json::json!({ "attributes": { "admin": admin } }))
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let panel = tokio::spawn(async move { axum::serve(listener, mock_panel).await.unwrap() });
    let config = ServerConfig {
        bind_addr: "127.0.0.1:0".into(),
        panel_root: Some(tmp.path().to_owned()),
        panel_origin: format!("http://{addr}"),
        media_dir: tmp.path().join("media"),
        telemetry_interval_ms: 50,
    };
    let app = build_router(AppState::new(config.clone()));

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
                .header(header::AUTHORIZATION, "Bearer fixture-admin")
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
                .header(header::AUTHORIZATION, "Bearer fixture-admin")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(serde_json::to_vec(&toggle).unwrap()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::NOT_FOUND);
    let loaded = AppState::new(config);
    assert_eq!(
        loaded.addons.read().unwrap()["billing"].config["currency"],
        "USD"
    );
    panel.abort();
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
    let mut url = reqwest::Url::parse("http://localhost/api/seprator/compat/detect").unwrap();
    url.query_pairs_mut().append_pair("path", &missing.to_string_lossy());
    let res = app
        .oneshot(
            Request::builder()
                .uri(format!(
                    "{}?{}", url.path(), url.query().unwrap()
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
            "/api/client/account",
            get(|headers: axum::http::HeaderMap| async move {
                let admin = headers.get(header::COOKIE).and_then(|v| v.to_str().ok())
                    == Some("pterodactyl_session=valid-admin");
                Json(serde_json::json!({"attributes": {"admin": admin}}))
            }),
        )
        .route(
            "/api/client",
            get(|headers: axum::http::HeaderMap, axum::extract::Query(params): axum::extract::Query<std::collections::HashMap<String,String>>| async move {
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
                if let Some(scope) = params.get("type") {
                    assert_eq!(cookie, "pterodactyl_session=valid-admin");
                    let page = params.get("page").map(String::as_str);
                    let ids = match (scope.as_str(), page) {
                        ("admin-all", Some("1")) => vec!["srv-1", "srv-2"],
                        ("admin", Some("1")) => vec!["srv-3"],
                        ("admin-all" | "admin", Some("2")) => vec!["srv-3", "srv-4"],
                        _ => panic!("unexpected server list query"),
                    };
                    return (StatusCode::OK, Json(serde_json::json!({
                        "meta":{"pagination":{"total_pages":2}},
                        "data":ids.into_iter().map(|id|serde_json::json!({"attributes":{"identifier":id}})).collect::<Vec<_>>()
                    })));
                }
                (
                    StatusCode::OK,
                    Json(serde_json::json!({
                        "object": "list",
                        "meta": {"pagination":{"total_pages":2}},
                        "data": if params.get("page").map(String::as_str) == Some("2") {
                            serde_json::json!([{"attributes":{"identifier":"srv-1"}},{"attributes":{"identifier":"srv-2","name":"Beta"}}])
                        } else { serde_json::json!([{"attributes":{"identifier":"srv-1","name":"Alpha"}}]) }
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
        .clone()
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
    assert_eq!(res.headers()[header::CACHE_CONTROL], "private, no-store");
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

    for (scope, ids) in [
        ("admin", vec!["srv-3", "srv-4"]),
        ("admin-all", vec!["srv-1", "srv-2", "srv-3", "srv-4"]),
    ] {
        let request = |cookie| Request::builder()
            .uri(format!("/api/seprator/client/overview?type={scope}"))
            .header(header::COOKIE, cookie)
            .body(Body::empty()).unwrap();
        let denied = app.clone().oneshot(request("pterodactyl_session=valid")).await.unwrap();
        assert_eq!(denied.status(), StatusCode::FORBIDDEN);
        let res = app.clone().oneshot(request("pterodactyl_session=valid-admin")).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let payload: Value = serde_json::from_slice(&to_bytes(res.into_body(), 8192).await.unwrap()).unwrap();
        let actual: Vec<_> = payload["servers"]["data"].as_array().unwrap().iter()
            .map(|item| item["attributes"]["identifier"].as_str().unwrap()).collect();
        assert_eq!(actual, ids);
        assert_eq!(payload["resources"].as_object().unwrap().len(), ids.len());
    }

    server_handle.abort();
}
