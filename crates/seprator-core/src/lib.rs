//! Core shared library for Seprator (author: UNTILGAMER (UG88), v1.0.0).
//!
//! Pure Rust, zero OS/runtime coupling, compiles on native targets and `wasm32-unknown-unknown`.

pub mod addons;
pub mod api;
pub mod config;
pub mod i18n;
pub mod tokens;

pub use addons::{
    addons_by_category, addons_for_target, all_addons, egg_targets, find_addon, game_targets,
    AddonCategory, AddonDefinition, ALL_ADDONS,
};
pub use api::{
    AddonStateDto, AddonToggleRequest, ApiError, CompatDetectResponse, ContrastCheck,
    ContrastReport, HealthResponse, MinecraftStatusResponse, TelemetrySnapshot,
    ThemeCompileResponse,
};
pub use config::{BrandMetadata, PanelTarget, AUTHOR, COPYRIGHT_NOTICE, PRODUCT_NAME, VERSION};
pub use i18n::{
    is_supported_locale, validate_locale_bundle, validate_locale_json, I18nError,
    LocaleValidationReport, SUPPORTED_LOCALES,
};
pub use tokens::{contrast_ratio, parse_hex_rgba, SepratorTheme, TokenError};
