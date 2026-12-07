use std::fs;
use std::path::Path;

use seprator_compat::{detect_panel, PanelTarget};
use seprator_core::api::ContrastReport;
use seprator_core::tokens::SepratorTheme;

/// Loads a `SepratorTheme` from `theme_json`, or returns `SepratorTheme::default()` if `None`.
pub fn load_theme(theme_json: Option<&Path>) -> Result<SepratorTheme, String> {
    match theme_json {
        Some(path) => {
            let raw = fs::read_to_string(path)
                .map_err(|e| format!("failed to read {}: {e}", path.display()))?;
            serde_json::from_str(&raw).map_err(|e| format!("invalid theme json: {e}"))
        }
        None => Ok(SepratorTheme::default()),
    }
}

/// Compiles `--seprator-*` CSS (and optional v2 `tokens.css`).
pub fn compile_css(theme_json: Option<&Path>, v2: bool) -> Result<String, String> {
    let theme = load_theme(theme_json)?;
    Ok(if v2 {
        theme.compile_v2_tokens_css()
    } else {
        theme.compile_css()
    })
}

/// Validates WCAG 2.1 contrast ratios for the given theme JSON (or default theme).
pub fn validate_theme(theme_json: Option<&Path>) -> Result<ContrastReport, String> {
    let theme = load_theme(theme_json)?;
    theme
        .validate_contrast()
        .map_err(|e| format!("contrast validation failed: {e}"))
}

/// Applies compiled theme CSS to the detected panel target under `panel_path`:
/// - v1: writes `public/assets/seprator/seprator.css`
/// - v2 / Pelican: writes `themes/seprator/tokens.css` (and `public/assets/seprator/seprator.css`)
pub fn apply_theme(theme_json: Option<&Path>, panel_path: &Path) -> Result<Vec<String>, String> {
    let theme = load_theme(theme_json)?;
    let report = detect_panel(panel_path).map_err(|e| e.to_string())?;
    let mut written = Vec::new();

    let v1_css_path = panel_path.join("public/assets/seprator/seprator.css");
    if let Some(parent) = v1_css_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&v1_css_path, theme.compile_css()).map_err(|e| e.to_string())?;
    written.push(v1_css_path.display().to_string());

    if matches!(
        report.target,
        PanelTarget::PterodactylV2 | PanelTarget::Pelican
    ) {
        let tokens_path = panel_path.join("themes/seprator/tokens.css");
        if let Some(parent) = tokens_path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&tokens_path, theme.compile_v2_tokens_css()).map_err(|e| e.to_string())?;
        written.push(tokens_path.display().to_string());
    }

    Ok(written)
}
