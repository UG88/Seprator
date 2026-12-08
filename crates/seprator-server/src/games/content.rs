//! Modrinth release search and verified JAR installation for Minecraft Java servers.
use super::panel::*;
use crate::AppState;
use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha512};
use tokio::io::{AsyncSeekExt, AsyncWriteExt};

const MODS: &str = "minecraft-mod-installer";
const PLUGINS: &str = "minecraft-plugin-installer";
const API: &str = "https://api.modrinth.com/v2";
const MAX_JAR: u64 = 128 * 1024 * 1024;

fn valid_id(s: &str) -> bool {
    (1..=32).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_alphanumeric())
}
#[derive(Deserialize, Clone)]
#[serde(deny_unknown_fields)]
struct Profile {
    loader: String,
    game_version: String,
    server_compatibility: Value,
}
impl Profile {
    fn validate(&self, addon: &str) -> Result<()> {
        let allowed = if addon == MODS {
            &["fabric", "forge", "neoforge", "quilt"][..]
        } else {
            &[
                "paper",
                "purpur",
                "spigot",
                "bukkit",
                "velocity",
                "waterfall",
                "bungeecord",
                "sponge",
            ][..]
        };
        if !allowed.contains(&self.loader.as_str())
            || self.game_version.is_empty()
            || self.game_version.len() > 32
            || !self
                .game_version
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_'))
        {
            return Err(invalid(
                "Choose a supported loader and exact Minecraft version.",
            ));
        }
        super::scope::validate(&self.server_compatibility).map_err(invalid)?;
        if !["egg_ids", "nest_ids"].iter().any(|k| {
            self.server_compatibility[*k]
                .as_array()
                .is_some_and(|a| !a.is_empty())
        }) {
            return Err(invalid(
                "Each loader profile needs an egg or nest restriction.",
            ));
        }
        Ok(())
    }
}
pub(crate) fn validate(config: &Value, addon: &str, global: bool) -> Result<()> {
    if let Some(raw) = config.get("profiles") {
        if !global {
            return Err(invalid("Set loader profiles in global addon settings."));
        }
        let profiles: Vec<Profile> =
            serde_json::from_value(raw.clone()).map_err(|_| invalid("Invalid loader profiles."))?;
        if profiles.len() > 64 {
            return Err(invalid("Choose up to 64 loader profiles."));
        }
        for p in profiles {
            p.validate(addon)?;
        }
    }
    Ok(())
}
struct Installer {
    panel: Panel,
    profile: Profile,
    dir: &'static str,
    api: String,
    cdn: String,
}
impl Installer {
    async fn open(state: AppState, headers: HeaderMap, id: &str, kind: &str) -> Result<Self> {
        let (addon, dir) = match kind {
            "mods" => (MODS, "mods"),
            "plugins" => (PLUGINS, "plugins"),
            _ => return Err(error(StatusCode::NOT_FOUND, "Unknown installer.")),
        };
        let panel = Panel::open(state, headers, id, addon).await?;
        let profiles: Vec<Profile> = {
            let settings = panel.state.addons.read().map_err(storage)?;
            serde_json::from_value(
                settings
                    .get(addon)
                    .and_then(|s| s.config.get("profiles"))
                    .cloned()
                    .unwrap_or(json!([])),
            )
            .map_err(|_| invalid("Invalid global loader profiles."))?
        };
        let mut matches = profiles.into_iter().filter(|p| {
            super::scope::matches(
                &panel.metadata,
                Some(&json!({"server_compatibility":p.server_compatibility})),
            )
        });
        let profile = matches
            .next()
            .ok_or_else(|| conflict("Configure a global loader profile for this egg or nest."))?;
        profile.validate(addon)?;
        if matches.next().is_some() {
            return Err(conflict("Multiple loader profiles match this server."));
        }
        Ok(Self {
            panel,
            profile,
            dir,
            api: API.to_owned(),
            cdn: "https://cdn.modrinth.com".to_owned(),
        })
    }
    fn get(&self, path: &str) -> reqwest::RequestBuilder {
        self.panel
            .state
            .http_client
            .get(format!("{}/{path}", self.api))
            .header(
                header::USER_AGENT,
                concat!(
                    "Seprator/",
                    env!("CARGO_PKG_VERSION"),
                    " (https://github.com/UNTILGAMER/Seprator)"
                ),
            )
    }
    async fn json(&self, req: reqwest::RequestBuilder) -> Result<Value> {
        let mut res = req
            .send()
            .await
            .map_err(|_| error(StatusCode::BAD_GATEWAY, "Modrinth is unreachable."))?;
        if !res.status().is_success() {
            return Err(error(
                if res.status().is_client_error() {
                    res.status()
                } else {
                    StatusCode::BAD_GATEWAY
                },
                "Modrinth rejected the request.",
            ));
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = res
            .chunk()
            .await
            .map_err(|_| invalid("Incomplete Modrinth response."))?
        {
            if bytes.len() + chunk.len() > 4 * 1024 * 1024 {
                return Err(invalid("Modrinth response exceeds the transfer limit."));
            }
            bytes.extend_from_slice(&chunk);
        }
        serde_json::from_slice(&bytes).map_err(|_| invalid("Invalid Modrinth metadata."))
    }
    async fn inventory(&self) -> Result<Option<Vec<FileEntry>>> {
        let root = self.panel.directory("/").await?;
        match root.into_iter().find(|entry| entry.name == self.dir) {
            None => Ok(None),
            Some(entry) if entry.is_file || entry.is_symlink => Err(conflict(
                "The install destination must be a real directory.",
            )),
            Some(_) => Ok(Some(self.panel.directory(&format!("/{}", self.dir)).await?)),
        }
    }
    async fn install(&self, version: &str) -> Result<()> {
        if !valid_id(version) {
            return Err(invalid("Invalid Modrinth release ID."));
        }
        let _permit = self.panel.permit()?;
        let release = self.json(self.get(&format!("version/{version}"))).await?;
        if release["id"] != version || !self.compatible(&release) {
            return Err(conflict(
                "Choose a listed release matching the configured loader and version.",
            ));
        }
        let project = release["project_id"]
            .as_str()
            .filter(|s| valid_id(s))
            .ok_or_else(|| invalid("Invalid Modrinth project ID."))?;
        let info = self.json(self.get(&format!("project/{project}"))).await?;
        if info["id"] != project
            || info["project_type"] != "mod"
            || !matches!(info["server_side"].as_str(), Some("optional" | "required"))
        {
            return Err(invalid(
                "This project does not support server-side JAR installation.",
            ));
        }
        let file = release["files"]
            .as_array()
            .and_then(|files| {
                files.iter().find(|f| f["primary"] == true).or_else(|| {
                    if files.len() == 1 {
                        files.first()
                    } else {
                        None
                    }
                })
            })
            .ok_or_else(|| invalid("No primary JAR found."))?;
        let url = file["url"]
            .as_str()
            .and_then(|s| reqwest::Url::parse(s).ok())
            .filter(|u| {
                u.origin().ascii_serialization() == self.cdn
                    && u.username().is_empty()
                    && u.password().is_none()
                    && u.path().starts_with(&format!("/data/{project}/"))
                    && u.path().ends_with(".jar")
            })
            .ok_or_else(|| invalid("Unsupported Modrinth JAR source."))?;
        let size = file["size"]
            .as_u64()
            .filter(|n| (1..=MAX_JAR).contains(n))
            .ok_or_else(|| invalid("JAR must be 1 byte to 128 MiB."))?;
        let hash = file["hashes"]["sha512"]
            .as_str()
            .filter(|s| s.len() == 128 && s.bytes().all(|b| b.is_ascii_hexdigit()))
            .ok_or_else(|| invalid("Missing SHA-512 digest."))?;
        let _lock = self.panel.config_lock().lock().await;
        self.panel
            .require_offline("Stop the server before installing a JAR.")
            .await?;
        let inventory = self.inventory().await?;
        let name = format!("seprator-{project}-{version}.jar");
        let existing = inventory.as_deref().unwrap_or_default();
        if existing.iter().any(|f| {
            managed_name(f.name.strip_suffix(".disabled").unwrap_or(&f.name))
                .is_some_and(|(id, _)| id == project)
        }) {
            return Err(conflict("A managed release of this project is already installed. Remove it before installing another version."));
        }
        for dep in release["dependencies"]
            .as_array()
            .ok_or_else(|| invalid("Incomplete dependency metadata."))?
        {
            let present = existing
                .iter()
                .filter(|f| f.is_file && !f.is_symlink)
                .filter_map(|f| managed_name(&f.name))
                .any(|(p, v)| {
                    dep["project_id"].as_str().is_none_or(|s| s == p)
                        && dep["version_id"].as_str().is_none_or(|s| s == v)
                        && (dep["project_id"].is_string() || dep["version_id"].is_string())
                });
            if dep["dependency_type"] == "required" && !present {
                return Err(conflict(&format!(
                    "Install the required Modrinth dependency {} first.",
                    dep["project_id"]
                        .as_str()
                        .or(dep["version_id"].as_str())
                        .unwrap_or("(unspecified)")
                )));
            }
            if dep["dependency_type"] == "incompatible" && present {
                return Err(conflict("An incompatible managed dependency is installed."));
            }
        }
        let mut res = self
            .panel
            .state
            .http_client
            .get(url)
            .timeout(TRANSFER_TIMEOUT)
            .send()
            .await
            .map_err(|_| error(StatusCode::BAD_GATEWAY, "Could not download the JAR."))?;
        if !res.status().is_success() {
            return Err(error(
                StatusCode::BAD_GATEWAY,
                "Modrinth CDN rejected the download.",
            ));
        }
        let mut tmp = tokio::fs::File::from_std(tempfile::tempfile().map_err(storage)?);
        let mut digest = Sha512::new();
        let mut length = 0u64;
        while let Some(chunk) = res
            .chunk()
            .await
            .map_err(|_| invalid("Incomplete JAR download."))?
        {
            length += chunk.len() as u64;
            if length > size {
                return Err(invalid("JAR exceeds the published size."));
            }
            digest.update(&chunk);
            tmp.write_all(&chunk).await.map_err(storage)?;
        }
        if length != size || !hex::encode(digest.finalize()).eq_ignore_ascii_case(hash) {
            return Err(invalid("JAR integrity check failed."));
        }
        tmp.flush().await.map_err(storage)?;
        tmp.rewind().await.map_err(storage)?;
        let file = tmp.into_std().await;
        let loader = self.profile.loader.clone();
        let checked = tokio::task::spawn_blocking(move || inspect_jar(file, &loader))
            .await
            .map_err(storage)??;
        let tmp = tokio::fs::File::from_std(checked);
        if inventory.is_none() {
            self.panel
                .mutation(
                    Method::POST,
                    "create-folder",
                    json!({"root":"/","name":self.dir}),
                )
                .await?;
        }
        let root = format!("/{}", self.dir);
        let mut signed = self.panel.signed("upload", None).await?;
        signed.query_pairs_mut().append_pair("directory", &root);
        let mut random = [0; 16];
        getrandom::fill(&mut random).map_err(storage)?;
        let stage = format!(".seprator-{}.part", hex::encode(random));
        let part = reqwest::multipart::Part::stream_with_length(tmp, size).file_name(stage.clone());
        let upload = async {
            send(
                self.panel
                    .state
                    .http_client
                    .post(signed)
                    .multipart(reqwest::multipart::Form::new().part("files", part))
                    .timeout(TRANSFER_TIMEOUT),
            )
            .await?;
            let entries = self.panel.directory(&root).await?;
            if entries.iter().any(|f| f.name == name)
                || !entries
                    .iter()
                    .any(|f| f.name == stage && f.is_file && !f.is_symlink && f.size == size)
            {
                return Err(conflict("The staged file or destination changed."));
            }
            self.panel
                .require_offline("Stop the server before publishing the verified JAR.")
                .await?;
            self.panel
                .mutation(
                    Method::PUT,
                    "rename",
                    json!({"root":root,"files":[{"from":stage,"to":name}]}),
                )
                .await
        }
        .await;
        if upload.is_err() {
            let _ = self
                .panel
                .mutation(Method::POST, "delete", json!({"root":root,"files":[stage]}))
                .await;
        }
        upload
    }
    fn compatible(&self, r: &Value) -> bool {
        r["version_type"] == "release"
            && r["status"] == "listed"
            && r["loaders"]
                .as_array()
                .is_some_and(|a| a.iter().any(|v| v == &self.profile.loader))
            && r["game_versions"]
                .as_array()
                .is_some_and(|a| a.iter().any(|v| v == &self.profile.game_version))
    }
}
// Verify the archive structure before it reaches the game directory.
fn inspect_jar(mut file: std::fs::File, loader: &str) -> Result<std::fs::File> {
    use std::io::Seek;
    let mut archive = zip::ZipArchive::new(&mut file)
        .map_err(|_| invalid("Downloaded file is not a readable JAR archive."))?;
    if archive.is_empty() || archive.len() > 65536 {
        return Err(invalid("Unsupported JAR entry count."));
    }
    let mut expanded = 0u64;
    let mut descriptor = false;
    let manifests: &[&str] = match loader {
        "fabric" => &["fabric.mod.json"],
        "quilt" => &["quilt.mod.json", "fabric.mod.json"],
        "forge" => &["META-INF/mods.toml", "mcmod.info", "META-INF/MANIFEST.MF"],
        "neoforge" => &["META-INF/neoforge.mods.toml", "META-INF/mods.toml"],
        "paper" | "purpur" => &["paper-plugin.yml", "plugin.yml"],
        "bukkit" | "spigot" => &["plugin.yml"],
        "velocity" => &["velocity-plugin.json"],
        "waterfall" | "bungeecord" => &["bungee.yml", "plugin.yml"],
        "sponge" => &["META-INF/sponge_plugins.json", "mcmod.info"],
        _ => return Err(invalid("Unsupported loader.")),
    };
    for index in 0..archive.len() {
        let entry = archive
            .by_index_raw(index)
            .map_err(|_| invalid("Invalid JAR entry."))?;
        let name = entry
            .name()
            .map_err(|_| invalid("Invalid JAR entry name."))?;
        if entry.enclosed_name().is_none()
            || entry.encrypted()
            || name.contains('\\')
            || entry.is_symlink()
        {
            return Err(invalid("Unsupported JAR entry path."));
        }
        expanded = expanded.saturating_add(entry.size());
        if expanded > 768 * 1024 * 1024 {
            return Err(invalid("JAR expanded size exceeds the limit."));
        }
        descriptor |= entry.is_file() && entry.size() > 0 && manifests.contains(&name.as_ref());
    }
    if !descriptor {
        return Err(invalid("The JAR lacks metadata for this server loader."));
    }
    drop(archive);
    file.rewind().map_err(storage)?;
    Ok(file)
}

fn managed_name(s: &str) -> Option<(&str, &str)> {
    let (project, version) = s
        .strip_prefix("seprator-")?
        .strip_suffix(".jar")?
        .split_once('-')?;
    (valid_id(project) && valid_id(version)).then_some((project, version))
}
#[derive(Deserialize)]
pub struct Browse {
    q: Option<String>,
    project: Option<String>,
}
pub async fn browse(
    State(state): State<AppState>,
    Path((id, kind)): Path<(String, String)>,
    headers: HeaderMap,
    Query(q): Query<Browse>,
) -> Result<Response> {
    let i = Installer::open(state, headers, &id, &kind).await?;
    let result = if let Some(project) = q.project {
        if !valid_id(&project) {
            return Err(invalid("Invalid project ID."));
        }
        let releases = i
            .json(i.get(&format!("project/{project}/version")).query(&[
                ("loaders", json!([i.profile.loader]).to_string()),
                ("game_versions", json!([i.profile.game_version]).to_string()),
            ]))
            .await?;
        json!({"versions":releases.as_array().ok_or_else(||invalid("Invalid release list."))?.iter().filter(|r|i.compatible(r)).take(40).map(|r|json!({"id":r["id"],"name":r["version_number"]})).collect::<Vec<_>>()})
    } else if let Some(q) = q.q {
        if q.len() > 128 {
            return Err(invalid("Search accepts up to 128 bytes."));
        }
        let facets = json!([
            ["project_type:mod"],
            [format!("categories:{}", i.profile.loader)],
            [format!("versions:{}", i.profile.game_version)],
            ["server_side:required", "server_side:optional"]
        ])
        .to_string();
        let data = i
            .json(i.get("search").query(&[
                ("query", q.as_str()),
                ("facets", &facets),
                ("limit", "20"),
            ]))
            .await?;
        json!({"projects":data["hits"].as_array().ok_or_else(||invalid("Invalid search results."))?.iter().map(|r|json!({"id":r["project_id"],"name":r["title"]})).collect::<Vec<_>>()})
    } else {
        let mut files = i
            .inventory()
            .await?
            .unwrap_or_default()
            .into_iter()
            .filter(|f| {
                f.is_file
                    && !f.is_symlink
                    && (f.name.ends_with(".jar")
                        || f.name
                            .strip_suffix(".disabled")
                            .and_then(managed_name)
                            .is_some())
            })
            .map(|f| f.name)
            .collect::<Vec<_>>();
        files.sort();
        json!({"loader":i.profile.loader,"game_version":i.profile.game_version,"files":files})
    };
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(result)).into_response())
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Install {
    version: String,
}
pub async fn install(
    State(state): State<AppState>,
    Path((id, kind)): Path<(String, String)>,
    headers: HeaderMap,
    Json(data): Json<Install>,
) -> Result<StatusCode> {
    let i = Installer::open(state, headers, &id, &kind).await?;
    tokio::spawn(async move { i.install(&data.version).await })
        .await
        .map_err(storage)??;
    Ok(StatusCode::NO_CONTENT)
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct JarState {
    enabled: bool,
}

async fn set_enabled(installer: &Installer, name: &str, enabled: bool) -> Result<()> {
    let base = name.strip_suffix(".disabled").unwrap_or(name);
    let (project, _) =
        managed_name(base).ok_or_else(|| invalid("Select a Seprator-managed JAR."))?;
    let target = if enabled {
        base.to_owned()
    } else {
        format!("{base}.disabled")
    };
    let _guard = installer.panel.config_lock().lock().await;
    installer
        .panel
        .require_offline("Stop the server before changing which JARs it loads.")
        .await?;
    let files = installer.inventory().await?.unwrap_or_default();
    let exists = |name: &str| {
        files
            .iter()
            .any(|f| f.name == name && f.is_file && !f.is_symlink)
    };
    if !exists(name) {
        if exists(&target) {
            return Ok(());
        }
        return Err(error(StatusCode::NOT_FOUND, "Managed JAR not found."));
    }
    if name == target {
        return Ok(());
    }
    if files.iter().any(|f| {
        f.name == target || enabled && managed_name(&f.name).is_some_and(|(id, _)| id == project)
    }) {
        return Err(conflict(
            "Another release or file already occupies the destination.",
        ));
    }
    installer
        .panel
        .mutation(
            Method::PUT,
            "rename",
            json!({"root":format!("/{}",installer.dir),"files":[{"from":name,"to":target}]}),
        )
        .await
}

pub async fn toggle(
    State(state): State<AppState>,
    Path((id, kind, name)): Path<(String, String, String)>,
    headers: HeaderMap,
    Json(data): Json<JarState>,
) -> Result<StatusCode> {
    let installer = Installer::open(state, headers, &id, &kind).await?;
    set_enabled(&installer, &name, data.enabled).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn remove(
    State(state): State<AppState>,
    Path((id, kind, name)): Path<(String, String, String)>,
    headers: HeaderMap,
) -> Result<StatusCode> {
    if managed_name(name.strip_suffix(".disabled").unwrap_or(&name)).is_none() {
        return Err(invalid("Select a Seprator-managed JAR."));
    }
    let i = Installer::open(state, headers, &id, &kind).await?;
    let _lock = i.panel.config_lock().lock().await;
    i.panel
        .require_offline("Stop the server before removing a JAR.")
        .await?;
    if !i
        .inventory()
        .await?
        .unwrap_or_default()
        .iter()
        .any(|f| f.name == name && !f.is_symlink && f.is_file)
    {
        return Err(error(StatusCode::NOT_FOUND, "Managed JAR not found."));
    }
    i.panel
        .mutation(
            Method::POST,
            "delete",
            json!({"root":format!("/{}",i.dir),"files":[name]}),
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Seek, Write};
    use zip::write::SimpleFileOptions;
    fn jar(name: &str) -> std::fs::File {
        let mut f = tempfile::tempfile().unwrap();
        {
            let mut zip = zip::ZipWriter::new(&mut f);
            zip.start_file(name, SimpleFileOptions::default()).unwrap();
            zip.write_all(b"test descriptor").unwrap();
            zip.finish().unwrap();
        }
        f.rewind().unwrap();
        f
    }

    #[derive(Clone)]
    struct Fixture {
        base: String,
        jar: std::sync::Arc<Vec<u8>>,
        files: std::sync::Arc<std::sync::Mutex<std::collections::BTreeMap<String, u64>>>,
        deny_digest: std::sync::Arc<std::sync::atomic::AtomicBool>,
    }
    #[tokio::test]
    async fn verified_release_upload_checks_integrity_and_prevents_duplicates() {
        use axum::{
            body::{to_bytes, Body},
            extract::{Query as Params, State as Mock},
            routing::{get, post, put},
            Router,
        };
        use std::{
            collections::HashMap,
            io::Read,
            sync::{
                atomic::{AtomicBool, Ordering},
                Arc, Mutex,
            },
        };
        let mut data = Vec::new();
        jar("plugin.yml").read_to_end(&mut data).unwrap();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let fix = Fixture {
            base: base.clone(),
            jar: Arc::new(data),
            files: Arc::new(Mutex::new(Default::default())),
            deny_digest: Arc::new(AtomicBool::new(true)),
        };
        let router=Router::new().route("/version/vers",get(|Mock(f):Mock<Fixture>|async move{
            let digest=if f.deny_digest.load(Ordering::SeqCst){"0".repeat(128)}else{hex::encode(Sha512::digest(&*f.jar))};
            Json(json!({"id":"vers","project_id":"proj","version_type":"release","status":"listed","loaders":["paper"],"game_versions":["1.20.1"],"dependencies":[],"files":[{"primary":true,"url":format!("{}/data/proj/versions/vers/file.jar",f.base),"size":f.jar.len(),"hashes":{"sha512":digest}}]}))
        })).route("/project/proj",get(||async{Json(json!({"id":"proj","project_type":"mod","server_side":"required"}))}))
        .route("/data/proj/versions/vers/file.jar",get(|Mock(f):Mock<Fixture>,h:HeaderMap|async move{assert!(h.get(header::AUTHORIZATION).is_none());(*f.jar).clone()}))
        .route("/resources",get(||async{Json(json!({"attributes":{"current_state":"offline"}}))}))
        .route("/files/list",get(|Mock(f):Mock<Fixture>,Params(q):Params<HashMap<String,String>>|async move{
            let entries:Vec<Value>=if q["directory"]=="/"{vec![json!({"attributes":{"name":"plugins","is_file":false,"is_symlink":false,"size":0,"modified_at":"now"}})]}else{
                f.files.lock().unwrap().iter().map(|(name,size)|json!({"attributes":{"name":name,"is_file":true,"is_symlink":false,"size":size,"modified_at":"now"}})).collect()
            };Json(json!({"data":entries}))
        }))
        .route("/files/upload",get(|Mock(f):Mock<Fixture>,h:HeaderMap|async move{assert_eq!(h[header::AUTHORIZATION],"Bearer fixture");Json(json!({"attributes":{"url":format!("{}/upload?token=fixture",f.base)}}))}))
        .route("/upload",post(|Mock(f):Mock<Fixture>,h:HeaderMap,Params(q):Params<HashMap<String,String>>,body:Body|async move{
            assert!(h.get(header::AUTHORIZATION).is_none());assert_eq!(q["directory"],"/plugins");let bytes=to_bytes(body,10000).await.unwrap();
            assert!(bytes.windows(f.jar.len()).any(|w|w==f.jar.as_slice()));
            let text=String::from_utf8_lossy(&bytes);let name=text.split("filename=\"").nth(1).unwrap().split('"').next().unwrap();assert!(name.ends_with(".part"));
            f.files.lock().unwrap().insert(name.to_owned(),f.jar.len() as u64);StatusCode::NO_CONTENT
        })).route("/files/rename",put(|Mock(f):Mock<Fixture>,Json(data):Json<Value>|async move{
            let mut files=f.files.lock().unwrap();let change=&data["files"][0];let size=files.remove(change["from"].as_str().unwrap()).unwrap();files.insert(change["to"].as_str().unwrap().into(),size);StatusCode::NO_CONTENT
        })).with_state(fix.clone());
        let task = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
        let mut headers = HeaderMap::new();
        headers.insert(header::AUTHORIZATION, "Bearer fixture".parse().unwrap());
        let panel = Panel {
            base: base.clone(),
            server: "game".into(),
            metadata: Value::Null,
            state: AppState::new(Default::default()),
            headers,
        };
        let installer = Installer {
            panel,
            dir: "plugins",
            profile: Profile {
                game_version: "1.20.1".into(),
                loader: "paper".into(),
                server_compatibility: json!({"egg_ids":[42]}),
            },
            api: base.clone(),
            cdn: base,
        };
        assert_eq!(
            installer.install("vers").await.unwrap_err().0,
            StatusCode::UNPROCESSABLE_ENTITY
        );
        assert!(fix.files.lock().unwrap().is_empty());
        fix.deny_digest.store(false, Ordering::SeqCst);
        installer.install("vers").await.unwrap();
        assert!(fix
            .files
            .lock()
            .unwrap()
            .contains_key("seprator-proj-vers.jar"));
        assert_eq!(
            installer.install("vers").await.unwrap_err().0,
            StatusCode::CONFLICT
        );
        set_enabled(&installer, "seprator-proj-vers.jar", false)
            .await
            .unwrap();
        assert!(fix
            .files
            .lock()
            .unwrap()
            .contains_key("seprator-proj-vers.jar.disabled"));
        set_enabled(&installer, "seprator-proj-vers.jar.disabled", true)
            .await
            .unwrap();
        assert!(fix
            .files
            .lock()
            .unwrap()
            .contains_key("seprator-proj-vers.jar"));
        task.abort();
    }

    #[test]
    fn loader_metadata_and_archive_paths_are_validated() {
        assert!(inspect_jar(jar("fabric.mod.json"), "fabric").is_ok());
        assert!(inspect_jar(jar("plugin.yml"), "paper").is_ok());
        assert!(inspect_jar(jar("plugin.yml"), "fabric").is_err());
        assert!(inspect_jar(jar("../plugin.yml"), "paper").is_err());
        assert!(inspect_jar(tempfile::tempfile().unwrap(), "forge").is_err());
    }
    #[test]
    fn profile_requires_explicit_scope_and_matching_loader() {
        let config = json!({"profiles":[{"loader":"fabric","game_version":"1.20.1","server_compatibility":{"egg_ids":[1]}}]});
        assert!(validate(&config, MODS, true).is_ok());
        assert!(validate(&config, PLUGINS, true).is_err());
        assert!(validate(&config, MODS, false).is_err());
        assert!(validate(&json!({"profiles":[{"loader":"paper","game_version":"1.20.1","server_compatibility":{}}]}),PLUGINS,true).is_err());
        assert_eq!(
            managed_name("seprator-12ab-34cd.jar"),
            Some(("12ab", "34cd"))
        );
        assert!(managed_name("seprator-a-../b.jar").is_none());
    }
}
