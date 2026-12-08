//! Shared server configuration and thread-safe application state for `sepratord`.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};

use seprator_core::{PanelTarget, SepratorTheme};
use serde::{Deserialize, Serialize};

/// Theme mode for Pterodactyl Client or Admin views.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum PanelThemeMode {
    #[default]
    Seprator,
    Pterodactyl,
}

/// Persisted panel theme mode settings for Client and Admin UIs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct PanelSettings {
    pub client_theme: PanelThemeMode,
    pub admin_theme: PanelThemeMode,
}

impl Default for PanelSettings {
    fn default() -> Self {
        Self {
            client_theme: PanelThemeMode::Seprator,
            admin_theme: PanelThemeMode::Seprator,
        }
    }
}

/// Runtime configuration for `seprator-server`.
#[derive(Debug, Clone)]
pub struct ServerConfig {
    pub bind_addr: String,
    pub panel_root: Option<PathBuf>,
    pub panel_origin: String,
    pub media_dir: PathBuf,
    pub telemetry_interval_ms: u64,
}

impl Default for ServerConfig {
    fn default() -> Self {
        Self {
            bind_addr: "127.0.0.1:8443".to_string(),
            panel_root: None,
            panel_origin: "http://127.0.0.1".to_string(),
            media_dir: PathBuf::from("assets"),
            telemetry_interval_ms: 1000,
        }
    }
}

/// Per-addon mutable override stored in memory.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddonOverride {
    pub enabled: bool,
    pub config: serde_json::Value,
}

/// Shared state passed to all Axum route handlers.
#[derive(Clone)]
pub struct AppState {
    pub config: Arc<ServerConfig>,
    pub theme: Arc<RwLock<SepratorTheme>>,
    pub addons: Arc<RwLock<HashMap<String, AddonOverride>>>,
    pub panel_settings: Arc<RwLock<PanelSettings>>,
    pub(crate) world_transfers: Arc<tokio::sync::Semaphore>,
    pub(crate) game_config_locks: Arc<[tokio::sync::Mutex<()>; 64]>,
    pub(crate) assistant_requests: Arc<tokio::sync::Mutex<Vec<(String, std::time::Instant)>>>,
    pub(crate) dns_lock: Arc<tokio::sync::Mutex<()>>,
    pub log_share_lock: Arc<tokio::sync::Mutex<()>>,
    pub http_client: reqwest::Client,
}

impl AppState {
    /// Creates a new `AppState` with persisted `SepratorTheme` and `PanelSettings`
    /// loaded from disk if present, plus empty addon overrides.
    pub fn new(config: ServerConfig) -> Self {
        let settings_path = panel_settings_path(&config);
        let initial_settings = std::fs::read_to_string(&settings_path)
            .ok()
            .and_then(|raw| serde_json::from_str::<PanelSettings>(&raw).ok())
            .unwrap_or_default();

        let theme_file = theme_path(&config);
        let initial_theme = std::fs::read_to_string(&theme_file)
            .ok()
            .and_then(|raw| serde_json::from_str::<SepratorTheme>(&raw).ok())
            .unwrap_or_default();

        let initial_addons = std::fs::read_to_string(addons_path(&config))
            .ok()
            .and_then(|raw| serde_json::from_str::<HashMap<String, AddonOverride>>(&raw).ok())
            .unwrap_or_default();

        let http_client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .unwrap_or_default();

        Self {
            config: Arc::new(config),
            theme: Arc::new(RwLock::new(initial_theme)),
            addons: Arc::new(RwLock::new(initial_addons)),
            panel_settings: Arc::new(RwLock::new(initial_settings)),
            world_transfers: Arc::new(tokio::sync::Semaphore::new(2)),
            game_config_locks: Arc::new(std::array::from_fn(|_| tokio::sync::Mutex::new(()))),
            assistant_requests: Arc::new(tokio::sync::Mutex::new(Vec::new())),
            dns_lock: Arc::new(tokio::sync::Mutex::new(())),
            log_share_lock: Arc::new(tokio::sync::Mutex::new(())),
            http_client,
        }
    }

    /// Returns the filesystem path where `seprator-panel-settings.json` is persisted.
    pub fn panel_settings_path(&self) -> PathBuf {
        panel_settings_path(&self.config)
    }

    /// Returns the filesystem path where `seprator-theme.json` is persisted.
    pub fn theme_path(&self) -> PathBuf {
        theme_path(&self.config)
    }

    /// Detects the configured panel target, if `panel_root` is set and valid.
    pub fn detect_configured_target(&self) -> Option<PanelTarget> {
        let root = self.config.panel_root.as_ref()?;
        let report = seprator_compat::detect_panel(root).ok()?;
        map_compat_target(report.target)
    }
}

/// Resolves the persisted addon state alongside panel configuration.
pub fn addons_path(config: &ServerConfig) -> PathBuf {
    match &config.panel_root {
        Some(root) => root.join("seprator-addons.json"),
        None => PathBuf::from("seprator-addons.json"),
    }
}

/// Resolves expiring console-log shares outside the publicly served static-media directory.
pub fn log_shares_path(config: &ServerConfig) -> PathBuf {
    config
        .media_dir
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("seprator-log-shares")
}

/// Resolves `seprator-panel-settings.json` alongside `panel_root` or in the current directory.
pub fn panel_settings_path(config: &ServerConfig) -> PathBuf {
    match &config.panel_root {
        Some(root) => root.join("seprator-panel-settings.json"),
        None => PathBuf::from("seprator-panel-settings.json"),
    }
}

/// Resolves `seprator-theme.json` alongside `panel_root` or in the current directory.
pub fn theme_path(config: &ServerConfig) -> PathBuf {
    match &config.panel_root {
        Some(root) => root.join("seprator-theme.json"),
        None => PathBuf::from("seprator-theme.json"),
    }
}

/// Maps `seprator_compat::PanelTarget` to `Option<seprator_core::PanelTarget>`.
pub fn map_compat_target(target: seprator_compat::PanelTarget) -> Option<PanelTarget> {
    match target {
        seprator_compat::PanelTarget::PterodactylV1 => Some(PanelTarget::PterodactylV1),
        seprator_compat::PanelTarget::PterodactylV2 => Some(PanelTarget::PterodactylV2),
        seprator_compat::PanelTarget::Pelican => Some(PanelTarget::Pelican),
        seprator_compat::PanelTarget::Unknown => None,
    }
}
