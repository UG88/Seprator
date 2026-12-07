//! Brand metadata and panel target definitions for Seprator.

use serde::{Deserialize, Serialize};

/// Product name.
pub const PRODUCT_NAME: &str = "Seprator";

/// Original author / maintainer attribution.
pub const AUTHOR: &str = "UNTILGAMER (UG88)";

/// Current crate and release version.
pub const VERSION: &str = "1.0.0";

/// Standard copyright notice for UI footers and manifests.
pub const COPYRIGHT_NOTICE: &str = "© 2026 Seprator by UNTILGAMER (UG88). All rights reserved.";

/// Supported Pterodactyl / Pelican panel generations.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PanelTarget {
    PterodactylV1,
    PterodactylV2,
    Pelican,
}

impl PanelTarget {
    /// Returns a human-readable label for the panel target.
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::PterodactylV1 => "Pterodactyl v1",
            Self::PterodactylV2 => "Pterodactyl v2",
            Self::Pelican => "Pelican",
        }
    }
}

/// Brand identity and asset paths for Seprator.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BrandMetadata {
    pub product: String,
    pub author: String,
    pub version: String,
    pub copyright: String,
    pub logo_svg_path: String,
    pub mark_svg_path: String,
    pub favicon_svg_path: String,
    pub banner_svg_path: String,
}

impl Default for BrandMetadata {
    fn default() -> Self {
        Self {
            product: PRODUCT_NAME.to_string(),
            author: AUTHOR.to_string(),
            version: VERSION.to_string(),
            copyright: COPYRIGHT_NOTICE.to_string(),
            logo_svg_path: "assets/seprator-logo.svg".to_string(),
            mark_svg_path: "assets/seprator-mark.svg".to_string(),
            favicon_svg_path: "assets/seprator-favicon.svg".to_string(),
            banner_svg_path: "assets/seprator-banner.svg".to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn brand_metadata_defaults_match_spec() {
        let meta = BrandMetadata::default();
        assert_eq!(meta.product, "Seprator");
        assert_eq!(meta.author, "UNTILGAMER (UG88)");
        assert_eq!(meta.version, "1.0.0");
        assert!(meta.copyright.contains("UNTILGAMER (UG88)"));
        assert_eq!(meta.logo_svg_path, "assets/seprator-logo.svg");
    }
}
