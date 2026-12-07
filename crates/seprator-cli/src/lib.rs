pub mod backup;
pub mod build_cmd;
pub mod cli;
pub mod doctor;
pub mod manifest;
pub mod theme_cmd;

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use clap::Parser;
use flate2::read::GzDecoder;
use seprator_compat::{apply_compat, detect_panel, DetectionReport, PanelTarget};
use seprator_core::config::{AUTHOR, PRODUCT_NAME, VERSION};
use tar::Archive;

use crate::backup::{create_atomic_backup, restore_backup};
use crate::cli::{Cli, Commands, InstallTarget, ThemeCommands};
use crate::manifest::{verify_manifest_and_archive, ReleaseManifest};

pub fn format_version_string() -> String {
    format!("{PRODUCT_NAME} v{VERSION} by {AUTHOR}")
}

pub fn default_backup_dir(panel_path: &Path) -> PathBuf {
    let name = panel_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("panel");
    panel_path.with_file_name(format!("{name}.seprator-backups"))
}

/// Pre-flight compatibility scanner run before modifying any panel files or creating backups.
pub fn preflight_scan(panel_path: &Path, requested: InstallTarget) -> Result<DetectionReport, String> {
    if !panel_path.is_dir() {
        return Err(format!(
            "Pre-flight failed: panel directory does not exist: {}",
            panel_path.display()
        ));
    }

    // Check writability using a temporary probe file (removed immediately).
    let probe = panel_path.join(".seprator-write-probe");
    fs::write(&probe, b"ok").map_err(|e| {
        format!(
            "Pre-flight failed: panel directory {} is not writable ({e})",
            panel_path.display()
        )
    })?;
    let _ = fs::remove_file(&probe);

    if !panel_path.join("composer.json").is_file() {
        return Err(format!(
            "Pre-flight failed: missing composer.json in {} (not a valid Laravel/Pterodactyl panel)",
            panel_path.display()
        ));
    }
    if !panel_path.join(".env").is_file() {
        return Err(format!(
            "Pre-flight failed: missing .env in {} (configure panel .env before installing Seprator)",
            panel_path.display()
        ));
    }

    let report = detect_panel(panel_path).map_err(|e| format!("Pre-flight failed: {e}"))?;
    match (requested, report.target) {
        (_, PanelTarget::Unknown) => {
            return Err(format!(
                "Pre-flight failed: could not detect Pterodactyl v1, v2, or Pelican at {}",
                panel_path.display()
            ));
        }
        (InstallTarget::V1, PanelTarget::PterodactylV2 | PanelTarget::Pelican) => {
            return Err(format!(
                "Pre-flight aborted: --target v1 was requested, but {} is {} (Vite/themes/extensions layout). Re-run with --target v2 or --target auto.",
                panel_path.display(),
                report.target
            ));
        }
        (InstallTarget::V2, PanelTarget::PterodactylV1) => {
            return Err(format!(
                "Pre-flight aborted: --target v2 was requested, but {} is Pterodactyl v1 (Webpack/Blade layout). Re-run with --target v1 or --target auto.",
                panel_path.display()
            ));
        }
        _ => {}
    }

    if report.target == PanelTarget::PterodactylV1
        && !panel_path
            .join("resources/views/templates/wrapper.blade.php")
            .is_file()
    {
        return Err(format!(
            "Pre-flight failed: Pterodactyl v1 detected at {}, but resources/views/templates/wrapper.blade.php is missing",
            panel_path.display()
        ));
    }

    Ok(report)
}

fn prompt_install_target(default_target: InstallTarget) -> Result<InstallTarget, String> {
    print!("Select panel target [auto/v1/v2] (default: {default_target}): ");
    io::stdout().flush().map_err(|e| e.to_string())?;
    let mut input = String::new();
    io::stdin().read_line(&mut input).map_err(|e| e.to_string())?;
    match input.trim().to_ascii_lowercase().as_str() {
        "" => Ok(default_target),
        "auto" => Ok(InstallTarget::Auto),
        "v1" | "1" => Ok(InstallTarget::V1),
        "v2" | "2" => Ok(InstallTarget::V2),
        other => Err(format!("invalid target '{other}' (expected auto, v1, or v2)")),
    }
}

pub fn run() -> Result<(), String> {
    let cli = Cli::parse();
    execute(cli)
}

