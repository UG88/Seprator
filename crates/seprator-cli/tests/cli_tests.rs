use std::fs;
use std::path::Path;

use clap::Parser;
use ed25519_dalek::{Signer, SigningKey};
use flate2::write::GzEncoder;
use flate2::Compression;
use seprator_cli::backup::{
    create_atomic_backup, list_backups, restore_backup, MAX_BACKUPS,
};
use seprator_cli::build_cmd::generate_sri_manifest;
use seprator_cli::cli::{Cli, Commands, ThemeCommands};
use seprator_cli::manifest::{
    hex_encode, is_newer_version, sha256_hex, verify_manifest_and_archive, ReleaseManifest,
};
use seprator_cli::{execute, format_version_string};
use tar::Builder;
use tempfile::TempDir;

#[test]
fn version_string_matches_brand_spec() {
    assert_eq!(format_version_string(), "Seprator v1.0.0 by UNTILGAMER (UG88)");
}

#[test]
fn semver_comparison_works() {
    assert!(is_newer_version("1.0.1", "1.0.0"));
    assert!(is_newer_version("v2.0.0", "1.9.9"));
    assert!(!is_newer_version("1.0.0", "1.0.0"));
    assert!(!is_newer_version("0.9.5", "1.0.0"));
}

#[test]
fn sha256_and_ed25519_manifest_verification() {
    let payload = b"seprator-release-archive-bytes";
    let sha = sha256_hex(payload);

    let secret = [7u8; 32];
    let signing_key = SigningKey::from_bytes(&secret);
    let pubkey_hex = hex_encode(signing_key.verifying_key().as_bytes());

    let signed_msg = format!("1.0.1:stable:{sha}");
    let sig = signing_key.sign(signed_msg.as_bytes());

    let manifest = ReleaseManifest {
        version: "1.0.1".to_string(),
        channel: "stable".to_string(),
        sha256: sha,
        signature: hex_encode(&sig.to_bytes()),
        download_url: "https://example.invalid/seprator.tar.gz".to_string(),
    };

    verify_manifest_and_archive(&manifest, payload, &pubkey_hex).unwrap();

    // Tampered payload must fail SHA-256 check
    assert!(verify_manifest_and_archive(&manifest, b"tampered", &pubkey_hex).is_err());

    // Tampered signature must fail Ed25519 check
    let mut bad_sig_manifest = manifest.clone();
    bad_sig_manifest.signature = "00".repeat(64);
    assert!(verify_manifest_and_archive(&bad_sig_manifest, payload, &pubkey_hex).is_err());
}

#[test]
fn atomic_backup_prunes_to_max_backups_and_restores() {
    let src = TempDir::new().unwrap();
    let backups = TempDir::new().unwrap();
    let restore_dest = TempDir::new().unwrap();

    fs::write(src.path().join("marker.txt"), "hello-seprator").unwrap();

    for i in 0..7 {
        std::thread::sleep(std::time::Duration::from_millis(5));
        create_atomic_backup(src.path(), backups.path(), &format!("snap_{i}")).unwrap();
    }

    let kept = list_backups(backups.path()).unwrap();
    assert_eq!(kept.len(), MAX_BACKUPS);
    assert_eq!(MAX_BACKUPS, 5);

    restore_backup(backups.path(), None, restore_dest.path()).unwrap();
    let restored_content = fs::read_to_string(restore_dest.path().join("marker.txt")).unwrap();
    assert_eq!(restored_content, "hello-seprator");
}

#[test]
fn sri_manifest_generates_sha384_hashes() {
    let dir = TempDir::new().unwrap();
    fs::write(dir.path().join("app.js"), b"console.log('seprator');").unwrap();
    fs::write(dir.path().join("style.css"), b"body{color:#fff}").unwrap();
    fs::write(dir.path().join("ignore.txt"), b"ignored").unwrap();

    let manifest = generate_sri_manifest(dir.path()).unwrap();
    assert_eq!(manifest.len(), 2);
    assert!(manifest["app.js"].starts_with("sha384-"));
    assert!(manifest["style.css"].starts_with("sha384-"));
}

