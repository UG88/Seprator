//! Shared request/response DTOs for `sepratord`, `seprator-cli`, and `seprator-wasm`.

use serde::{Deserialize, Serialize};

use crate::addons::AddonCategory;
use crate::config::PanelTarget;

/// Health check payload returned by `/health`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HealthResponse {
    pub status: String,
    pub product: String,
    pub author: String,
    pub version: String,
    pub panel_target: Option<PanelTarget>,
}

/// Single WCAG contrast evaluation between a foreground and background color.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ContrastCheck {
    pub name: String,
    pub foreground: String,
    pub background: String,
    pub ratio: f64,
    pub aa_normal: bool,
    pub aa_large: bool,
    pub aaa_normal: bool,
}

/// Aggregated WCAG contrast validation report for a `SepratorTheme`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ContrastReport {
    pub passed_aa: bool,
    pub passed_aaa: bool,
    pub checks: Vec<ContrastCheck>,
}

/// Compiled CSS and contrast validation result for a theme.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ThemeCompileResponse {
    pub css: String,
    pub v2_tokens_css: String,
    pub contrast_report: ContrastReport,
}

/// Serializable addon state exposed over `/api/seprator/addons`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AddonStateDto {
    pub id: String,
    pub name: String,
    pub category: AddonCategory,
    pub description: String,
    pub v1_supported: bool,
    pub v2_supported: bool,
    pub enabled: bool,
    pub required_permissions: Vec<String>,
    #[serde(default)]
    pub game_targets: Vec<String>,
    #[serde(default)]
    pub egg_targets: Vec<String>,
    pub config: serde_json::Value,
}

/// Request payload to toggle or configure an addon.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AddonToggleRequest {
    pub enabled: bool,
    #[serde(default)]
    pub config: Option<serde_json::Value>,
}

/// Live Minecraft Java status query returned by the Minecraft player count addon.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MinecraftStatusResponse {
    pub players_online: u32,
    pub players_max: u32,
    pub version: String,
    pub motd: String,
    pub latency_ms: u64,
}

/// Panel detection summary returned by `/api/seprator/compat/detect`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CompatDetectResponse {
    pub target: Option<PanelTarget>,
    pub panel_path: String,
    pub laravel_version: Option<String>,
    pub has_vite: bool,
    pub has_themes_dir: bool,
    pub notes: Vec<String>,
}

/// Live telemetry snapshot streamed over SSE (`/api/seprator/telemetry/stream`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TelemetrySnapshot {
    pub timestamp_unix_ms: u64,
    pub cpu_percent: f64,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    pub disk_used_bytes: u64,
    pub disk_total_bytes: u64,
    pub rx_bytes_per_sec: u64,
    pub tx_bytes_per_sec: u64,
    pub active_servers: u32,
}

/// Standard API error body.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ApiError {
    pub code: String,
    pub message: String,
}
