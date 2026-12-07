//! Browser WASM module for real-time Seprator theme CSS compilation and WCAG contrast validation.

use seprator_core::{contrast_ratio, SepratorTheme, ThemeCompileResponse};
use wasm_bindgen::prelude::*;

/// Compiles a `SepratorTheme` JSON string into `--seprator-*` CSS custom properties.
pub fn compile_theme_css_impl(theme_json: &str) -> Result<String, String> {
    let theme: SepratorTheme =
        serde_json::from_str(theme_json).map_err(|e| format!("invalid theme JSON: {e}"))?;
    Ok(theme.compile_css())
}

/// Compiles a `SepratorTheme` JSON string into a full `ThemeCompileResponse` JSON string
/// (CSS, Pterodactyl v2 `tokens.css`, and WCAG contrast report).
pub fn compile_theme_bundle_impl(theme_json: &str) -> Result<String, String> {
    let theme: SepratorTheme =
        serde_json::from_str(theme_json).map_err(|e| format!("invalid theme JSON: {e}"))?;
    let contrast_report = theme.validate_contrast().map_err(|e| e.to_string())?;
    let response = ThemeCompileResponse {
        css: theme.compile_css(),
        v2_tokens_css: theme.compile_v2_tokens_css(),
        contrast_report,
    };
    serde_json::to_string(&response).map_err(|e| format!("serialization error: {e}"))
}

/// Validates WCAG 2.1 contrast ratios for a `SepratorTheme` JSON string, returning `ContrastReport` JSON.
pub fn validate_theme_contrast_impl(theme_json: &str) -> Result<String, String> {
    let theme: SepratorTheme =
        serde_json::from_str(theme_json).map_err(|e| format!("invalid theme JSON: {e}"))?;
    let report = theme.validate_contrast().map_err(|e| e.to_string())?;
    serde_json::to_string(&report).map_err(|e| format!("serialization error: {e}"))
}

/// WASM export: compiles theme JSON to `--seprator-*` CSS.
#[wasm_bindgen]
pub fn compile_theme_css(theme_json: &str) -> Result<String, JsValue> {
    compile_theme_css_impl(theme_json).map_err(|e| JsValue::from_str(&e))
}

/// WASM export: compiles theme JSON to `ThemeCompileResponse` JSON (`css`, `v2_tokens_css`, `contrast_report`).
#[wasm_bindgen]
pub fn compile_theme_bundle(theme_json: &str) -> Result<String, JsValue> {
    compile_theme_bundle_impl(theme_json).map_err(|e| JsValue::from_str(&e))
}

/// WASM export: validates WCAG contrast for theme JSON, returning `ContrastReport` JSON.
#[wasm_bindgen]
pub fn validate_theme_contrast(theme_json: &str) -> Result<String, JsValue> {
    validate_theme_contrast_impl(theme_json).map_err(|e| JsValue::from_str(&e))
}

/// WASM export: computes WCAG 2.1 contrast ratio between two hex colors.
#[wasm_bindgen]
pub fn check_contrast_ratio(fg_hex: &str, bg_hex: &str) -> Result<f64, JsValue> {
    contrast_ratio(fg_hex, bg_hex).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use seprator_core::ContrastReport;

    #[test]
    fn compiles_default_theme_bundle_and_validates_contrast() {
        let default_json = serde_json::to_string(&SepratorTheme::default()).unwrap();

        let css = compile_theme_css_impl(&default_json).unwrap();
        assert!(css.contains("--seprator-primary: #6366F1;"));

        let bundle_json = compile_theme_bundle_impl(&default_json).unwrap();
        let bundle: ThemeCompileResponse = serde_json::from_str(&bundle_json).unwrap();
        assert!(bundle.contrast_report.passed_aa);
        assert!(bundle.v2_tokens_css.contains("--primary:"));

        let report_json = validate_theme_contrast_impl(&default_json).unwrap();
        let report: ContrastReport = serde_json::from_str(&report_json).unwrap();
        assert!(report.passed_aa);
    }

    #[test]
    fn rejects_invalid_json_or_bad_hex() {
        assert!(compile_theme_css_impl("{not-json").is_err());
        let bad_hex = r##"{"colors":{"text_primary":"not-a-hex"}}"##;
        assert!(validate_theme_contrast_impl(bad_hex).is_err());
    }
}
