//! Theme schema, `--seprator-*` CSS compiler, Pterodactyl v2 `tokens.css` emitter,
//! and WCAG 2.1 contrast validator.

use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::api::{ContrastCheck, ContrastReport};

/// Errors produced during theme color parsing or contrast validation.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum TokenError {
    #[error("invalid hex color '{0}' (expected #RGB, #RRGGBB, or #RRGGBBAA)")]
    InvalidHexColor(String),
}

/// Complete Seprator theme configuration.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct SepratorTheme {
    pub site: SiteSettings,
    pub colors: ColorTokens,
    pub surfaces: SurfaceTokens,
    pub borders: BorderTokens,
    pub buttons: ButtonTokens,
    pub typography: TypographyTokens,
    pub sidebar: SidebarSettings,
    pub auth: AuthSettings,
    pub server_display: ServerDisplaySettings,
    pub effects: EffectSettings,
    pub performance: PerformanceSettings,
    pub user_permissions: UserThemePermissions,
}

impl Default for SepratorTheme {
    fn default() -> Self {
        Self {
            site: SiteSettings::default(),
            colors: ColorTokens::default(),
            surfaces: SurfaceTokens::default(),
            borders: BorderTokens::default(),
            buttons: ButtonTokens::default(),
            typography: TypographyTokens::default(),
            sidebar: SidebarSettings::default(),
            auth: AuthSettings::default(),
            server_display: ServerDisplaySettings::default(),
            effects: EffectSettings::default(),
            performance: PerformanceSettings::default(),
            user_permissions: UserThemePermissions::default(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SiteSettings {
    pub title: String,
    pub description: String,
    pub favicon_url: String,
    pub logo_url: String,
    pub mark_url: String,
    pub enforce_important: bool,
}

impl Default for SiteSettings {
    fn default() -> Self {
        Self {
            title: "Seprator".to_string(),
            description: "High-performance multi-node server orchestration panel".to_string(),
            favicon_url: "/seprator-media/seprator-favicon.svg".to_string(),
            logo_url: "/seprator-media/seprator-mark.svg".to_string(),
            mark_url: "/seprator-media/seprator-mark.svg".to_string(),
            enforce_important: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct ColorTokens {
    pub primary: String,
    pub primary_hover: String,
    pub primary_deep: String,
    pub accent_cyan: String,
    pub secondary: String,
    pub accent: String,
    pub success: String,
    pub warning: String,
    pub destructive: String,
    pub destructive_text: String,
    pub text_primary: String,
    pub text_secondary: String,
    pub text_foreground: String,
    pub text_muted: String,
    pub text_subtle: String,
    pub text_destructive: String,
}

impl Default for ColorTokens {
    fn default() -> Self {
        Self {
            primary: "#6366F1".to_string(),
            primary_hover: "#818CF8".to_string(),
            primary_deep: "#4F46E5".to_string(),
            accent_cyan: "#22D3EE".to_string(),
            secondary: "#27272A".to_string(),
            accent: "#18181B".to_string(),
            success: "#10B981".to_string(),
            warning: "#F59E0B".to_string(),
            destructive: "#9F1239".to_string(),
            destructive_text: "#F43F5E".to_string(),
            text_primary: "#FAFAFA".to_string(),
            text_secondary: "#F4F4F5".to_string(),
            text_foreground: "#E4E4E7".to_string(),
            text_muted: "#A1A1AA".to_string(),
            text_subtle: "#71717A".to_string(),
            text_destructive: "#FFF1F2".to_string(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SurfaceTokens {
    pub background: String,
    pub sidebar: String,
    pub sidebar_accent: String,
    pub card: String,
    pub surface: String,
    pub muted: String,
    pub glass: String,
    pub tooltip: String,
}

impl Default for SurfaceTokens {
    fn default() -> Self {
        Self {
            background: "#09090B".to_string(),
            sidebar: "#111115".to_string(),
            sidebar_accent: "#27272A".to_string(),
            card: "#111115CC".to_string(),
            surface: "#18181B".to_string(),
            muted: "#27272A".to_string(),
            glass: "#87878746".to_string(),
            tooltip: "#18181B".to_string(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct BorderTokens {
    pub default: String,
    pub strong: String,
    pub subtle: String,
}

impl Default for BorderTokens {
    fn default() -> Self {
        Self {
            default: "#27272A".to_string(),
            strong: "#6366F1".to_string(),
            subtle: "#18181B".to_string(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct ButtonTokens {
    pub primary_bg: String,
    pub primary_text: String,
    pub primary_border: String,
    pub primary_hover_bg: String,
    pub primary_hover_text: String,
    pub primary_hover_border: String,
    pub secondary_bg: String,
    pub secondary_text: String,
    pub secondary_border: String,
    pub secondary_hover_bg: String,
    pub secondary_hover_text: String,
    pub secondary_hover_border: String,
}

impl Default for ButtonTokens {
    fn default() -> Self {
        Self {
            primary_bg: "#4F46E5".to_string(),
            primary_text: "#FFFFFF".to_string(),
            primary_border: "#6366F1".to_string(),
            primary_hover_bg: "#6366F1".to_string(),
            primary_hover_text: "#FFFFFF".to_string(),
            primary_hover_border: "#818CF8".to_string(),
            secondary_bg: "#27272A".to_string(),
            secondary_text: "#FAFAFA".to_string(),
            secondary_border: "#3F3F46".to_string(),
            secondary_hover_bg: "#3F3F46".to_string(),
            secondary_hover_text: "#FFFFFF".to_string(),
            secondary_hover_border: "#52525B".to_string(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct TypographyTokens {
    pub font_family: String,
    pub font_url: String,
    pub console_font: String,
}

impl Default for TypographyTokens {
    fn default() -> Self {
        Self {
            font_family: "'Poppins', 'Inter', system-ui, sans-serif".to_string(),
            font_url: String::new(),
            console_font: "'JetBrains Mono', ui-monospace, monospace".to_string(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SidebarSettings {
    pub layout: String,
    pub floating_layout: bool,
    pub collapse_mode: String,
    pub active_button_style: String,
    pub category_layout: String,
    pub show_page_title: bool,
}

impl Default for SidebarSettings {
    fn default() -> Self {
        Self {
            layout: "seprator-default".to_string(),
            floating_layout: true,
            collapse_mode: "collapsible".to_string(),
            active_button_style: "accent-pill".to_string(),
            category_layout: "default".to_string(),
            show_page_title: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AuthSettings {
    pub layout: String,
    pub split_side: String,
    pub disable_navigation: bool,
    pub custom_background_url: String,
}

impl Default for AuthSettings {
    fn default() -> Self {
        Self {
            layout: "split".to_string(),
            split_side: "right".to_string(),
            disable_navigation: false,
            custom_background_url: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct ServerDisplaySettings {
    pub default_layout: String,
    pub separate_ip_alias: bool,
}

impl Default for ServerDisplaySettings {
    fn default() -> Self {
        Self {
            default_layout: "card".to_string(),
            separate_ip_alias: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct EffectSettings {
    pub background_effect: String,
    pub winter_mode: bool,
    pub stars_enabled: bool,
    pub globe_enabled: bool,
}

impl Default for EffectSettings {
    fn default() -> Self {
        Self {
            background_effect: "none".to_string(),
            winter_mode: false,
            stars_enabled: false,
            globe_enabled: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct PerformanceSettings {
    pub blur_enabled: bool,
    pub blur_amount_px: u16,
    pub radius_amount_px: u16,
    pub animations_enabled: bool,
}

impl Default for PerformanceSettings {
    fn default() -> Self {
        Self {
            blur_enabled: true,
            blur_amount_px: 16,
            radius_amount_px: 8,
            animations_enabled: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct UserThemePermissions {
    pub colors: bool,
    pub background: bool,
    pub notifications: bool,
    pub privacy: bool,
}

impl Default for UserThemePermissions {
    fn default() -> Self {
        Self {
            colors: true,
            background: true,
            notifications: true,
            privacy: true,
        }
    }
}

impl SepratorTheme {
    /// Compiles the theme into deterministic `--seprator-*` CSS custom properties.
    pub fn compile_css(&self) -> String {
        let imp = if self.site.enforce_important {
            " !important"
        } else {
            ""
        };
        let primary_rgb = hex_to_rgb_triplet(&self.colors.primary).unwrap_or_else(|_| "99, 102, 241".to_string());
        let bg_rgb = hex_to_rgb_triplet(&self.surfaces.background).unwrap_or_else(|_| "9, 9, 11".to_string());
        let blur_px = if self.performance.blur_enabled {
            self.performance.blur_amount_px
        } else {
            0
        };

        let vars: [(&str, &str); 41] = [
            ("--seprator-primary", &self.colors.primary),
            ("--seprator-primary-hover", &self.colors.primary_hover),
            ("--seprator-primary-deep", &self.colors.primary_deep),
            ("--seprator-accent-cyan", &self.colors.accent_cyan),
            ("--seprator-secondary", &self.colors.secondary),
            ("--seprator-accent", &self.colors.accent),
            ("--seprator-success", &self.colors.success),
            ("--seprator-warning", &self.colors.warning),
            ("--seprator-destructive", &self.colors.destructive),
            ("--seprator-destructive-text", &self.colors.destructive_text),
            ("--seprator-text-primary", &self.colors.text_primary),
            ("--seprator-text-secondary", &self.colors.text_secondary),
            ("--seprator-text-foreground", &self.colors.text_foreground),
            ("--seprator-text-muted", &self.colors.text_muted),
            ("--seprator-text-subtle", &self.colors.text_subtle),
            ("--seprator-text-destructive", &self.colors.text_destructive),
            ("--seprator-background", &self.surfaces.background),
            ("--seprator-sidebar", &self.surfaces.sidebar),
            ("--seprator-surface-sidebar-accent", &self.surfaces.sidebar_accent),
            ("--seprator-card", &self.surfaces.card),
            ("--seprator-surface", &self.surfaces.surface),
            ("--seprator-muted", &self.surfaces.muted),
            ("--seprator-glass", &self.surfaces.glass),
            ("--seprator-tooltip", &self.surfaces.tooltip),
            ("--seprator-border-default", &self.borders.default),
            ("--seprator-border-strong", &self.borders.strong),
            ("--seprator-border-subtle", &self.borders.subtle),
            ("--seprator-button-primary-bg", &self.buttons.primary_bg),
            ("--seprator-button-primary-text", &self.buttons.primary_text),
            ("--seprator-button-primary-border", &self.buttons.primary_border),
            ("--seprator-button-primary-hover-bg", &self.buttons.primary_hover_bg),
            ("--seprator-button-primary-hover-text", &self.buttons.primary_hover_text),
            ("--seprator-button-primary-hover-border", &self.buttons.primary_hover_border),
            ("--seprator-button-secondary-bg", &self.buttons.secondary_bg),
            ("--seprator-button-secondary-text", &self.buttons.secondary_text),
            ("--seprator-button-secondary-border", &self.buttons.secondary_border),
            ("--seprator-button-secondary-hover-bg", &self.buttons.secondary_hover_bg),
            ("--seprator-button-secondary-hover-text", &self.buttons.secondary_hover_text),
            ("--seprator-button-secondary-hover-border", &self.buttons.secondary_hover_border),
            ("--seprator-font-family", &self.typography.font_family),
            ("--seprator-console-font", &self.typography.console_font),
        ];

        let mut out = String::from(":root {\n");
        for (name, val) in vars {
            out.push_str(&format!("  {name}: {val}{imp};\n"));
        }
        out.push_str(&format!("  --seprator-primary-rgb: {primary_rgb}{imp};\n"));
        out.push_str(&format!("  --seprator-background-rgb: {bg_rgb}{imp};\n"));
        out.push_str(&format!("  --seprator-component-blur-amount: {blur_px}px{imp};\n"));
        out.push_str(&format!(
            "  --seprator-component-radius-amount: {}px{imp};\n",
            self.performance.radius_amount_px
        ));
        out.push_str("}\n");
        out
    }

    /// Compiles Pterodactyl v2 `tokens.css` aliases mapped from `--seprator-*` variables.
    pub fn compile_v2_tokens_css(&self) -> String {
        format!(
            ":root {{\n  \
  --background: var(--seprator-background, {});\n  \
  --foreground: var(--seprator-text-primary, {});\n  \
  --card: var(--seprator-card, {});\n  \
  --card-foreground: var(--seprator-text-primary, {});\n  \
  --popover: var(--seprator-surface, {});\n  \
  --popover-foreground: var(--seprator-text-primary, {});\n  \
  --primary: var(--seprator-primary, {});\n  \
  --primary-foreground: var(--seprator-button-primary-text, {});\n  \
  --secondary: var(--seprator-secondary, {});\n  \
  --secondary-foreground: var(--seprator-text-secondary, {});\n  \
  --muted: var(--seprator-muted, {});\n  \
  --muted-foreground: var(--seprator-text-muted, {});\n  \
  --accent: var(--seprator-accent, {});\n  \
  --accent-foreground: var(--seprator-text-primary, {});\n  \
  --destructive: var(--seprator-destructive, {});\n  \
  --destructive-foreground: var(--seprator-text-destructive, {});\n  \
  --border: var(--seprator-border-default, {});\n  \
  --ring: var(--seprator-border-strong, {});\n  \
  --radius: var(--seprator-component-radius-amount, {}px);\n\
}}\n",
            self.surfaces.background,
            self.colors.text_primary,
            self.surfaces.card,
            self.colors.text_primary,
            self.surfaces.surface,
            self.colors.text_primary,
            self.colors.primary,
            self.buttons.primary_text,
            self.colors.secondary,
            self.colors.text_secondary,
            self.surfaces.muted,
            self.colors.text_muted,
            self.colors.accent,
            self.colors.text_primary,
            self.colors.destructive,
            self.colors.text_destructive,
            self.borders.default,
            self.borders.strong,
            self.performance.radius_amount_px,
        )
    }

    /// Validates WCAG 2.1 contrast ratios for key foreground/background pairs.
    pub fn validate_contrast(&self) -> Result<ContrastReport, TokenError> {
        let bg_rgb = parse_hex_opaque(&self.surfaces.background)?;
        let surface_rgb = composite_hex_over(&self.surfaces.surface, bg_rgb)?;
        let card_rgb = composite_hex_over(&self.surfaces.card, bg_rgb)?;
        let btn_primary_bg = composite_hex_over(&self.buttons.primary_bg, bg_rgb)?;
        let btn_secondary_bg = composite_hex_over(&self.buttons.secondary_bg, bg_rgb)?;
        let destructive_bg = composite_hex_over(&self.colors.destructive, bg_rgb)?;

        let pairs = [
            ("text_primary / background", &self.colors.text_primary, bg_rgb, &self.surfaces.background),
            ("text_muted / background", &self.colors.text_muted, bg_rgb, &self.surfaces.background),
            ("text_primary / surface", &self.colors.text_primary, surface_rgb, &self.surfaces.surface),
            ("text_primary / card", &self.colors.text_primary, card_rgb, &self.surfaces.card),
            ("button_primary_text / button_primary_bg", &self.buttons.primary_text, btn_primary_bg, &self.buttons.primary_bg),
            ("button_secondary_text / button_secondary_bg", &self.buttons.secondary_text, btn_secondary_bg, &self.buttons.secondary_bg),
            ("text_destructive / destructive", &self.colors.text_destructive, destructive_bg, &self.colors.destructive),
        ];

        let mut checks = Vec::with_capacity(pairs.len());
        let mut passed_aa = true;
        let mut passed_aaa = true;

        for (name, fg_hex, resolved_bg, bg_hex) in pairs {
            let fg_rgb = composite_hex_over(fg_hex, resolved_bg)?;
            let ratio = contrast_ratio_rgb(fg_rgb, resolved_bg);
            let aa_normal = ratio >= 4.5;
            let aa_large = ratio >= 3.0;
            let aaa_normal = ratio >= 7.0;
            if !aa_normal {
                passed_aa = false;
            }
            if !aaa_normal {
                passed_aaa = false;
            }
            checks.push(ContrastCheck {
                name: name.to_string(),
                foreground: fg_hex.clone(),
                background: bg_hex.clone(),
                ratio: (ratio * 100.0).round() / 100.0,
                aa_normal,
                aa_large,
                aaa_normal,
            });
        }

        Ok(ContrastReport {
            passed_aa,
            passed_aaa,
            checks,
        })
    }
}

/// Parses `#RGB`, `#RRGGBB`, or `#RRGGBBAA` into `(r, g, b, alpha)` where `alpha` is in `0.0..=1.0`.
pub fn parse_hex_rgba(hex: &str) -> Result<(u8, u8, u8, f64), TokenError> {
    let raw = hex.trim().strip_prefix('#').ok_or_else(|| TokenError::InvalidHexColor(hex.to_string()))?;
    match raw.len() {
        3 => {
            let r = u8::from_str_radix(&raw[0..1], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            let g = u8::from_str_radix(&raw[1..2], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            let b = u8::from_str_radix(&raw[2..3], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            Ok((r * 17, g * 17, b * 17, 1.0))
        }
        6 => {
            let r = u8::from_str_radix(&raw[0..2], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            let g = u8::from_str_radix(&raw[2..4], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            let b = u8::from_str_radix(&raw[4..6], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            Ok((r, g, b, 1.0))
        }
        8 => {
            let r = u8::from_str_radix(&raw[0..2], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            let g = u8::from_str_radix(&raw[2..4], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            let b = u8::from_str_radix(&raw[4..6], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            let a = u8::from_str_radix(&raw[6..8], 16).map_err(|_| TokenError::InvalidHexColor(hex.to_string()))?;
            Ok((r, g, b, f64::from(a) / 255.0))
        }
        _ => Err(TokenError::InvalidHexColor(hex.to_string())),
    }
}

fn parse_hex_opaque(hex: &str) -> Result<(u8, u8, u8), TokenError> {
    let (r, g, b, _) = parse_hex_rgba(hex)?;
    Ok((r, g, b))
}

fn hex_to_rgb_triplet(hex: &str) -> Result<String, TokenError> {
    let (r, g, b, _) = parse_hex_rgba(hex)?;
    Ok(format!("{r}, {g}, {b}"))
}

fn composite_hex_over(fg_hex: &str, bg: (u8, u8, u8)) -> Result<(u8, u8, u8), TokenError> {
    let (r, g, b, a) = parse_hex_rgba(fg_hex)?;
    Ok(composite_over((r, g, b, a), bg))
}

/// Alpha-composites `fg` over opaque `bg`.
pub fn composite_over(fg: (u8, u8, u8, f64), bg: (u8, u8, u8)) -> (u8, u8, u8) {
    let a = fg.3.clamp(0.0, 1.0);
    let blend = |f: u8, b: u8| -> u8 {
        ((f64::from(f) * a) + (f64::from(b) * (1.0 - a))).round().clamp(0.0, 255.0) as u8
    };
    (blend(fg.0, bg.0), blend(fg.1, bg.1), blend(fg.2, bg.2))
}

/// Computes WCAG 2.1 relative luminance for an sRGB triplet.
pub fn relative_luminance(rgb: (u8, u8, u8)) -> f64 {
    fn channel(c: u8) -> f64 {
        let s = f64::from(c) / 255.0;
        if s <= 0.03928 {
            s / 12.92
        } else {
            ((s + 0.055) / 1.055).powf(2.4)
        }
    }
    0.2126 * channel(rgb.0) + 0.7152 * channel(rgb.1) + 0.0722 * channel(rgb.2)
}

/// Computes WCAG 2.1 contrast ratio between two hex colors (ignoring alpha on background).
pub fn contrast_ratio(fg_hex: &str, bg_hex: &str) -> Result<f64, TokenError> {
    let bg = parse_hex_opaque(bg_hex)?;
    let fg = composite_hex_over(fg_hex, bg)?;
    Ok(contrast_ratio_rgb(fg, bg))
}

fn contrast_ratio_rgb(fg: (u8, u8, u8), bg: (u8, u8, u8)) -> f64 {
    let l1 = relative_luminance(fg);
    let l2 = relative_luminance(bg);
    let (lighter, darker) = if l1 >= l2 { (l1, l2) } else { (l2, l1) };
    (lighter + 0.05) / (darker + 0.05)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_theme_compiles_css_and_v2_tokens() {
        let theme = SepratorTheme::default();
        let css = theme.compile_css();
        assert!(css.contains("--seprator-primary: #6366F1;"));
        assert!(css.contains("--seprator-primary-rgb: 99, 102, 241;"));
        assert!(css.contains("--seprator-background: #09090B;"));
        assert!(!css.contains("!important"));

        let v2 = theme.compile_v2_tokens_css();
        assert!(v2.contains("--primary: var(--seprator-primary, #6366F1);"));
        assert!(v2.contains("--radius: var(--seprator-component-radius-amount, 8px);"));
    }

    #[test]
    fn enforce_important_adds_important_suffix() {
        let mut theme = SepratorTheme::default();
        theme.site.enforce_important = true;
        let css = theme.compile_css();
        assert!(css.contains("--seprator-primary: #6366F1 !important;"));
    }

    #[test]
    fn default_theme_passes_wcag_aa() {
        let theme = SepratorTheme::default();
        let report = theme.validate_contrast().expect("valid default colors");
        assert!(report.passed_aa, "expected default theme to pass WCAG AA: {report:?}");
        assert_eq!(report.checks.len(), 7);
    }

    #[test]
    fn low_contrast_theme_fails_wcag_aa() {
        let mut theme = SepratorTheme::default();
        theme.colors.text_primary = "#111111".to_string();
        theme.surfaces.background = "#09090B".to_string();
        let report = theme.validate_contrast().expect("valid hex");
        assert!(!report.passed_aa);
        assert!(!report.checks[0].aa_normal);
    }

    #[test]
    fn contrast_ratio_black_on_white_is_21() {
        let ratio = contrast_ratio("#000000", "#FFFFFF").unwrap();
        assert!((ratio - 21.0).abs() < 0.01);
    }

    #[test]
    fn hex_parsing_handles_short_and_alpha_and_rejects_invalid() {
        assert_eq!(parse_hex_rgba("#fff").unwrap(), (255, 255, 255, 1.0));
        let (_, _, _, alpha) = parse_hex_rgba("#111115CC").unwrap();
        assert!((alpha - (204.0 / 255.0)).abs() < 0.001);
        assert!(parse_hex_rgba("6366F1").is_err());
        assert!(parse_hex_rgba("#ZZZZZZ").is_err());
    }

    #[test]
    fn partial_json_deserializes_with_defaults() {
        let json = r##"{"colors":{"primary":"#22D3EE"}}"##;
        let theme: SepratorTheme = serde_json::from_str(json).unwrap();
        assert_eq!(theme.colors.primary, "#22D3EE");
        assert_eq!(theme.surfaces.background, "#09090B");
        assert_eq!(theme.site.title, "Seprator");
    }
}
