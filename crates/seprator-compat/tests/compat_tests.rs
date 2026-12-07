use std::fs;
use std::path::Path;

use seprator_compat::{
    apply_compat, detect_panel, AssetPipeline, CompatApplyReport, PanelTarget,
};
use tempfile::TempDir;

fn write(root: &Path, rel: &str, content: &str) {
    let path = root.join(rel);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    fs::write(path, content).unwrap();
}

#[test]
fn detects_pterodactyl_v1_and_applies_idempotent_hooks() {
    let dir = TempDir::new().unwrap();
    write(
        dir.path(),
        "composer.json",
        r#"{"name":"pterodactyl/panel","require":{"laravel/framework":"^10.0"}}"#,
    );
    write(dir.path(), "webpack.config.js", "module.exports = {};");
    write(
        dir.path(),
        "config/app.php",
        "<?php return ['version' => '1.14.1'];",
    );
    write(
        dir.path(),
        "resources/views/templates/wrapper.blade.php",
        "<html><head><title>Panel</title></head><body></body></html>",
    );
    write(
        dir.path(),
        "resources/views/layouts/admin.blade.php",
        "<html><head></head><body class=\"skin-blue\"></body></html>",
    );

    let report = detect_panel(dir.path()).unwrap();
    assert_eq!(report.target, PanelTarget::PterodactylV1);
    assert_eq!(report.asset_pipeline, AssetPipeline::Webpack);
    assert_eq!(report.panel_version.as_deref(), Some("1.14.1"));

    // First apply
    let (_, apply1) = apply_compat(dir.path(), "http://127.0.0.1:8443").unwrap();
    assert!(matches!(apply1, CompatApplyReport::V1(_)));

    let wrapper_once =
        fs::read_to_string(dir.path().join("resources/views/templates/wrapper.blade.php")).unwrap();
    assert!(wrapper_once.contains("SEPRATOR:START"));
    assert!(wrapper_once.contains("SEPRATOR:BODY_START"));
    assert!(wrapper_once.contains("$useSepratorRoot"));
    assert!(wrapper_once.contains("base_path('seprator-panel-settings.json')"));
    assert!(wrapper_once.contains("request()->is('auth/*')"));
    assert!(wrapper_once.contains("/seprator-media/seprator-favicon.svg"));
    assert!(wrapper_once.contains("{{ basename($cssFile) }}"));
    assert!(wrapper_once.contains("{{ basename($sepratorJsFiles[0]) }}"));
    assert!(wrapper_once.contains("/api/seprator/client.css"));
    assert!(wrapper_once.contains("/api/seprator/client.js"));
    assert!(wrapper_once.contains("window.SepratorConfig"));

    let admin_once =
        fs::read_to_string(dir.path().join("resources/views/layouts/admin.blade.php")).unwrap();
    assert!(admin_once.contains("/api/seprator/admin.css"));
    assert!(admin_once.contains("/seprator-media/seprator-favicon.svg"));
    assert!(admin_once.contains("request()->is('admin/settings*')"));
    assert!(admin_once.contains("Seprator Theme Settings"));
    assert!(admin_once.contains("box box-primary"));
    assert!(admin_once.contains("/api/seprator/panel-settings"));
    assert!(admin_once.contains("/api/seprator/theme"));
    assert!(admin_once.contains("Brand Name"));
    assert!(admin_once.contains("Brand Logo URL"));
    assert!(admin_once.contains("Open Seprator Studio"));
    assert!(admin_once.contains("Preview Blocked"));
    assert!(admin_once.contains("/seprator"));
    assert!(!admin_once.contains("seprator-admin-switcher"));

    let provider_src = fs::read_to_string(
        dir.path()
            .join("app/Providers/SepratorServiceProvider.php"),
    )
    .unwrap();
    assert!(provider_src.contains("SAMEORIGIN"));
    assert!(dir.path().join("routes/seprator.php").is_file());
    assert!(dir
        .path()
        .join("public/assets/seprator/admin-seprator.css")
        .is_file());

    // Second apply must be idempotent (exactly one SEPRATOR:START marker)
    apply_compat(dir.path(), "http://127.0.0.1:8443").unwrap();
    let wrapper_twice =
        fs::read_to_string(dir.path().join("resources/views/templates/wrapper.blade.php")).unwrap();
    assert_eq!(wrapper_twice.matches("SEPRATOR:START").count(), 1);
    assert_eq!(wrapper_twice, wrapper_once);

    // Uninstall must cleanly strip Blade hooks and remove generated Seprator files
    let uninstall = seprator_compat::uninstall_compat(dir.path()).unwrap();
    assert_eq!(uninstall.cleaned_views.len(), 2);
    let wrapper_clean =
        fs::read_to_string(dir.path().join("resources/views/templates/wrapper.blade.php")).unwrap();
    assert!(!wrapper_clean.contains("SEPRATOR:START"));
    assert!(!wrapper_clean.contains("SEPRATOR:BODY_START"));
    assert!(wrapper_clean.contains("<title>Panel</title>"));
    assert!(!dir
        .path()
        .join("app/Providers/SepratorServiceProvider.php")
        .exists());
    assert!(!dir.path().join("routes/seprator.php").exists());
    assert!(!dir.path().join("public/assets/seprator").exists());
}

