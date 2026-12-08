use axum::{
    body::{to_bytes, Body},
    extract::{Request, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Json, Router,
};
use seprator_server::{build_router, AppState, ServerConfig};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashMap},
    io::{Cursor, Read, Write},
    sync::{Arc, Mutex},
};
use tower::ServiceExt;
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

const LEVEL: &[u8] = &[10, 0, 0, 0, 4, 0, 0, 0, 10, 0, 0, 0];
const DATA: &[u8] = b"\0\xfe\x90LevelDB fixture";

fn archive(extra: Option<&str>) -> Vec<u8> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    for (path, bytes) in [("level.dat", LEVEL), ("db/000001.ldb", DATA)] {
        zip.start_file(path, SimpleFileOptions::default()).unwrap();
        zip.write_all(bytes).unwrap();
    }
    if let Some(path) = extra {
        zip.start_file(path, SimpleFileOptions::default()).unwrap();
        zip.write_all(b"other").unwrap();
    }
    zip.finish().unwrap().into_inner()
}

struct Fixture {
    origin: String,
    files: BTreeMap<String, Option<Vec<u8>>>,
    running: bool,
    deny_unpack: bool,
    version: Option<String>,
    version_editable: bool,
    reinstalls: usize,
}

async fn upstream(State(fixture): State<Arc<Mutex<Fixture>>>, request: Request) -> Response {
    let (parts, body) = request.into_parts();
    let bytes = to_bytes(body, 1024 * 1024).await.unwrap();
    let mut f = fixture.lock().unwrap();
    let uri = reqwest::Url::parse(&format!("{}{}", f.origin, parts.uri)).unwrap();
    let q: HashMap<_, _> = uri.query_pairs().into_owned().collect();
    let json_body = serde_json::from_slice::<Value>(&bytes).unwrap_or(Value::Null);
    let field = |k: &str| json_body[k].as_str().unwrap();
    let path = uri.path();
    if path.starts_with("/api/client/") {
        if !parts.headers.contains_key(header::AUTHORIZATION) {
            return StatusCode::UNAUTHORIZED.into_response();
        }
    } else {
        assert!(!parts.headers.contains_key(header::AUTHORIZATION));
        assert_eq!(q["token"], "signed");
    }
    match path {
        "/api/client/servers/bedrock" | "/api/client/servers/paper" => {
            let id = path.rsplit('/').next().unwrap();
            let egg = if id == "bedrock" {
                "Bedrock Dedicated Server"
            } else {
                "Paper"
            };
            Json(json!({"attributes":{"identifier":id,"relationships":{"egg":{"attributes":{"name":egg}}}}})).into_response()
        }
        "/api/client/servers/bedrock/resources" => {
            Json(json!({"attributes":{"current_state":if f.running {"running"} else {"offline"}}}))
                .into_response()
        }
        "/api/client/servers/bedrock/startup" => {
            let variables:Vec<_> = f.version.iter().map(|v| json!({"attributes":{"env_variable":"BEDROCK_VERSION","server_value":v,"is_editable":f.version_editable}})).collect();
            Json(json!({"data":variables})).into_response()
        }
        "/api/client/servers/bedrock/startup/variable" => {
            assert_eq!(json_body["key"], "BEDROCK_VERSION");
            assert_eq!(parts.method, axum::http::Method::PUT);
            f.version = Some(field("value").into());
            StatusCode::OK.into_response()
        }
        "/api/client/servers/bedrock/settings/reinstall" => {
            assert_eq!(parts.method, axum::http::Method::POST);
            if parts.headers[header::AUTHORIZATION] != "Bearer installer" {
                return StatusCode::FORBIDDEN.into_response();
            }
            f.reinstalls += 1;
            StatusCode::ACCEPTED.into_response()
        }
        "/api/client/servers/bedrock/files/list" => {
            let prefix = format!("{}/", q["directory"].trim_end_matches('/'));
            let data: Vec<_> = f.files.iter().filter_map(|(key,data)| {
                let name = key.strip_prefix(&prefix)?;
                (!name.contains('/')).then(|| json!({"attributes":{"name":name,"size":data.as_ref().map_or(0,Vec::len),"is_file":data.is_some(),"is_symlink":false,"modified_at":"fixture"}}))
            }).collect();
            Json(json!({"data":data})).into_response()
        }
        "/api/client/servers/bedrock/files/upload" => {
            Json(json!({"attributes":{"url":format!("{}/upload/file?token=signed",f.origin)}}))
                .into_response()
        }
        "/api/client/servers/bedrock/files/download" => {
            let mut url =
                reqwest::Url::parse(&format!("{}/download/file?token=signed", f.origin)).unwrap();
            url.query_pairs_mut().append_pair("file", &q["file"]);
            Json(json!({"attributes":{"url":url.as_str()}})).into_response()
        }
        "/upload/file" => {
            let boundary = parts.headers[header::CONTENT_TYPE]
                .to_str()
                .unwrap()
                .split("boundary=")
                .nth(1)
                .unwrap();
            let start = bytes.windows(4).position(|w| w == b"\r\n\r\n").unwrap() + 4;
            let end = bytes
                .strip_suffix(format!("\r\n--{boundary}--\r\n").as_bytes())
                .unwrap()
                .len();
            assert!(String::from_utf8_lossy(&bytes[..start])
                .contains("name=\"files\"; filename=\".seprator-import.zip\""));
            f.files.insert(
                format!("{}/.seprator-import.zip", q["directory"]),
                Some(bytes[start..end].to_vec()),
            );
            StatusCode::NO_CONTENT.into_response()
        }
        "/download/file" => f.files[&q["file"]].clone().unwrap().into_response(),
        "/api/client/servers/bedrock/files/create-folder" => {
            f.files.insert(
                format!("{}/{}", field("root").trim_end_matches('/'), field("name")),
                None,
            );
            StatusCode::NO_CONTENT.into_response()
        }
        "/api/client/servers/bedrock/files/decompress" => {
            if f.deny_unpack {
                return StatusCode::FORBIDDEN.into_response();
            }
            let root = field("root");
            let data = f.files[&format!("{root}/{}", field("file"))]
                .clone()
                .unwrap();
            let mut zip = ZipArchive::new(Cursor::new(data)).unwrap();
            for i in 0..zip.len() {
                let mut entry = zip.by_index(i).unwrap();
                let path = format!("{root}/{}", entry.name().unwrap());
                let mut bytes = Vec::new();
                entry.read_to_end(&mut bytes).unwrap();
                f.files
                    .insert(path.rsplit_once('/').unwrap().0.to_owned(), None);
                f.files.insert(path, Some(bytes));
            }
            StatusCode::NO_CONTENT.into_response()
        }
        "/api/client/servers/bedrock/files/delete" => {
            let path = format!(
                "{}/{}",
                field("root"),
                json_body["files"][0].as_str().unwrap()
            );
            f.files
                .retain(|k, _| k != &path && !k.starts_with(&format!("{path}/")));
            StatusCode::NO_CONTENT.into_response()
        }
        "/api/client/servers/bedrock/files/rename" => {
            let rename = &json_body["files"][0];
            let from = format!("/worlds/{}", rename["from"].as_str().unwrap());
            let to = format!("/worlds/{}", rename["to"].as_str().unwrap());
            assert!(!f.files.contains_key(&to));
            for (key, data) in f.files.clone() {
                if key == from || key.starts_with(&format!("{from}/")) {
                    f.files.remove(&key);
                    f.files.insert(format!("{to}{}", &key[from.len()..]), data);
                }
            }
            StatusCode::NO_CONTENT.into_response()
        }
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn setup() -> (
    Router,
    Arc<Mutex<Fixture>>,
    tempfile::TempDir,
    tokio::task::JoinHandle<()>,
) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    let fixture = Arc::new(Mutex::new(Fixture {
        origin: origin.clone(),
        files: BTreeMap::new(),
        running: false,
        deny_unpack: false,
        version: Some("latest".into()),
        version_editable: true,
        reinstalls: 0,
    }));
    let panel = Router::new().fallback(upstream).with_state(fixture.clone());
    let handle = tokio::spawn(async move { axum::serve(listener, panel).await.unwrap() });
    let tmp = tempfile::tempdir().unwrap();
    let app = build_router(AppState::new(ServerConfig {
        bind_addr: "127.0.0.1:0".into(),
        panel_origin: origin,
        panel_root: Some(tmp.path().to_owned()),
        media_dir: tmp.path().join("media"),
        telemetry_interval_ms: 50,
    }));
    (app, fixture, tmp, handle)
}

#[tokio::test]
async fn world_transfer_round_trip_permissions_collisions_and_cleanup() {
    let (app, fixture, _tmp, handle) = setup().await;
    let call = |server: &str, name: &str, body: Option<Vec<u8>>, auth: bool| {
        let method = if body.is_some() { "POST" } else { "GET" };
        let uri = format!("/api/seprator/servers/{server}/addons/bedrock/worlds{name}");
        let mut req = Request::builder()
            .method(method)
            .uri(uri)
            .header(header::CONTENT_TYPE, "application/octet-stream");
        if auth {
            req = req.header(header::AUTHORIZATION, "Bearer fixture");
        }
        app.clone()
            .oneshot(req.body(Body::from(body.unwrap_or_default())).unwrap())
    };
    assert_eq!(
        call("bedrock", "", None, false).await.unwrap().status(),
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call("paper", "", None, true).await.unwrap().status(),
        StatusCode::CONFLICT
    );
    assert_eq!(
        call("bedrock", "/Map", Some(archive(Some("../outside"))), true)
            .await
            .unwrap()
            .status(),
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert!(fixture.lock().unwrap().files.is_empty());
    let imported = call("bedrock", "/Map", Some(archive(None)), true)
        .await
        .unwrap();
    let status = imported.status();
    assert_eq!(
        status,
        StatusCode::CREATED,
        "{}",
        String::from_utf8_lossy(&to_bytes(imported.into_body(), 1024).await.unwrap())
    );
    let listed = call("bedrock", "", None, true).await.unwrap();
    assert_eq!(
        serde_json::from_slice::<Value>(&to_bytes(listed.into_body(), 1024).await.unwrap())
            .unwrap()["worlds"],
        json!(["Map"])
    );
    assert_eq!(
        call("bedrock", "/map", Some(archive(None)), true)
            .await
            .unwrap()
            .status(),
        StatusCode::CONFLICT
    );
    fixture.lock().unwrap().running = true;
    assert_eq!(
        call("bedrock", "/Map", None, true).await.unwrap().status(),
        StatusCode::CONFLICT
    );
    fixture.lock().unwrap().running = false;
    let exported = call("bedrock", "/Map", None, true).await.unwrap();
    assert_eq!(exported.status(), StatusCode::OK);
    let payload = to_bytes(exported.into_body(), 1024 * 1024).await.unwrap();
    let mut zip = ZipArchive::new(Cursor::new(payload)).unwrap();
    let mut bytes = Vec::new();
    zip.by_name("db/000001.ldb")
        .unwrap()
        .read_to_end(&mut bytes)
        .unwrap();
    assert_eq!(bytes, DATA);
    let previous = fixture.lock().unwrap().files.clone();
    fixture.lock().unwrap().deny_unpack = true;
    assert_eq!(
        call("bedrock", "/Second", Some(archive(None)), true)
            .await
            .unwrap()
            .status(),
        StatusCode::FORBIDDEN
    );
    assert_eq!(fixture.lock().unwrap().files, previous);
    handle.abort();
}

#[tokio::test]
async fn version_pin_and_install_use_the_actual_egg_and_panel_permissions() {
    let (app, fixture, _tmp, handle) = setup().await;
    let call = |method: &str, suffix: &str, body: Value, auth: &str| {
        let req = Request::builder()
            .method(method)
            .uri(format!(
                "/api/seprator/servers/bedrock/addons/bedrock/version{suffix}"
            ))
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::AUTHORIZATION, auth)
            .body(Body::from(body.to_string()))
            .unwrap();
        app.clone().oneshot(req)
    };
    let pin = json!({"expected":"latest","version":"1.21.80.3"});
    let view = call("GET", "", Value::Null, "Bearer reader").await.unwrap();
    assert_eq!(
        serde_json::from_slice::<Value>(&to_bytes(view.into_body(), 4096).await.unwrap()).unwrap()
            ["configured"],
        "latest"
    );
    assert_eq!(
        call(
            "PUT",
            "",
            json!({"expected":"latest","version":"invalid"}),
            "Bearer installer"
        )
        .await
        .unwrap()
        .status(),
        StatusCode::UNPROCESSABLE_ENTITY
    );
    fixture.lock().unwrap().version_editable = false;
    assert_eq!(
        call("PUT", "", pin.clone(), "Bearer installer")
            .await
            .unwrap()
            .status(),
        StatusCode::FORBIDDEN
    );
    fixture.lock().unwrap().version_editable = true;
    assert_eq!(
        call("PUT", "", pin.clone(), "Bearer installer")
            .await
            .unwrap()
            .status(),
        StatusCode::OK
    );
    assert_eq!(
        call("PUT", "", pin, "Bearer installer")
            .await
            .unwrap()
            .status(),
        StatusCode::OK
    );
    assert_eq!(
        call(
            "PUT",
            "",
            json!({"expected":"latest","version":"1.21.0"}),
            "Bearer installer"
        )
        .await
        .unwrap()
        .status(),
        StatusCode::CONFLICT
    );
    let install = json!({"expected":"1.21.80.3","confirm_server":"bedrock"});
    fixture.lock().unwrap().running = true;
    assert_eq!(
        call("POST", "/install", install.clone(), "Bearer installer")
            .await
            .unwrap()
            .status(),
        StatusCode::CONFLICT
    );
    fixture.lock().unwrap().running = false;
    assert_eq!(
        call("POST", "/install", install.clone(), "Bearer reader")
            .await
            .unwrap()
            .status(),
        StatusCode::FORBIDDEN
    );
    assert_eq!(fixture.lock().unwrap().reinstalls, 0);
    assert_eq!(
        call("POST", "/install", install, "Bearer installer")
            .await
            .unwrap()
            .status(),
        StatusCode::ACCEPTED
    );
    assert_eq!(fixture.lock().unwrap().reinstalls, 1);
    fixture.lock().unwrap().version = None;
    assert_eq!(
        call("GET", "", Value::Null, "Bearer reader")
            .await
            .unwrap()
            .status(),
        StatusCode::CONFLICT
    );
    handle.abort();
}
