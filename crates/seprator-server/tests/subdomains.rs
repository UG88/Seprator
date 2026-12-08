use axum::{
    body::Body,
    extract::Path,
    http::{header, HeaderMap, Method, Request, StatusCode},
    routing::get,
    Json, Router,
};
use seprator_server::{build_router, AppState, ServerConfig};
use serde_json::json;
use tower::ServiceExt;

#[tokio::test]
async fn dns_checks_panel_scope_and_permissions_before_provider_access() {
    let panel=Router::new().route("/api/client/servers/{id}",get(|Path(id):Path<String>,headers:HeaderMap|async move{
        let token=headers.get(header::AUTHORIZATION).ok_or(StatusCode::UNAUTHORIZED)?;
        Ok::<_, StatusCode>(Json(json!({"attributes":{"identifier":id,"uuid":format!("{id}-long"),"egg_id":if id=="blocked"{56}else{42},"server_owner":token=="Bearer owner"},"meta":{"user_permissions":["allocation.read"]}})))
    }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let handle = tokio::spawn(async move { axum::serve(listener, panel).await.unwrap() });
    let tmp = tempfile::tempdir().unwrap();
    std::fs::write(tmp.path().join("seprator-addons.json"),r#"{"subdomain-manager":{"enabled":true,"config":{"server_compatibility":{"egg_ids":[42]}}}}"#).unwrap();
    let app = build_router(AppState::new(ServerConfig {
        panel_origin: format!("http://{addr}"),
        panel_root: Some(tmp.path().into()),
        ..Default::default()
    }));
    for (method, id, token, expected) in [
        (Method::GET, "game", None, StatusCode::UNAUTHORIZED),
        (
            Method::GET,
            "blocked",
            Some("Bearer reader"),
            StatusCode::CONFLICT,
        ),
        (
            Method::POST,
            "game",
            Some("Bearer reader"),
            StatusCode::FORBIDDEN,
        ),
        (
            Method::POST,
            "game",
            Some("Bearer owner"),
            StatusCode::SERVICE_UNAVAILABLE,
        ),
        (
            Method::GET,
            "game",
            Some("Bearer reader"),
            StatusCode::SERVICE_UNAVAILABLE,
        ),
    ] {
        let mut req = Request::builder()
            .method(method)
            .uri(format!("/api/seprator/servers/{id}/addons/subdomains"))
            .header(header::CONTENT_TYPE, "application/json");
        if let Some(token) = token {
            req = req.header(header::AUTHORIZATION, token);
        }
        let res = app
            .clone()
            .oneshot(
                req.body(Body::from(
                    r#"{"subdomain":"demo","domain":1,"allocation":6}"#,
                ))
                .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), expected);
    }
    handle.abort();
}