#[test]
fn detects_pterodactyl_v2_and_generates_theme_and_extension() {
    let dir = TempDir::new().unwrap();
    write(
        dir.path(),
        "composer.json",
        r#"{"name":"pterodactyl/panel","require":{"laravel/framework":"^11.0"}}"#,
    );
    write(dir.path(), "vite.config.ts", "export default {};");
    fs::create_dir_all(dir.path().join("themes")).unwrap();
    fs::create_dir_all(dir.path().join("extensions")).unwrap();

    let (report, apply) = apply_compat(dir.path(), "http://127.0.0.1:8443").unwrap();
    assert_eq!(report.target, PanelTarget::PterodactylV2);
    assert_eq!(report.asset_pipeline, AssetPipeline::Vite);
    assert!(matches!(apply, CompatApplyReport::V2(_)));

    let theme_json = fs::read_to_string(dir.path().join("themes/seprator/theme.json")).unwrap();
    assert!(theme_json.contains("UNTILGAMER (UG88)"));
    assert!(theme_json.contains("pterodactyl-v2"));
    assert!(dir.path().join("themes/seprator/tokens.css").is_file());
    assert!(dir.path().join("extensions/seprator/composer.json").is_file());
    assert!(dir
        .path()
        .join("extensions/seprator/src/Backend/SepratorExtensionServiceProvider.php")
        .is_file());
    assert!(dir
        .path()
        .join("extensions/seprator/src/Frontend/index.ts")
        .is_file());
}

#[test]
fn detects_pelican_via_filament_and_generates_pelican_theme() {
    let dir = TempDir::new().unwrap();
    write(
        dir.path(),
        "composer.json",
        r#"{"name":"pelican-dev/panel","require":{"laravel/framework":"^11.0","filament/filament":"^3.2"}}"#,
    );
    write(dir.path(), "vite.config.js", "export default {};");

    let (report, apply) = apply_compat(dir.path(), "http://127.0.0.1:8443").unwrap();
    assert_eq!(report.target, PanelTarget::Pelican);
    assert!(report.has_filament);
    match apply {
        CompatApplyReport::V2(v2) => assert!(v2.is_pelican),
        _ => panic!("expected V2 report for Pelican"),
    }

    let theme_json = fs::read_to_string(dir.path().join("themes/seprator/theme.json")).unwrap();
    assert!(theme_json.contains("\"target\": \"pelican\""));
}

#[test]
fn unknown_directory_returns_unsupported_error() {
    let dir = TempDir::new().unwrap();
    let report = detect_panel(dir.path()).unwrap();
    assert_eq!(report.target, PanelTarget::Unknown);
    assert!(apply_compat(dir.path(), "http://127.0.0.1:8443").is_err());
}
