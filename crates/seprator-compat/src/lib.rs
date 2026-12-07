pub mod detect;
pub mod v1;
pub mod v2;

use std::path::Path;
use thiserror::Error;

pub use detect::{detect_panel, AssetPipeline, DetectionReport, PanelTarget};
pub use v1::{apply_v1, V1ApplyReport, V1InstallOptions};
pub use v2::{apply_v2, V2ApplyReport, V2InstallOptions};

pub const SEPRATOR_VERSION: &str = "1.0.0";
pub const SEPRATOR_AUTHOR: &str = "UNTILGAMER (UG88)";

#[derive(Debug, Error)]
pub enum CompatError {
    #[error("panel root does not exist: {0}")]
    MissingPanelRoot(String),
    #[error("unsupported or unrecognized panel layout at {0}")]
    UnsupportedPanel(String),
    #[error("io error at {path}: {source}")]
    Io {
        path: String,
        #[source]
        source: std::io::Error,
    },
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub enum CompatApplyReport {
    V1(V1ApplyReport),
    V2(V2ApplyReport),
}

/// Auto-detects the panel target at `panel_root` and applies the matching Seprator adapter.
pub fn apply_compat(
    panel_root: &Path,
    sepratord_url: &str,
) -> Result<(DetectionReport, CompatApplyReport), CompatError> {
    let report = detect_panel(panel_root)?;
    match report.target {
        PanelTarget::PterodactylV1 => {
            let v1_report = apply_v1(
                panel_root,
                &V1InstallOptions {
                    sepratord_url: sepratord_url.to_string(),
                },
            )?;
            Ok((report, CompatApplyReport::V1(v1_report)))
        }
        PanelTarget::PterodactylV2 | PanelTarget::Pelican => {
            let v2_report = apply_v2(
                panel_root,
                report.target == PanelTarget::Pelican,
                &V2InstallOptions {
                    sepratord_url: sepratord_url.to_string(),
                },
            )?;
            Ok((report, CompatApplyReport::V2(v2_report)))
        }
        PanelTarget::Unknown => Err(CompatError::UnsupportedPanel(
            panel_root.display().to_string(),
        )),
    }
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct UninstallReport {
    pub cleaned_views: Vec<std::path::PathBuf>,
    pub removed_paths: Vec<std::path::PathBuf>,
}

/// Cleanly removes all Seprator Blade hooks, providers, routes, assets, themes, and extensions
/// from `panel_root` without touching stock Pterodactyl/Pelican files.
pub fn uninstall_compat(panel_root: &Path) -> Result<UninstallReport, CompatError> {
    if !panel_root.exists() {
        return Err(CompatError::MissingPanelRoot(
            panel_root.display().to_string(),
        ));
    }

    let mut cleaned_views = Vec::new();
    let mut removed_paths = Vec::new();

    let config_app = panel_root.join("config/app.php");
    if config_app.is_file() {
        let raw = std::fs::read_to_string(&config_app).map_err(|source| CompatError::Io {
            path: config_app.display().to_string(),
            source,
        })?;
        let needle = "        Pterodactyl\\Providers\\SepratorServiceProvider::class,\n";
        if raw.contains(needle) {
            std::fs::write(&config_app, raw.replace(needle, "")).map_err(|source| {
                CompatError::Io {
                    path: config_app.display().to_string(),
                    source,
                }
            })?;
        }
    }

    for rel in [
        "resources/views/templates/wrapper.blade.php",
        "resources/views/layouts/admin.blade.php",
    ] {
        let view_path = panel_root.join(rel);
        if view_path.is_file() && strip_blade_block(&view_path)? {
            cleaned_views.push(view_path);
        }
    }

    for rel in [
        "app/Providers/SepratorServiceProvider.php",
        "routes/seprator.php",
        ".seprator-version.json",
    ] {
        let p = panel_root.join(rel);
        if p.is_file() {
            std::fs::remove_file(&p).map_err(|source| CompatError::Io {
                path: p.display().to_string(),
                source,
            })?;
            removed_paths.push(p);
        }
    }

    for rel in [
        "public/assets/seprator",
        "public/seprator-app",
        "themes/seprator",
        "extensions/seprator",
    ] {
        let p = panel_root.join(rel);
        if p.is_dir() {
            std::fs::remove_dir_all(&p).map_err(|source| CompatError::Io {
                path: p.display().to_string(),
                source,
            })?;
            removed_paths.push(p);
        }
    }

    Ok(UninstallReport {
        cleaned_views,
        removed_paths,
    })
}

fn strip_blade_block(path: &Path) -> Result<bool, CompatError> {
    let mut content = std::fs::read_to_string(path).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })?;
    let mut changed = false;

    for (start_marker, end_marker) in [
        ("{{-- SEPRATOR:START --}}", "{{-- SEPRATOR:END --}}"),
        ("{{-- SEPRATOR:BODY_START --}}", "{{-- SEPRATOR:BODY_END --}}"),
    ] {
        if let Some(start) = content.find(start_marker) {
            if let Some(end_rel) = content[start..].find(end_marker) {
                let end = start + end_rel + end_marker.len();
                let inner = &content[start + start_marker.len()..start + end_rel];
                if start_marker == "{{-- SEPRATOR:BODY_START --}}" {
                    if let Some(else_pos) = inner.find("@else\n") {
                        if let Some(endif_pos) = inner.rfind("\n@endif") {
                            let stock = &inner[else_pos + "@else\n".len()..endif_pos];
                            content = format!("{}\n{stock}\n{}", content[..start].trim_end_matches('\n'), content[end..].trim_start_matches('\n'));
                            changed = true;
                            continue;
                        }
                    }
                }
                let before = content[..start].trim_end_matches('\n');
                let after = content[end..].trim_start_matches('\n');
                content = if before.is_empty() || after.is_empty() {
                    format!("{before}{after}")
                } else {
                    format!("{before}\n{after}")
                };
                changed = true;
            }
        }
    }

    if changed {
        std::fs::write(path, content).map_err(|source| CompatError::Io {
            path: path.display().to_string(),
            source,
        })?;
    }
    Ok(changed)
}

pub(crate) fn write_file_ensuring_parent(path: &Path, content: &str) -> Result<(), CompatError> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|source| CompatError::Io {
            path: parent.display().to_string(),
            source,
        })?;
    }
    std::fs::write(path, content).map_err(|source| CompatError::Io {
        path: path.display().to_string(),
        source,
    })
}
