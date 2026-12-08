//! Administrator-initiated splits with durable reservations and idempotent child provisioning.
use super::panel::*;
use crate::{handlers::authorize_admin, AppState};
use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;

#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq, Eq)]
pub struct Budget {
    memory: u64,
    disk: u64,
    cpu: u64,
}
impl Budget {
    fn remainder(self, child: Self) -> Result<Self> {
        if child.memory == 0
            || child.disk == 0
            || child.cpu == 0
            || self.memory <= child.memory
            || self.disk <= child.disk
            || self.cpu <= child.cpu
        {
            return Err(invalid(
                "Both servers must retain positive finite RAM, disk and CPU limits.",
            ));
        }
        Ok(Self {
            memory: self.memory - child.memory,
            disk: self.disk - child.disk,
            cpu: self.cpu - child.cpu,
        })
    }
}
#[derive(Deserialize, Serialize, Clone, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Split {
    request_id: String,
    name: String,
    allocation: u64,
    budget: Budget,
    expected: Budget,
}
#[derive(Serialize, Deserialize, Clone)]
struct Job {
    request: Split,
    parent: String,
    owner: u64,
    egg: u64,
    node: u64,
    started_at: String,
    #[serde(default)]
    child: Option<String>,
}
#[derive(Default, Serialize, Deserialize)]
struct Journal {
    jobs: Vec<Job>,
}
struct Splitter {
    panel: Panel,
    token: String,
    base: String,
    id: u64,
    uuid: String,
    path: PathBuf,
}
fn number(v: &Value) -> Result<u64> {
    v.as_u64()
        .filter(|n| *n > 0)
        .ok_or_else(|| conflict("Required panel identifier is missing."))
}
fn budget(v: &Value) -> Result<Budget> {
    serde_json::from_value(v["limits"].clone())
        .map_err(|_| conflict("The panel returned incomplete resource limits."))
}
fn valid_key(s: &str) -> bool {
    s.len() == 36
        && s.bytes().enumerate().all(|(i, b)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                b == b'-'
            } else {
                b.is_ascii_hexdigit()
            }
        })
}
impl Splitter {
    async fn open(state: AppState, headers: HeaderMap, id: &str) -> Result<Self> {
        authorize_admin(&state, &headers).await?;
        if state
            .detect_configured_target()
            .is_some_and(|t| t != seprator_core::PanelTarget::PterodactylV1)
        {
            return Err(conflict(
                "Server Splitter requires the Pterodactyl v1 Application API.",
            ));
        }
        let panel = Panel::open(state, headers, id, "server-splitter").await?;
        let attrs = &panel.metadata["attributes"];
        let id = number(&attrs["internal_id"])?;
        let uuid = attrs["uuid"]
            .as_str()
            .filter(|s| valid_key(s))
            .ok_or_else(|| conflict("The panel did not supply a server UUID."))?
            .to_owned();
        let token = std::env::var("SEPRATOR_SPLITTER_APPLICATION_TOKEN")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .ok_or_else(|| {
                error(
                    StatusCode::SERVICE_UNAVAILABLE,
                    "Configure the splitter Application API token on the sidecar.",
                )
            })?;
        let origin = reqwest::Url::parse(&panel.state.config.panel_origin)
            .map_err(|_| invalid("Invalid panel origin."))?;
        if origin.scheme() != "https"
            && !(origin.scheme() == "http"
                && matches!(origin.host_str(), Some("127.0.0.1" | "localhost" | "[::1]")))
        {
            return Err(invalid(
                "Splitter requires HTTPS or a loopback panel origin.",
            ));
        }
        let base = format!(
            "{}/api/application",
            panel.state.config.panel_origin.trim_end_matches('/')
        );
        let path = crate::state::addons_path(&panel.state.config)
            .with_file_name(format!("seprator-splits-{uuid}.json"));
        Ok(Self {
            panel,
            token,
            base,
            id,
            uuid,
            path,
        })
    }
    async fn api(&self, method: Method, path: &str, body: Option<Value>) -> Result<Value> {
        let mut req = self
            .panel
            .state
            .http_client
            .request(method, format!("{}/{path}", self.base))
            .bearer_auth(&self.token)
            .header(header::ACCEPT, "application/json");
        if let Some(data) = body {
            req = req.json(&data);
        }
        let res = req.send().await.map_err(|_| {
            error(
                StatusCode::BAD_GATEWAY,
                "Panel response unavailable. Refresh split status before retrying.",
            )
        })?;
        if !res.status().is_success() {
            let status = res.status();
            return Err(error(if status.is_redirection(){StatusCode::BAD_GATEWAY}else{status},"Panel Application API rejected this operation. Check the allocation, egg defaults and token permissions."));
        }
        if res.status() == StatusCode::NO_CONTENT {
            return Ok(Value::Null);
        }
        res.json().await.map_err(|_| {
            error(
                StatusCode::BAD_GATEWAY,
                "Invalid panel provisioning response. Refresh the split status.",
            )
        })
    }
    async fn parent(&self) -> Result<Value> {
        let res = self
            .api(Method::GET, &format!("servers/{}", self.id), None)
            .await?;
        let p = &res["attributes"];
        if p["uuid"] != self.uuid
            || p["external_id"]
                .as_str()
                .is_some_and(|v| v.starts_with("seprator-split-"))
        {
            return Err(conflict("Splitting requires the original parent server."));
        }
        Ok(p.clone())
    }
    async fn journal(&self) -> Result<Journal> {
        match tokio::fs::read(&self.path).await {
            Ok(raw) => serde_json::from_slice(&raw)
                .map_err(|_| conflict("The split journal needs administrator reconciliation.")),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Journal::default()),
            Err(e) => Err(storage(e)),
        }
    }
    async fn save(&self, j: &Journal) -> Result<()> {
        let bytes = serde_json::to_vec(j).map_err(storage)?;
        let path = self.path.clone();
        tokio::task::spawn_blocking(move || -> std::io::Result<()> {
            use std::io::Write;
            let dir = path
                .parent()
                .filter(|s| !s.as_os_str().is_empty())
                .unwrap_or(std::path::Path::new("."));
            let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
            tmp.write_all(&bytes)?;
            tmp.as_file().sync_all()?;
            tmp.persist(&path)?;
            #[cfg(unix)]
            std::fs::File::open(dir)?.sync_all()?;
            Ok(())
        })
        .await
        .map_err(storage)?
        .map_err(storage)
    }
    async fn free(&self, node: u64) -> Result<Vec<Value>> {
        let mut free = Vec::new();
        for page in 1..=100 {
            let result = self
                .api(
                    Method::GET,
                    &format!("nodes/{node}/allocations?per_page=100&page={page}"),
                    None,
                )
                .await?;
            let entries = result["data"]
                .as_array()
                .ok_or_else(|| conflict("Invalid allocation listing."))?;
            for row in entries {
                let a = &row["attributes"];
                if a["assigned"] == false {
                    free.push(json!({"id":number(&a["id"])?,"ip":a["ip"],"port":a["port"]}));
                }
            }
            let pages = result
                .pointer("/meta/pagination/total_pages")
                .and_then(Value::as_u64)
                .ok_or_else(|| conflict("Incomplete panel allocation listing."))?;
            if page >= pages {
                return Ok(free);
            }
        }
        Err(conflict(
            "Node allocation listing exceeded the supported size.",
        ))
    }
    async fn offline(&self, after: Budget) -> Result<()> {
        let res: Value = send(self.panel.request(Method::GET, "resources"))
            .await?
            .json()
            .await
            .map_err(storage)?;
        let a = &res["attributes"];
        if a["current_state"] != "offline"
            || a["resources"]["disk_bytes"]
                .as_u64()
                .is_none_or(|v| v > after.disk.saturating_mul(1024 * 1024))
        {
            return Err(conflict(
                "Stop the parent and leave enough disk space for its current files.",
            ));
        }
        Ok(())
    }
    async fn resize(&self, p: &Value, b: Budget) -> Result<()> {
        let mut limits = p["limits"].clone();
        limits["memory"] = json!(b.memory);
        limits["disk"] = json!(b.disk);
        limits["cpu"] = json!(b.cpu);
        self.api(Method::PATCH,&format!("servers/{}/build",self.id),Some(json!({"allocation":p["allocation"],"limits":limits,"feature_limits":p["feature_limits"]}))).await?;
        Ok(())
    }
    async fn find_child(&self, job: &Job) -> Result<Option<String>> {
        match self
            .api(
                Method::GET,
                &format!("servers/external/seprator-split-{}", job.request.request_id),
                None,
            )
            .await
        {
            Err((StatusCode::NOT_FOUND, _)) => Ok(None),
            Err(e) => Err(e),
            Ok(data) => {
                let c = &data["attributes"];
                if c["user"] != job.owner
                    || c["egg"] != job.egg
                    || c["node"] != job.node
                    || c["allocation"] != job.request.allocation
                    || budget(c)? != job.request.budget
                {
                    return Err(conflict("Existing child server differs from the reservation. Reconcile it in the admin panel."));
                }
                Ok(Some(
                    c["identifier"]
                        .as_str()
                        .filter(|s| !s.is_empty())
                        .ok_or_else(|| conflict("Missing child identifier."))?
                        .to_owned(),
                ))
            }
        }
    }
    async fn provision(&self, req: Split) -> Result<Value> {
        if !valid_key(&req.request_id)
            || req.name.trim() != req.name
            || req.name.is_empty()
            || req.name.len() > 64
            || req.name.chars().any(char::is_control)
            || req.allocation == 0
        {
            return Err(invalid("Choose a name, allocation and valid request ID."));
        }
        let after = req.expected.remainder(req.budget)?;
        let _guard = self.panel.config_lock().lock().await;
        let p = self.parent().await?;
        let owner = number(&p["user"])?;
        let egg = number(&p["egg"])?;
        let node = number(&p["node"])?;
        let mut journal = self.journal().await?;
        let existing = journal
            .jobs
            .iter()
            .position(|j| j.request.request_id == req.request_id);
        let job = if let Some(index) = existing {
            let job = &journal.jobs[index];
            if job.request != req
                || job.parent != self.uuid
                || job.owner != owner
                || job.egg != egg
                || job.node != node
            {
                return Err(conflict("Split details changed since reservation."));
            }
            if let Some(child) = &job.child {
                return Ok(json!({"child":child}));
            }
            job.clone()
        } else {
            if journal.jobs.iter().any(|j| j.child.is_none()) {
                return Err(conflict("Resume the pending split first."));
            }
            if journal.jobs.len() >= 256 {
                return Err(conflict("Parent split journal has reached its limit."));
            }
            if budget(&p)? != req.expected {
                return Err(conflict("Parent limits changed. Refresh before splitting."));
            }
            Job {
                request: req.clone(),
                parent: self.uuid.clone(),
                owner,
                egg,
                node,
                started_at: chrono::Utc::now().to_rfc3339(),
                child: None,
            }
        };
        let current = budget(&p)?;
        let child = match self.find_child(&job).await? {
            Some(child) if existing.is_some() && current == after => child,
            Some(_) => {
                return Err(conflict(
                    "The child or parent allocation needs administrator reconciliation.",
                ))
            }
            None => {
                if !p["status"].is_null()
                    || !(current == req.expected || existing.is_some() && current == after)
                {
                    return Err(conflict(
                        "Parent state changed. Reconcile the resource reservation.",
                    ));
                }
                self.offline(after).await?;
                if !self
                    .free(node)
                    .await?
                    .iter()
                    .any(|a| a["id"] == req.allocation)
                {
                    return Err(conflict("The selected node allocation is no longer free."));
                }
                let nest = number(&p["nest"])?;
                let template = self
                    .api(
                        Method::GET,
                        &format!("nests/{nest}/eggs/{egg}?include=variables"),
                        None,
                    )
                    .await?;
                let vars = template
                    .pointer("/attributes/relationships/variables/data")
                    .and_then(Value::as_array)
                    .ok_or_else(|| conflict("Could not read egg variable defaults."))?;
                let mut env = serde_json::Map::new();
                for v in vars {
                    let a = &v["attributes"];
                    let key = a["env_variable"]
                        .as_str()
                        .ok_or_else(|| conflict("Invalid egg variable."))?;
                    env.insert(key.into(), a["default_value"].clone());
                }
                let mut limits = json!(req.budget);
                limits["io"] = p["limits"]["io"].clone();
                limits["threads"] = p["limits"]["threads"].clone();
                limits["swap"] = json!(0);
                let payload = json!({"external_id":format!("seprator-split-{}",req.request_id),"name":req.name,"user":owner,"egg":egg,"docker_image":p["container"]["image"],"startup":template["attributes"]["startup"],"environment":env,"limits":limits,"feature_limits":{"databases":0,"allocations":0,"backups":0},"allocation":{"default":req.allocation},"start_on_completion":false});
                if existing.is_none() {
                    journal.jobs.push(job.clone());
                    self.save(&journal).await?;
                }
                if current == req.expected {
                    self.resize(&p, after).await?;
                }
                let changed = self.parent().await?;
                if budget(&changed)? != after {
                    return Err(conflict("Panel did not confirm the parent reservation."));
                }
                let result = self.api(Method::POST, "servers", Some(payload)).await;
                match self.find_child(&job).await? {
                    Some(child) => child,
                    None => {
                        if let Err((status, _)) = &result {
                            if matches!(
                                *status,
                                StatusCode::UNPROCESSABLE_ENTITY
                                    | StatusCode::BAD_REQUEST
                                    | StatusCode::FORBIDDEN
                            ) {
                                let latest = self.parent().await?;
                                if budget(&latest)? != after {
                                    return Err(conflict("Parent limits changed during provisioning. Reconcile the pending split."));
                                }
                                self.resize(&latest, req.expected).await?;
                                if budget(&self.parent().await?)? == req.expected {
                                    journal
                                        .jobs
                                        .retain(|j| j.request.request_id != req.request_id);
                                    self.save(&journal).await?;
                                }
                            }
                        }
                        result?;
                        return Err(conflict(
                            "Child provisioning has not been confirmed. Resume the pending split.",
                        ));
                    }
                }
            }
        };
        let record = journal
            .jobs
            .iter_mut()
            .find(|j| j.request.request_id == req.request_id)
            .ok_or_else(|| conflict("Split journal is incomplete."))?;
        record.child = Some(child.clone());
        self.save(&journal).await?;
        Ok(json!({"child":child}))
    }
}
pub async fn list(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response> {
    let s = Splitter::open(state, headers, &id).await?;
    let p = s.parent().await?;
    let j = s.journal().await?;
    Ok(([(header::CACHE_CONTROL,"no-store")],Json(json!({"budget":budget(&p)?,"allocations":s.free(number(&p["node"])?).await?,"history":j.jobs})) ).into_response())
}
pub async fn create(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(req): Json<Split>,
) -> Result<Response> {
    let s = Splitter::open(state, headers, &id).await?;
    let result = tokio::spawn(async move { s.provision(req).await })
        .await
        .map_err(storage)??;
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(result)).into_response())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        extract::State as MockState,
        routing::{get, patch, post},
        Router,
    };
    use std::sync::{Arc, Mutex};
    #[derive(Default)]
    struct Mock {
        parent: Value,
        child: Option<Value>,
        creates: u64,
        fail: bool,
    }
    type Shared = Arc<Mutex<Mock>>;
    async fn parent(MockState(state): MockState<Shared>) -> Json<Value> {
        Json(json!({"attributes":state.lock().unwrap().parent}))
    }
    async fn resize(MockState(state): MockState<Shared>, Json(data): Json<Value>) -> Json<Value> {
        let mut state = state.lock().unwrap();
        state.parent["limits"] = data["limits"].clone();
        Json(json!({"attributes":state.parent}))
    }
    async fn lookup(MockState(state): MockState<Shared>) -> Response {
        match state.lock().unwrap().child.clone() {
            None => StatusCode::NOT_FOUND.into_response(),
            Some(c) => Json(json!({"attributes":c})).into_response(),
        }
    }
    async fn make(MockState(state): MockState<Shared>, Json(body): Json<Value>) -> Response {
        let mut s = state.lock().unwrap();
        s.creates += 1;
        assert_eq!(body["environment"], json!({"VERSION":"latest"}));
        assert_eq!(body["start_on_completion"], false);
        if s.fail {
            return StatusCode::UNPROCESSABLE_ENTITY.into_response();
        }
        let child = json!({"identifier":"child","node":3,"egg":4,"user":2,"allocation":5,"limits":body["limits"]});
        s.child = Some(child.clone());
        Json(json!({"attributes":child})).into_response()
    }
    #[tokio::test]
    async fn split_retry_conserves_limits_and_rolls_back_rejected_child() {
        let uid = "11111111-1111-1111-1111-111111111111";
        let initial = json!({"uuid":uid,"egg":4,"user":2,"node":3,"nest":1,"allocation":10,"limits":{"memory":2048,"disk":4096,"cpu":200,"io":500,"swap":0},"feature_limits":{"allocations":1,"databases":0,"backups":0},"container":{"image":"game","environment":{"PRIVATE":"excluded"}}});
        let mock = Arc::new(Mutex::new(Mock {
            parent: initial.clone(),
            fail: true,
            ..Mock::default()
        }));
        let router=Router::new().route("/servers/1",get(parent)).route("/servers/1/build",patch(resize)).route("/servers/external/{id}",get(lookup)).route("/servers",post(make))
        .route("/resources",get(||async{Json(json!({"attributes":{"current_state":"offline","resources":{"disk_bytes":42}}}))}))
        .route("/nodes/3/allocations",get(||async{Json(json!({"data":[{"attributes":{"id":5,"assigned":false,"ip":"192.0.2.1","port":1234}}],"meta":{"pagination":{"total_pages":1}}}))}))
        .route("/nests/1/eggs/4",get(||async{Json(json!({"attributes":{"startup":"run","relationships":{"variables":{"data":[{"attributes":{"env_variable":"VERSION","default_value":"latest"}}]}}}}))})).with_state(mock.clone());
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let task = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
        let tmp = tempfile::tempdir().unwrap();
        let panel = Panel {
            state: AppState::new(Default::default()),
            metadata: Value::Null,
            headers: HeaderMap::new(),
            base: base.clone(),
            server: "parent".into(),
        };
        let s = Splitter {
            panel,
            token: "fixture".into(),
            base,
            id: 1,
            uuid: uid.into(),
            path: tmp.path().join("journal.json"),
        };
        let req = Split {
            request_id: "22222222-2222-2222-2222-222222222222".into(),
            name: "Child".into(),
            allocation: 5,
            budget: Budget {
                memory: 512,
                disk: 1024,
                cpu: 50,
            },
            expected: budget(&initial).unwrap(),
        };
        assert_eq!(
            s.provision(req.clone()).await.unwrap_err().0,
            StatusCode::UNPROCESSABLE_ENTITY
        );
        assert_eq!(budget(&mock.lock().unwrap().parent).unwrap(), req.expected);
        assert!(s.journal().await.unwrap().jobs.is_empty());
        mock.lock().unwrap().fail = false;
        assert_eq!(s.provision(req.clone()).await.unwrap()["child"], "child");
        assert_eq!(s.provision(req.clone()).await.unwrap()["child"], "child");
        assert_eq!(mock.lock().unwrap().creates, 2);
        assert_eq!(
            budget(&mock.lock().unwrap().parent).unwrap(),
            req.expected.remainder(req.budget).unwrap()
        );
        // Recover after child creation succeeded but the completion journal write was interrupted.
        let mut j = s.journal().await.unwrap();
        j.jobs[0].child = None;
        s.save(&j).await.unwrap();
        assert_eq!(s.provision(req).await.unwrap()["child"], "child");
        assert_eq!(mock.lock().unwrap().creates, 2);
        task.abort();
    }
}