#[test]
fn cli_parses_all_subcommands_and_runs_theme_and_update() {
    // Parse check for all subcommands
    assert!(Cli::try_parse_from(["seprator", "version"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "doctor", "--panel-path", "/tmp/p"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "install", "--target", "v1", "--non-interactive"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "install", "--target", "v2", "--non-interactive"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "install", "--non-interactive"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "rollback"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "watch", "--once"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "theme", "validate"]).is_ok());
    assert!(Cli::try_parse_from(["seprator", "build", "--skip-install"]).is_ok());

    // End-to-end theme validate + compile-css + update with signed archive
    let panel = TempDir::new().unwrap();
    fs::write(
        panel.path().join("composer.json"),
        r#"{"name":"pterodactyl/panel"}"#,
    )
    .unwrap();
    fs::write(panel.path().join("webpack.config.js"), "").unwrap();

    execute(Cli {
        command: Commands::Theme {
            action: ThemeCommands::Validate { input: None },
        },
    })
    .unwrap();

    let css_out = panel.path().join("compiled.css");
    execute(Cli {
        command: Commands::Theme {
            action: ThemeCommands::CompileCss {
                input: None,
                output: Some(css_out.clone()),
                v2: false,
            },
        },
    })
    .unwrap();
    assert!(fs::read_to_string(&css_out).unwrap().contains("--seprator-"));

    // Create a signed update archive
    let archive_src = TempDir::new().unwrap();
    fs::write(archive_src.path().join("updated_flag.txt"), "v1.0.1").unwrap();
    let archive_path = panel.path().join("release.tar.gz");
    {
        let file = fs::File::create(&archive_path).unwrap();
        let enc = GzEncoder::new(file, Compression::default());
        let mut tar = Builder::new(enc);
        tar.append_dir_all(".", archive_src.path()).unwrap();
        tar.into_inner().unwrap().finish().unwrap();
    }

    let archive_bytes = fs::read(&archive_path).unwrap();
    let sha = sha256_hex(&archive_bytes);
    let signing_key = SigningKey::from_bytes(&[9u8; 32]);
    let pubkey_hex = hex_encode(signing_key.verifying_key().as_bytes());
    let sig = signing_key.sign(format!("1.0.1:stable:{sha}").as_bytes());
    let manifest_path = panel.path().join("manifest.json");
    fs::write(
        &manifest_path,
        serde_json::to_string(&ReleaseManifest {
            version: "1.0.1".to_string(),
            channel: "stable".to_string(),
            sha256: sha,
            signature: hex_encode(&sig.to_bytes()),
            download_url: "https://example.invalid/release.tar.gz".to_string(),
        })
        .unwrap(),
    )
    .unwrap();

    let backup_dir = TempDir::new().unwrap();
    execute(Cli {
        command: Commands::Update {
            panel_path: panel.path().to_path_buf(),
            channel: seprator_cli::cli::ReleaseChannel::Stable,
            local_archive: Some(archive_path),
            manifest: Some(manifest_path),
            public_key: Some(pubkey_hex),
            backup_dir: Some(backup_dir.path().to_path_buf()),
        },
    })
    .unwrap();

    assert!(Path::new(&panel.path().join("updated_flag.txt")).is_file());
    assert!(Path::new(&panel.path().join(".seprator-version.json")).is_file());

    // Uninstall command cleans Seprator artifacts
    assert!(Cli::try_parse_from(["seprator", "uninstall", "--restore-backup"]).is_ok());
    execute(Cli {
        command: Commands::Uninstall {
            panel_path: panel.path().to_path_buf(),
            restore_backup: false,
            backup_dir: None,
        },
    })
    .unwrap();
    assert!(!Path::new(&panel.path().join(".seprator-version.json")).exists());
}

