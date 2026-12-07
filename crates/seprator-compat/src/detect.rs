use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::CompatError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PanelTarget {
    PterodactylV1,
    PterodactylV2,
    Pelican,
    Unknown,
}

impl std::fmt::Display for PanelTarget {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            PanelTarget::PterodactylV1 => write!(f, "Pterodactyl v1"),
            PanelTarget::PterodactylV2 => write!(f, "Pterodactyl v2"),
            PanelTarget::Pelican => write!(f, "Pelican Panel"),
            PanelTarget::Unknown => write!(f, "Unknown"),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AssetPipeline {
    Webpack,
    Vite,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectionReport {
    pub target: PanelTarget,
    pub panel_version: Option<String>,
    pub laravel_version: Option<String>,
    pub asset_pipeline: AssetPipeline,
    pub has_themes_dir: bool,
    pub has_extensions_dir: bool,
    pub has_filament: bool,
    pub notes: Vec<String>,
}

/// Probes `composer.json`, `config/app.php`, `vite.config.*` / `webpack.config.js`,
/// `themes/`, and `extensions/` to classify the target panel.
pub fn detect_panel(panel_root: &Path) -> Result<DetectionReport, CompatError> {
    if !panel_root.exists() {
        return Err(CompatError::MissingPanelRoot(
            panel_root.display().to_string(),
        ));
    }

    let mut notes = Vec::new();
    let has_themes_dir = panel_root.join("themes").is_dir();
    let has_extensions_dir = panel_root.join("extensions").is_dir();

    let asset_pipeline = if panel_root.join("vite.config.ts").is_file()
        || panel_root.join("vite.config.js").is_file()
        || panel_root.join("vite.config.mjs").is_file()
    {
        AssetPipeline::Vite
    } else if panel_root.join("webpack.config.js").is_file()
        || panel_root.join("webpack.mix.js").is_file()
    {
        AssetPipeline::Webpack
    } else {
        AssetPipeline::Unknown
    };

    let composer = read_json_optional(&panel_root.join("composer.json"));
    let package_json = read_json_optional(&panel_root.join("package.json"));
    let config_app = fs::read_to_string(panel_root.join("config/app.php")).ok();

    let mut has_filament = false;
    let mut is_pelican_composer = false;
    let mut is_pterodactyl_composer = false;
    let mut laravel_version = None;

    if let Some(ref cj) = composer {
        if let Some(name) = cj.get("name").and_then(Value::as_str) {
            if name.contains("pelican") {
                is_pelican_composer = true;
            } else if name.contains("pterodactyl") {
                is_pterodactyl_composer = true;
            }
        }
        if let Some(reqs) = cj.get("require").and_then(Value::as_object) {
            if reqs.keys().any(|k| k.starts_with("filament/")) {
                has_filament = true;
                notes.push("Detected filament/* in composer.json".to_string());
            }
            if let Some(lv) = reqs.get("laravel/framework").and_then(Value::as_str) {
                laravel_version = Some(lv.to_string());
            }
        }
    }

    let panel_version = config_app
        .as_deref()
        .and_then(extract_php_version)
        .or_else(|| {
            composer
                .as_ref()
                .and_then(|c| c.get("version"))
                .and_then(Value::as_str)
                .map(str::to_string)
        });

    let has_pelican_config = panel_root.join("config/pelican.php").is_file()
        || config_app
            .as_deref()
            .map(|s| s.to_ascii_lowercase().contains("pelican"))
            .unwrap_or(false);

    let has_vite_in_pkg = package_json
        .as_ref()
        .and_then(|pj| pj.get("devDependencies").or_else(|| pj.get("dependencies")))
        .and_then(Value::as_object)
        .map(|deps| deps.contains_key("vite"))
        .unwrap_or(false);

    let effective_pipeline = if asset_pipeline == AssetPipeline::Unknown && has_vite_in_pkg {
        AssetPipeline::Vite
    } else {
        asset_pipeline
    };

    let target = if is_pelican_composer || has_filament || has_pelican_config {
        PanelTarget::Pelican
    } else if has_themes_dir
        || has_extensions_dir
        || effective_pipeline == AssetPipeline::Vite
        || panel_version
            .as_deref()
            .map(|v| v.trim_start_matches('v').starts_with("2."))
            .unwrap_or(false)
    {
        PanelTarget::PterodactylV2
    } else if effective_pipeline == AssetPipeline::Webpack
        || is_pterodactyl_composer
        || panel_root
            .join("resources/views/templates/wrapper.blade.php")
            .is_file()
    {
        PanelTarget::PterodactylV1
    } else {
        PanelTarget::Unknown
    };

    Ok(DetectionReport {
        target,
        panel_version,
        laravel_version,
        asset_pipeline: effective_pipeline,
        has_themes_dir,
        has_extensions_dir,
        has_filament,
        notes,
    })
}

fn read_json_optional(path: &Path) -> Option<Value> {
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

fn extract_php_version(php: &str) -> Option<String> {
    for key in ["'version'", "\"version\""] {
        if let Some(pos) = php.find(key) {
            let rest = &php[pos + key.len()..];
            if let Some((_, rhs)) = rest.split_once("=>") {
                let rhs = rhs.trim_start();
                if let Some(quote) = rhs.chars().next().filter(|&c| c == '\'' || c == '"') {
                    if let Some(end) = rhs[1..].find(quote) {
                        let val = &rhs[1..1 + end];
                        if !val.is_empty() && val != "canary" {
                            return Some(val.to_string());
                        }
                    }
                }
            }
        }
    }
    None
}
