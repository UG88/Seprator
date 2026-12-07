use std::path::Path;
use std::process::Command;

use serde::Serialize;
use seprator_compat::{detect_panel, DetectionReport};

#[derive(Debug, Clone, Serialize)]
pub struct CheckItem {
    pub name: String,
    pub ok: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DoctorReport {
    pub panel_path: String,
    pub panel_detection: Option<DetectionReport>,
    pub checks: Vec<CheckItem>,
}

/// Runs environment and panel diagnostics against `panel_path`.
pub fn run_doctor(panel_path: &Path) -> DoctorReport {
    let mut checks = Vec::new();

    // 1. Panel detection
    let panel_detection = match detect_panel(panel_path) {
        Ok(report) => {
            checks.push(CheckItem {
                name: "Panel Detection".to_string(),
                ok: report.target != seprator_compat::PanelTarget::Unknown,
                detail: format!(
                    "{} (pipeline: {:?}, version: {})",
                    report.target,
                    report.asset_pipeline,
                    report.panel_version.as_deref().unwrap_or("unknown")
                ),
            });
            Some(report)
        }
        Err(err) => {
            checks.push(CheckItem {
                name: "Panel Detection".to_string(),
                ok: false,
                detail: err.to_string(),
            });
            None
        }
    };

    // 2. PHP CLI
    checks.push(probe_command("PHP CLI", "php", &["-v"]));

    // 3. Composer
    checks.push(probe_command("Composer", "composer", &["--version"]));

    // 4. Node / pnpm
    checks.push(probe_command("Node.js", "node", &["--version"]));
    checks.push(probe_command("pnpm", "pnpm", &["--version"]));

    // 5. Panel .env presence & writable storage
    let env_exists = panel_path.join(".env").is_file();
    checks.push(CheckItem {
        name: "Panel .env".to_string(),
        ok: env_exists,
        detail: if env_exists {
            ".env found".to_string()
        } else {
            "missing .env".to_string()
        },
    });

    DoctorReport {
        panel_path: panel_path.display().to_string(),
        panel_detection,
        checks,
    }
}

fn probe_command(label: &str, bin: &str, args: &[&str]) -> CheckItem {
    match Command::new(bin).args(args).output() {
        Ok(out) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let first_line = stdout.lines().next().unwrap_or("ok").trim().to_string();
            CheckItem {
                name: label.to_string(),
                ok: true,
                detail: first_line,
            }
        }
        Ok(out) => CheckItem {
            name: label.to_string(),
            ok: false,
            detail: format!("exited with {}", out.status),
        },
        Err(err) => CheckItem {
            name: label.to_string(),
            ok: false,
            detail: format!("not found ({err})"),
        },
    }
}
