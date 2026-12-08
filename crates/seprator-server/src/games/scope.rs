use serde_json::Value;

const EGG_PATHS: &[&str] = &["/egg_id", "/egg_uuid", "/egg", "/relationships/egg"];
const NEST_PATHS: &[&str] = &[
    "/nest_id",
    "/nest_uuid",
    "/nest",
    "/relationships/nest",
    "/egg/nest_id",
    "/egg/nest",
    "/relationships/egg/attributes/nest_id",
    "/relationships/egg/data/attributes/nest_id",
    "/relationships/egg/data/0/attributes/nest_id",
    "/relationships/egg/attributes/relationships/nest",
    "/relationships/egg/data/attributes/relationships/nest",
];

fn identifier(value: &Value) -> Option<String> {
    if let Some(id) = value.as_u64().filter(|&id| id > 0) {
        return Some(id.to_string());
    }
    let id = value.as_str()?;
    if id.bytes().all(|b| b.is_ascii_digit()) {
        return id
            .parse::<u64>()
            .ok()
            .filter(|id| *id > 0)
            .map(|id| id.to_string());
    }
    if id.len() != 36
        || !id.bytes().enumerate().all(|(i, byte)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                byte == b'-'
            } else {
                byte.is_ascii_hexdigit()
            }
        })
    {
        return None;
    }
    Some(id.to_ascii_lowercase())
}

pub(crate) fn validate(scope: &Value) -> Result<(), &'static str> {
    let fields = scope
        .as_object()
        .ok_or("server_compatibility must be an object containing egg_ids or nest_ids")?;
    for (name, value) in fields {
        if !matches!(name.as_str(), "egg_ids" | "nest_ids") {
            return Err("Unknown server_compatibility field");
        }
        let ids = value
            .as_array()
            .ok_or("egg_ids and nest_ids must be arrays")?;
        if ids.len() > 256 || ids.iter().any(|id| identifier(id).is_none()) {
            return Err("Each list accepts up to 256 panel identifiers or UUIDs");
        }
    }
    Ok(())
}

fn collect_ids(value: &Value, out: &mut Vec<String>) {
    if let Some(id) = identifier(value) {
        out.push(id);
        return;
    }
    if let Some(items) = value.as_array() {
        if let [item] = items.as_slice() {
            collect_ids(item, out);
        }
    } else if let Some(object) = value.as_object() {
        for key in ["id", "uuid", "attributes", "data"] {
            if let Some(item) = object.get(key) {
                collect_ids(item, out);
            }
        }
    }
}

pub(crate) fn matches(server: &Value, config: Option<&Value>) -> bool {
    let Some(scope) = config.and_then(|value| value.get("server_compatibility")) else {
        return true;
    };
    if validate(scope).is_err() {
        return false;
    }
    let attrs = server.get("attributes").unwrap_or(server);
    for (field, paths) in [("egg_ids", EGG_PATHS), ("nest_ids", NEST_PATHS)] {
        let Some(allowed) = scope
            .get(field)
            .and_then(Value::as_array)
            .filter(|items| !items.is_empty())
        else {
            continue;
        };
        let mut actual = Vec::new();
        for path in paths {
            if let Some(value) = attrs.pointer(path) {
                collect_ids(value, &mut actual);
            }
        }
        if !allowed
            .iter()
            .filter_map(identifier)
            .any(|id| actual.contains(&id))
        {
            return false;
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn requires_both_configured_ids_and_ignores_display_names() {
        let server = json!({"attributes":{"name":"42","relationships":{"egg":{"attributes":{"uuid":"AD165DE8-C0AC-43A9-8DC5-B48DCE40C7CD","nest_id":7,"name":"42"}}}}});
        for (egg, nest, matches_server) in [
            ("ad165de8-c0ac-43a9-8dc5-b48dce40c7cd", 7, true),
            ("42", 7, false),
            ("ad165de8-c0ac-43a9-8dc5-b48dce40c7cd", 8, false),
        ] {
            let rules = json!({"server_compatibility":{"egg_ids":[egg],"nest_ids":[nest]}});
            assert_eq!(matches(&server, Some(&rules)), matches_server);
        }
        assert!(!matches(
            &json!({}),
            Some(
                &json!({"server_compatibility":{"egg_ids":["ad165de8-c0ac-43a9-8dc5-b48dce40c7cd"]}})
            )
        ));
    }
}