#[test]
fn preflight_aborts_on_target_mismatch_without_touching_files_and_passes_when_valid() {
    use seprator_cli::cli::InstallTarget;

    // 1. Mock Pterodactyl v1 panel
    let v1_panel = TempDir::new().unwrap();
    fs::write(
        v1_panel.path().join("composer.json"),
        r#"{"name":"pterodactyl/panel","require":{"laravel/framework":"^10.0"}}"#,
    )
    .unwrap();
    fs::write(v1_panel.path().join(".env"), "APP_ENV=production\n").unwrap();
    fs::write(v1_panel.path().join("webpack.config.js"), "").unwrap();
    fs::create_dir_all(v1_panel.path().join("resources/views/templates")).unwrap();
    fs::write(
        v1_panel
            .path()
            .join("resources/views/templates/wrapper.blade.php"),
        "<html><head></head><body></body></html>",
    )
    .unwrap();

    let v1_backup = TempDir::new().unwrap();
    // Requesting --target v2 on a v1 panel must abort BEFORE creating backup or modifying files
    let err = execute(Cli {
        command: Commands::Install {
            panel_path: v1_panel.path().to_path_buf(),
            daemon_url: "http://127.0.0.1:8443".to_string(),
            backup_dir: Some(v1_backup.path().to_path_buf()),
            target: InstallTarget::V2,
            non_interactive: true,
        },
    })
    .unwrap_err();
    assert!(err.contains("--target v2"));
    assert!(err.contains("Pterodactyl v1"));
    assert!(list_backups(v1_backup.path()).unwrap().is_empty());

    // Valid --target v1 passes pre-flight and installs
    execute(Cli {
        command: Commands::Install {
            panel_path: v1_panel.path().to_path_buf(),
            daemon_url: "http://127.0.0.1:8443".to_string(),
            backup_dir: Some(v1_backup.path().to_path_buf()),
            target: InstallTarget::V1,
            non_interactive: true,
        },
    })
    .unwrap();
    assert_eq!(list_backups(v1_backup.path()).unwrap().len(), 1);
    assert!(v1_panel
        .path()
        .join("app/Providers/SepratorServiceProvider.php")
        .is_file());

    // 2. Mock Pterodactyl v2 panel
    let v2_panel = TempDir::new().unwrap();
    fs::write(
        v2_panel.path().join("composer.json"),
        r#"{"name":"pterodactyl/panel","require":{"laravel/framework":"^11.0"}}"#,
    )
    .unwrap();
    fs::write(v2_panel.path().join(".env"), "APP_ENV=production\n").unwrap();
    fs::write(v2_panel.path().join("vite.config.ts"), "").unwrap();
    fs::create_dir_all(v2_panel.path().join("themes")).unwrap();

    let v2_backup = TempDir::new().unwrap();
    // Requesting --target v1 on a v2 panel must abort BEFORE creating backup or modifying files
    let err = execute(Cli {
        command: Commands::Install {
            panel_path: v2_panel.path().to_path_buf(),
            daemon_url: "http://127.0.0.1:8443".to_string(),
            backup_dir: Some(v2_backup.path().to_path_buf()),
            target: InstallTarget::V1,
            non_interactive: true,
        },
    })
    .unwrap_err();
    assert!(err.contains("--target v1"));
    assert!(err.contains("Pterodactyl v2"));
    assert!(list_backups(v2_backup.path()).unwrap().is_empty());

    // Valid --target v2 passes pre-flight and installs
    execute(Cli {
        command: Commands::Install {
            panel_path: v2_panel.path().to_path_buf(),
            daemon_url: "http://127.0.0.1:8443".to_string(),
            backup_dir: Some(v2_backup.path().to_path_buf()),
            target: InstallTarget::V2,
            non_interactive: true,
        },
    })
    .unwrap();
    assert!(v2_panel.path().join("themes/seprator/theme.json").is_file());
}
