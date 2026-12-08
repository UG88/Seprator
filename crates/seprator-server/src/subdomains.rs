//! Native Cloudflare DNS management for authenticated server allocations.
use crate::{
    handlers::{authorize_server, enforce_scope, scoped_addon, server_ids},
    AppState,
};
use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use seprator_core::{find_addon, ApiError};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::HashSet, net::IpAddr};

const ADDON: &str = "subdomain-manager";
type Error = (StatusCode, Json<ApiError>);
fn error(status: StatusCode, message: &str) -> Error {
    (
        status,
        Json(ApiError {
            code: "subdomain_manager".into(),
            message: message.into(),
        }),
    )
}
fn invalid(msg: &str) -> Error {
    error(StatusCode::UNPROCESSABLE_ENTITY, msg)
}
fn provider_error() -> Error {
    error(StatusCode::BAD_GATEWAY,"Cloudflare could not confirm the DNS operation. Refresh the records and check the provider configuration.")
}
fn label(s: &str) -> bool {
    (1..=63).contains(&s.len())
        && !s.starts_with('-')
        && !s.ends_with('-')
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}
fn hex_id(s: &str) -> bool {
    s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit())
}

#[derive(Deserialize, Clone)]
#[serde(deny_unknown_fields)]
struct Domain {
    id: u64,
    domain: String,
    zone_id: String,
    service: Option<String>,
    server_compatibility: Option<Value>,
}
#[derive(Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
struct Settings {
    limit: Option<usize>,
    domains: Vec<Domain>,
    server_compatibility: Option<Value>,
}
fn settings(config: &Value) -> Result<Settings, Error> {
    let s: Settings = serde_json::from_value(config.clone()).map_err(|_| {
        invalid("Expected limit, domains and optional server_compatibility settings.")
    })?;
    if s.limit.unwrap_or(5) > 100 || s.domains.len() > 16 {
        return Err(invalid(
            "Choose up to 16 domains and a quota of 0 to 100 records.",
        ));
    }
    let mut ids = HashSet::new();
    let mut names = HashSet::new();
    for d in &s.domains {
        if d.id == 0
            || !ids.insert(d.id)
            || !names.insert(&d.domain)
            || !hex_id(&d.zone_id)
            || !d.domain.contains('.')
            || !d.domain.split('.').all(label)
            || d.domain.len() > 200
        {
            return Err(invalid("Each domain needs a unique positive ID, lowercase DNS name and 32-digit hexadecimal Cloudflare zone ID."));
        }
        if let Some(service) = &d.service {
            let good = service.split_once('.').is_some_and(|(name, proto)| {
                name.strip_prefix('_').is_some_and(label) && matches!(proto, "_tcp" | "_udp")
            });
            if !good || service.len() + d.domain.len() + 34 > 253 {
                return Err(invalid("Specify an SRV service such as _minecraft._tcp."));
            }
        }
        if let Some(scope) = &d.server_compatibility {
            crate::games::scope::validate(scope).map_err(invalid)?;
        }
    }
    Ok(s)
}
pub(crate) fn validate(config: &Value, global: bool) -> Result<(), Error> {
    if global {
        settings(config)?;
    } else if config.as_object().is_none_or(|obj| !obj.is_empty()) {
        return Err(invalid(
            "Configure DNS domains and quotas in the global addon settings.",
        ));
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NewRecord {
    subdomain: String,
    domain: u64,
    allocation: u64,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MoveRecord {
    allocation: u64,
}
#[derive(Deserialize, Debug)]
struct DnsRecord {
    id: String,
    name: String,
    #[serde(rename = "type")]
    kind: String,
    comment: Option<String>,
    content: Option<String>,
}
struct Managed {
    record: DnsRecord,
    domain: Domain,
    label: String,
    allocation: u64,
    port: u16,
}
struct Dns {
    http: reqwest::Client,
    base: String,
    token: String,
    prefix: String,
    domains: Vec<Domain>,
    limit: usize,
    server: Value,
}
fn permitted(server: &Value, permission: &str) -> bool {
    server.pointer("/attributes/server_owner") == Some(&Value::Bool(true))
        || server.pointer("/meta/is_server_owner") == Some(&Value::Bool(true))
        || server
            .pointer("/meta/user_permissions")
            .and_then(Value::as_array)
            .is_some_and(|p| p.iter().any(|v| v == "*" || v == permission))
}
impl Dns {
    async fn open(
        state: &AppState,
        headers: &HeaderMap,
        id: &str,
        write: bool,
    ) -> Result<Self, Error> {
        let server = authorize_server(state, headers, id).await?;
        let mut s = {
            let entries = state.addons.read().map_err(|_| {
                error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Could not read addon settings.",
                )
            })?;
            let global = entries.get(ADDON);
            enforce_scope(&server, global)?;
            let default = find_addon(ADDON)
                .expect("registered DNS addon")
                .default_enabled;
            if !global.map_or(default, |s| s.enabled)
                || !scoped_addon(&entries, &server, ADDON).map_or(default, |s| s.enabled)
            {
                return Err(error(
                    StatusCode::FORBIDDEN,
                    "Enable Subdomain Manager globally and for this server.",
                ));
            }
            let permission = if write {
                "allocation.update"
            } else {
                "allocation.read"
            };
            if !permitted(&server, permission) {
                return Err(error(
                    StatusCode::FORBIDDEN,
                    "Your panel account lacks the required allocation permission.",
                ));
            }
            settings(
                &global
                    .map(|s| s.config.clone())
                    .unwrap_or_else(|| json!({})),
            )?
        };
        if s.domains.is_empty() {
            return Err(error(
                StatusCode::SERVICE_UNAVAILABLE,
                "Configure Cloudflare DNS domains in global Subdomain Manager settings.",
            ));
        }
        s.domains.retain(|d| {
            d.server_compatibility.as_ref().is_none_or(|scope| {
                crate::games::scope::matches(&server, Some(&json!({"server_compatibility":scope})))
            })
        });
        let token = std::env::var("SEPRATOR_CLOUDFLARE_DNS_TOKEN")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .ok_or_else(|| {
                error(
                    StatusCode::SERVICE_UNAVAILABLE,
                    "Configure the sidecar Cloudflare DNS token.",
                )
            })?;
        let uuid = server_ids(&server)
            .1
            .filter(|v| {
                v.len() <= 64
                    && !v.is_empty()
                    && v.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
            })
            .ok_or_else(|| error(StatusCode::BAD_GATEWAY, "Missing panel server UUID."))?;
        Ok(Self {
            http: state.http_client.clone(),
            base: "https://api.cloudflare.com/client/v4".into(),
            token,
            prefix: format!("seprator:v1:{uuid}:"),
            domains: s.domains,
            limit: s.limit.unwrap_or(5),
            server,
        })
    }
    fn target(a: &Value) -> Result<(IpAddr, u16), Error> {
        let ip = a["ip"]
            .as_str()
            .and_then(|s| s.parse::<IpAddr>().ok())
            .filter(|ip| !ip.is_unspecified())
            .ok_or_else(|| invalid("The allocation requires a concrete DNS target IP."))?;
        let port = a["port"]
            .as_u64()
            .and_then(|v| u16::try_from(v).ok())
            .filter(|v| *v > 0)
            .ok_or_else(|| invalid("Invalid allocation port."))?;
        Ok((ip, port))
    }
    fn allocation(&self, id: u64) -> Result<(IpAddr, u16), Error> {
        let attrs = self.server.get("attributes").unwrap_or(&self.server);
        let a = attrs
            .pointer("/relationships/allocations/data")
            .and_then(Value::as_array)
            .and_then(|items| {
                items
                    .iter()
                    .map(|i| i.get("attributes").unwrap_or(i))
                    .find(|a| a["id"].as_u64() == Some(id))
            })
            .ok_or_else(|| {
                error(
                    StatusCode::NOT_FOUND,
                    "This allocation is unavailable on the current server.",
                )
            })?;
        Self::target(a)
    }
    async fn request(&self, req: reqwest::RequestBuilder) -> Result<Value, Error> {
        let mut response = req
            .bearer_auth(&self.token)
            .send()
            .await
            .map_err(|_| provider_error())?;
        if response.status() == StatusCode::TOO_MANY_REQUESTS {
            return Err(error(
                StatusCode::TOO_MANY_REQUESTS,
                "Cloudflare rate limit reached. Try again later.",
            ));
        }
        if !response.status().is_success() {
            return Err(provider_error());
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| provider_error())? {
            if bytes.len() + chunk.len() > 1024 * 1024 {
                return Err(provider_error());
            }
            bytes.extend_from_slice(&chunk);
        }
        let data: Value = serde_json::from_slice(&bytes).map_err(|_| provider_error())?;
        if data["success"] != true {
            return Err(provider_error());
        }
        Ok(data)
    }
    fn url(&self, zone: &str) -> String {
        format!("{}/zones/{zone}/dns_records", self.base)
    }
    async fn query(
        &self,
        zone: &str,
        key: &str,
        value: &str,
        max: usize,
    ) -> Result<Vec<DnsRecord>, Error> {
        let data = self
            .request(
                self.http
                    .get(self.url(zone))
                    .query(&[(key, value), ("per_page", &max.to_string())]),
            )
            .await?;
        if max > 1
            && data
                .pointer("/result_info/total_pages")
                .and_then(Value::as_u64)
                .is_none_or(|pages| pages > 1)
        {
            return Err(provider_error());
        }
        serde_json::from_value(data["result"].clone()).map_err(|_| provider_error())
    }
    async fn managed(&self) -> Result<Vec<Managed>, Error> {
        let mut records = Vec::new();
        let mut zones = HashSet::new();
        for domain in &self.domains {
            if !zones.insert(&domain.zone_id) {
                continue;
            }
            for record in self
                .query(&domain.zone_id, "comment.startswith", &self.prefix, 256)
                .await?
            {
                if !hex_id(&record.id) || !matches!(record.kind.as_str(), "A" | "AAAA") {
                    continue;
                }
                let Some((allocation, port)) = record
                    .comment
                    .as_deref()
                    .and_then(|c| c.strip_prefix(&self.prefix))
                    .and_then(|s| s.split_once(':'))
                    .and_then(|(a, p)| Some((a.parse::<u64>().ok()?, p.parse::<u16>().ok()?)))
                else {
                    continue;
                };
                if let Some((d, sub)) = self
                    .domains
                    .iter()
                    .filter(|d| d.zone_id == domain.zone_id)
                    .find_map(|d| {
                        record
                            .name
                            .strip_suffix(&format!(".{}", d.domain))
                            .filter(|l| label(l))
                            .map(|l| (d, l.to_owned()))
                    })
                {
                    records.push(Managed {
                        record,
                        domain: d.clone(),
                        label: sub,
                        allocation,
                        port,
                    });
                }
            }
        }
        Ok(records)
    }
    async fn vacant(&self, d: &Domain, name: &str) -> Result<(), Error> {
        if !self
            .query(&d.zone_id, "name.exact", name, 1)
            .await?
            .is_empty()
        {
            return Err(error(
                StatusCode::CONFLICT,
                "This DNS name is already in use.",
            ));
        }
        Ok(())
    }
    fn bodies(
        &self,
        name: &str,
        service: Option<&str>,
        allocation: u64,
    ) -> Result<Vec<Value>, Error> {
        let (ip, port) = self.allocation(allocation)?;
        let comment = format!("{}{allocation}:{port}", self.prefix);
        let mut body = vec![
            json!({"type":if ip.is_ipv4(){"A"}else{"AAAA"},"name":name,"content":ip.to_string(),"proxied":false,"ttl":1,"comment":comment}),
        ];
        if let Some(service) = service {
            body.push(json!({"type":"SRV","name":format!("{service}.{name}"),"ttl":1,"comment":comment,"data":{"priority":0,"weight":0,"port":port,"target":name}}));
        }
        Ok(body)
    }
    async fn batch(&self, d: &Domain, body: Value) -> Result<(), Error> {
        self.request(
            self.http
                .post(format!("{}/batch", self.url(&d.zone_id)))
                .json(&body),
        )
        .await?;
        Ok(())
    }
    async fn change(&self, id: &str, allocation: Option<u64>) -> Result<(), Error> {
        let owned = self
            .managed()
            .await?
            .into_iter()
            .find(|m| m.record.id == id)
            .ok_or_else(|| {
                error(
                    StatusCode::NOT_FOUND,
                    "This DNS record is unavailable on the current server.",
                )
            })?;
        let d = &owned.domain;
        // Find the original service name even when an administrator has changed the template.
        let others = self
            .query(
                &d.zone_id,
                "comment.exact",
                owned.record.comment.as_deref().ok_or_else(provider_error)?,
                256,
            )
            .await?;
        let suffix = format!(".{}", owned.record.name);
        let service: Vec<_> = others
            .iter()
            .filter(|r| {
                r.kind == "SRV"
                    && r.comment == owned.record.comment
                    && r.name.strip_suffix(&suffix).is_some_and(|p| {
                        p.split_once('.').is_some_and(|(s, t)| {
                            s.strip_prefix('_').is_some_and(label) && matches!(t, "_tcp" | "_udp")
                        })
                    })
            })
            .collect();
        if service.len() > 1 {
            return Err(error(
                StatusCode::CONFLICT,
                "Multiple service records need administrator reconciliation.",
            ));
        }
        let mut ids = vec![owned.record.id.as_str()];
        if let Some(r) = service.first() {
            if !hex_id(&r.id) {
                return Err(provider_error());
            }
            ids.push(&r.id);
        }
        let body = if let Some(allocation) = allocation {
            let service_name = service.first().and_then(|r| r.name.strip_suffix(&suffix));
            let mut puts = self.bodies(&owned.record.name, service_name, allocation)?;
            for (record, id) in puts.iter_mut().zip(ids) {
                record["id"] = json!(id);
            }
            json!({"puts":puts})
        } else {
            json!({"deletes":ids.into_iter().map(|id|json!({"id":id})).collect::<Vec<_>>()})
        };
        self.batch(d, body).await
    }
    async fn create(&self, data: NewRecord) -> Result<(), Error> {
        let sub = data.subdomain.to_ascii_lowercase();
        if !(3..=32).contains(&sub.len()) || !label(&sub) {
            return Err(invalid("Enter a 3–32 character DNS label."));
        }
        let d = self
            .domains
            .iter()
            .find(|d| d.id == data.domain)
            .ok_or_else(|| {
                error(
                    StatusCode::CONFLICT,
                    "The selected domain is unavailable for this egg.",
                )
            })?;
        let name = format!("{sub}.{}", d.domain);
        let posts = self.bodies(&name, d.service.as_deref(), data.allocation)?;
        if self.managed().await?.len() >= self.limit {
            return Err(error(
                StatusCode::CONFLICT,
                "This server has reached its DNS quota.",
            ));
        }
        for record in &posts {
            self.vacant(d, record["name"].as_str().ok_or_else(provider_error)?)
                .await?;
        }
        self.batch(d, json!({"posts":posts})).await
    }
}
pub async fn list(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, Error> {
    let dns = Dns::open(&state, &headers, &id, false).await?;
    let allocations:Vec<_>=dns.server.pointer("/attributes/relationships/allocations/data").and_then(Value::as_array).into_iter().flatten().filter_map(|item|{
        let a=item.get("attributes").unwrap_or(item);let id=a["id"].as_u64()?;let (ip,port)=Dns::target(a).ok()?;
        Some(json!({"id":id,"ip":ip.to_string(),"ip_alias":a["ip_alias"],"port":port,"is_default":a["is_default"]==true}))
    }).collect();
    let records=dns.managed().await?.into_iter().map(|m|json!({"attributes":{"id":m.record.id,"subdomain":m.label,"domain":m.domain.domain,"allocation":{"id":m.allocation,"ip":m.record.content,"port":m.port,"ip_alias":null}}})).collect::<Vec<_>>();
    Ok(([(header::CACHE_CONTROL,"no-store")],Json(json!({"limit":dns.limit,"allocations":allocations,"can_manage":permitted(&dns.server,"allocation.update"),"domains":dns.domains.iter().map(|d|json!({"domain":d.domain,"id":d.id})).collect::<Vec<_>>(),"subdomains":records}))).into_response())
}
pub async fn create(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(data): Json<NewRecord>,
) -> Result<StatusCode, Error> {
    let dns = Dns::open(&state, &headers, &id, true).await?;
    let _guard = state.dns_lock.lock().await;
    dns.create(data).await?;
    Ok(StatusCode::NO_CONTENT)
}
pub async fn update(
    State(state): State<AppState>,
    Path((id, record)): Path<(String, String)>,
    headers: HeaderMap,
    Json(data): Json<MoveRecord>,
) -> Result<StatusCode, Error> {
    let dns = Dns::open(&state, &headers, &id, true).await?;
    let _guard = state.dns_lock.lock().await;
    dns.change(&record, Some(data.allocation)).await?;
    Ok(StatusCode::NO_CONTENT)
}
pub async fn delete(
    State(state): State<AppState>,
    Path((id, record)): Path<(String, String)>,
    headers: HeaderMap,
) -> Result<StatusCode, Error> {
    let dns = Dns::open(&state, &headers, &id, true).await?;
    let _guard = state.dns_lock.lock().await;
    dns.change(&record, None).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        extract::Query,
        routing::{get, post},
        Router,
    };
    use std::{
        collections::HashMap,
        sync::{Arc, Mutex},
    };
    type Store = Arc<Mutex<Vec<Value>>>;

    async fn query(
        State(rows): State<Store>,
        headers: HeaderMap,
        Query(params): Query<HashMap<String, String>>,
    ) -> Json<Value> {
        assert_eq!(headers[header::AUTHORIZATION], "Bearer fixture");
        let matches = rows
            .lock()
            .unwrap()
            .iter()
            .filter(|v| {
                params
                    .get("comment.startswith")
                    .is_none_or(|p| v["comment"].as_str().is_some_and(|s| s.starts_with(p)))
                    && params
                        .get("comment.exact")
                        .is_none_or(|p| v["comment"].as_str() == Some(p))
                    && params
                        .get("name.exact")
                        .is_none_or(|p| v["name"].as_str() == Some(p))
            })
            .cloned()
            .collect::<Vec<_>>();
        Json(json!({"success":true,"result":matches,"result_info":{"total_pages":1}}))
    }
    async fn batch(State(rows): State<Store>, Json(body): Json<Value>) -> Json<Value> {
        let mut rows = rows.lock().unwrap();
        if let Some(posts) = body["posts"].as_array() {
            for r in posts {
                let mut r = r.clone();
                r["id"] = json!(format!("{:032x}", rows.len() + 1));
                rows.push(r);
            }
        }
        if let Some(puts) = body["puts"].as_array() {
            for r in puts {
                *rows.iter_mut().find(|v| v["id"] == r["id"]).unwrap() = r.clone();
            }
        }
        if let Some(deletes) = body["deletes"].as_array() {
            rows.retain(|v| deletes.iter().all(|r| v["id"] != r["id"]));
        }
        Json(json!({"success":true,"result":{}}))
    }
    #[tokio::test]
    async fn native_dns_lifecycle_and_tenant_isolation() {
        let rows = Store::default();
        let router = Router::new()
            .route("/zones/{zone}/dns_records", get(query))
            .route("/zones/{zone}/dns_records/batch", post(batch))
            .with_state(rows.clone());
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let task = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
        let mut dns = Dns {
            base: format!("http://{addr}"),
            token: "fixture".into(),
            http: reqwest::Client::new(),
            prefix: "seprator:v1:first:".into(),
            limit: 1,
            domains: vec![Domain {
                id: 1,
                domain: "play.example".into(),
                zone_id: "1".repeat(32),
                service: Some("_minecraft._tcp".into()),
                server_compatibility: None,
            }],
            server: json!({"attributes":{"relationships":{"allocations":{"data":[{"attributes":{"id":6,"ip":"192.0.2.1","port":25565}},{"attributes":{"id":7,"ip":"2001:db8::1","port":25566}}]}}}}),
        };
        let form = |name: &str, allocation| NewRecord {
            subdomain: name.into(),
            domain: 1,
            allocation,
        };
        assert_eq!(
            dns.create(form("demo", 100)).await.unwrap_err().0,
            StatusCode::NOT_FOUND
        );
        dns.create(form("Demo", 6)).await.unwrap();
        assert_eq!(rows.lock().unwrap().len(), 2);
        assert_eq!(
            dns.create(form("other", 6)).await.unwrap_err().0,
            StatusCode::CONFLICT
        );
        let id = dns.managed().await.unwrap()[0].record.id.clone();
        dns.prefix = "seprator:v1:second:".into();
        assert!(dns.managed().await.unwrap().is_empty());
        assert_eq!(
            dns.create(form("demo", 6)).await.unwrap_err().0,
            StatusCode::CONFLICT
        );
        assert_eq!(
            dns.change(&id, None).await.unwrap_err().0,
            StatusCode::NOT_FOUND
        );
        dns.prefix = "seprator:v1:first:".into();
        dns.change(&id, Some(7)).await.unwrap();
        assert_eq!(rows.lock().unwrap()[0]["type"], "AAAA");
        assert_eq!(rows.lock().unwrap()[1]["data"]["port"], 25566);
        dns.change(&id, None).await.unwrap();
        assert!(rows.lock().unwrap().is_empty());
        task.abort();
    }
}
