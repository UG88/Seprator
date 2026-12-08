use axum::{
    body::{to_bytes, Body},
    extract::{Query, State},
    http::{header, HeaderMap, Method, Request, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use seprator_server::{build_router, AddonOverride, AppState, ServerConfig};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};
use tower::ServiceExt;
const UID: &str = "11111111-1111-1111-1111-111111111111";
async fn request(app: &Router, path: &str, body: Option<Value>) -> Response {
    let method = if body.is_some() {
        Method::POST
    } else {
        Method::GET
    };
    app.clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/seprator/servers/game/addons/{path}"))
                .method(method)
                .header(header::AUTHORIZATION, "Bearer player")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(body.map(|v| v.to_string()).unwrap_or_default()))
                .unwrap(),
        )
        .await
        .unwrap()
}
async fn value(r: Response) -> Value {
    assert!(r.status().is_success());
    serde_json::from_slice(&to_bytes(r.into_body(), 32768).await.unwrap()).unwrap()
}
#[tokio::test]
async fn players_and_addon_permissions_use_the_authenticated_server() {
    let commands = Arc::new(Mutex::new(Vec::<String>::new()));
    let panel=Router::new().route("/api/client/servers/game",get(||async{Json(json!({"attributes":{"identifier":"game","uuid":UID,"egg":{"name":"Minecraft Paper"},"egg_id":42},"meta":{"user_permissions":["control.console","file.read-content"]}}))}))
      .route("/api/client/account",get(||async{Json(json!({"attributes":{"admin":false}}))}))
      .route("/api/client/servers/game/files/contents",get(|Query(q):Query<HashMap<String,String>>,headers:HeaderMap|async move{
          assert_eq!(headers[header::AUTHORIZATION],"Bearer player");
          match q.get("file").map(String::as_str){
              Some("/usercache.json"|"/ops.json")=>Json(json!([{"uuid":UID,"name":"Alex"}])).into_response(),
              Some("/server.properties")=>"level-name=survival".into_response(),
              Some(p) if p==format!("/survival/stats/{UID}.json")=>Json(json!({"stats":{"minecraft:custom":{"minecraft:jump":18}}})).into_response(),
              _=>StatusCode::NOT_FOUND.into_response()
          }
      }))
      .route("/api/client/servers/game/command",post(|State(cmds):State<Arc<Mutex<Vec<String>>>>,headers:HeaderMap,Json(data):Json<Value>|async move{
          assert_eq!(headers[header::AUTHORIZATION],"Bearer player");cmds.lock().unwrap().push(data["command"].as_str().unwrap().to_owned());StatusCode::NO_CONTENT
      })).with_state(commands.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let task = tokio::spawn(async move { axum::serve(listener, panel).await.unwrap() });
    let tmp = tempfile::tempdir().unwrap();
    let state = AppState::new(ServerConfig {
        panel_root: Some(tmp.path().into()),
        panel_origin: format!("http://{addr}"),
        ..Default::default()
    });
    let app = build_router(state.clone());
    let players = value(request(&app, "minecraft/players", None).await).await;
    assert_eq!(players["players"].as_array().unwrap().len(), 1);
    assert_eq!(players["players"][0]["operator"], true);
    assert_eq!(
        value(request(&app, &format!("minecraft/players/{UID}/stats"), None).await).await
            ["minecraft:jump"],
        18
    );
    assert_eq!(
        request(
            &app,
            "minecraft/players",
            Some(json!({"action":"kick","name":"Alex\nother"}))
        )
        .await
        .status(),
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        request(
            &app,
            "minecraft/players",
            Some(json!({"action":"kick","name":"Alex"}))
        )
        .await
        .status(),
        StatusCode::ACCEPTED
    );
    assert_eq!(*commands.lock().unwrap(), vec!["kick Alex".to_string()]);
    assert_eq!(
        request(&app, "splitter", None).await.status(),
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        value(request(&app, "console-log/assistant", None).await).await["enabled"],
        false
    );
    assert_eq!(
        request(
            &app,
            "console-log/assistant",
            Some(json!({"log":"fixture"}))
        )
        .await
        .status(),
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        request(&app, "minecraft/content/plugins", None)
            .await
            .status(),
        StatusCode::CONFLICT
    );
    state.addons.write().unwrap().insert(
        "minecraft-player-count".into(),
        AddonOverride {
            enabled: true,
            config: json!({"server_compatibility":{"egg_ids":[99]}}),
        },
    );
    assert_eq!(
        request(&app, "minecraft/players", None).await.status(),
        StatusCode::CONFLICT
    );
    task.abort();
}