pub fn execute(cli: Cli) -> Result<(), String> {
    match cli.command {
        Commands::Doctor { panel_path, json } => {
            let report = doctor::run_doctor(&panel_path);
            if json {
                let out = serde_json::to_string_pretty(&report).map_err(|e| e.to_string())?;
                println!("{out}");
            } else {
                println!("Seprator Doctor — {}", report.panel_path);
                for check in &report.checks {
                    let badge = if check.ok { "OK" } else { "FAIL" };
                    println!("  [{badge}] {}: {}", check.name, check.detail);
                }
            }
            Ok(())
        }
        Commands::Install {
            panel_path,
            daemon_url,
            backup_dir,
            target,
            non_interactive,
        } => {
            let chosen_target = if non_interactive {
                target
            } else {
                prompt_install_target(target)?
            };
            let preflight = preflight_scan(&panel_path, chosen_target)?;
            println!(
                "Pre-flight passed: {} (pipeline: {:?}, version: {})",
                preflight.target,
                preflight.asset_pipeline,
                preflight.panel_version.as_deref().unwrap_or("unknown")
            );
            let bdir = backup_dir.unwrap_or_else(|| default_backup_dir(&panel_path));
            let backup_path = create_atomic_backup(&panel_path, &bdir, "seprator_install")
                .map_err(|e| e.to_string())?;
            let (detection, _) =
                apply_compat(&panel_path, &daemon_url).map_err(|e| e.to_string())?;
            let css_files = theme_cmd::apply_theme(None, &panel_path)?;
            println!(
                "Installed Seprator ({}) — backup: {}, generated {} CSS file(s)",
                detection.target,
                backup_path.display(),
                css_files.len()
            );
            Ok(())
        }
        Commands::Update {
            panel_path,
            channel,
            local_archive,
            manifest,
            public_key,
            backup_dir,
        } => {
            let archive_path = local_archive
                .ok_or_else(|| "update requires --local-archive <path> in offline mode".to_string())?;
            let manifest_path = manifest
                .ok_or_else(|| "update requires --manifest <path> for SHA-256 + Ed25519 check".to_string())?;
            let pubkey = public_key
                .ok_or_else(|| "update requires --public-key <hex> for Ed25519 verification".to_string())?;

            let manifest_raw = fs::read_to_string(&manifest_path)
                .map_err(|e| format!("failed to read manifest: {e}"))?;
            let parsed_manifest: ReleaseManifest = serde_json::from_str(&manifest_raw)
                .map_err(|e| format!("invalid manifest json: {e}"))?;
            let archive_bytes = fs::read(&archive_path)
                .map_err(|e| format!("failed to read archive: {e}"))?;

            verify_manifest_and_archive(&parsed_manifest, &archive_bytes, &pubkey)
                .map_err(|e| e.to_string())?;

            let bdir = backup_dir.unwrap_or_else(|| default_backup_dir(&panel_path));
            let backup_path = create_atomic_backup(&panel_path, &bdir, "seprator_update")
                .map_err(|e| e.to_string())?;

            let dec = GzDecoder::new(&archive_bytes[..]);
            let mut tar = Archive::new(dec);
            tar.unpack(&panel_path)
                .map_err(|e| format!("failed to extract archive: {e}"))?;

            let version_meta = serde_json::json!({
                "version": parsed_manifest.version,
                "channel": channel.to_string(),
                "author": AUTHOR,
            });
            fs::write(
                panel_path.join(".seprator-version.json"),
                serde_json::to_string_pretty(&version_meta).unwrap(),
            )
            .map_err(|e| e.to_string())?;

            println!(
                "Updated Seprator to {} ({}) — backup at {}",
                parsed_manifest.version,
                channel,
                backup_path.display()
            );
            Ok(())
        }
        Commands::Rollback {
            panel_path,
            backup_dir,
            backup,
        } => {
            let bdir = backup_dir.unwrap_or_else(|| default_backup_dir(&panel_path));
            let restored =
                restore_backup(&bdir, backup.as_deref(), &panel_path).map_err(|e| e.to_string())?;
            println!("Rolled back {} from {}", panel_path.display(), restored.display());
            Ok(())
        }
        Commands::Watch {
            panel_path,
            channel,
            interval,
            once,
        } => {
            loop {
                let report = doctor::run_doctor(&panel_path);
                let healthy = report.checks.iter().any(|c| c.name == "Panel Detection" && c.ok);
                println!(
                    "[watch] channel={channel} panel={} healthy={healthy}",
                    panel_path.display()
                );
                if once {
                    break;
                }
                std::thread::sleep(Duration::from_secs(interval));
            }
            Ok(())
        }
        Commands::Theme { action } => match action {
            ThemeCommands::CompileCss { input, output, v2 } => {
                let css = theme_cmd::compile_css(input.as_deref(), v2)?;
                if let Some(out) = output {
                    fs::write(&out, &css).map_err(|e| e.to_string())?;
                    println!("Wrote compiled CSS to {}", out.display());
                } else {
                    print!("{css}");
                }
                Ok(())
            }
            ThemeCommands::Validate { input } => {
                let report = theme_cmd::validate_theme(input.as_deref())?;
                println!(
                    "Contrast validation: AA={} AAA={} ({} checks)",
                    report.passed_aa,
                    report.passed_aaa,
                    report.checks.len()
                );
                if !report.passed_aa {
                    return Err("WCAG AA contrast check failed".to_string());
                }
                Ok(())
            }
            ThemeCommands::Apply { input, panel_path } => {
                let written = theme_cmd::apply_theme(input.as_deref(), &panel_path)?;
                println!("Applied theme CSS: {}", written.join(", "));
                Ok(())
            }
        },
        Commands::Build {
            frontend_dir,
            out_dir,
            skip_install,
        } => {
            let manifest = build_cmd::run_build(&frontend_dir, &out_dir, skip_install)?;
            println!("Built frontend and wrote SRI manifest: {}", manifest.display());
            Ok(())
        }
        Commands::Version => {
            println!("{}", format_version_string());
            Ok(())
        }
        Commands::Uninstall {
            panel_path,
            restore_backup: do_restore,
            backup_dir,
        } => {
            let report = seprator_compat::uninstall_compat(&panel_path).map_err(|e| e.to_string())?;
            if do_restore {
                let bdir = backup_dir.unwrap_or_else(|| default_backup_dir(&panel_path));
                let restored = restore_backup(&bdir, None, &panel_path).map_err(|e| e.to_string())?;
                println!(
                    "Uninstalled Seprator (cleaned {} views, removed {} paths) and restored {}",
                    report.cleaned_views.len(),
                    report.removed_paths.len(),
                    restored.display()
                );
            } else {
                println!(
                    "Uninstalled Seprator (cleaned {} views, removed {} paths)",
                    report.cleaned_views.len(),
                    report.removed_paths.len()
                );
            }
            Ok(())
        }
    }
}
