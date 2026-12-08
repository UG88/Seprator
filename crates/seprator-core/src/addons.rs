//! Declarative 61-addon registry across 15 categories with Pterodactyl v1/v2 support flags.

use serde::{Deserialize, Serialize};

use crate::api::AddonStateDto;
use crate::config::PanelTarget;

/// All 15 modular addon categories in Seprator.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum AddonCategory {
    Appearance,
    Billing,
    Database,
    Essentials,
    Management,
    Network,
    Security,
    Special,
    UserExperience,
    UserManagement,
    Minecraft,
    Ark,
    ArmaReforger,
    FiveM,
    Hytale,
}

impl AddonCategory {
    /// All 15 categories in canonical display order.
    pub const ALL: [AddonCategory; 15] = [
        Self::Appearance,
        Self::Billing,
        Self::Database,
        Self::Essentials,
        Self::Management,
        Self::Network,
        Self::Security,
        Self::Special,
        Self::UserExperience,
        Self::UserManagement,
        Self::Minecraft,
        Self::Ark,
        Self::ArmaReforger,
        Self::FiveM,
        Self::Hytale,
    ];

    pub fn display_name(&self) -> &'static str {
        match self {
            Self::Appearance => "Appearance",
            Self::Billing => "Billing",
            Self::Database => "Database",
            Self::Essentials => "Essentials",
            Self::Management => "Management",
            Self::Network => "Network",
            Self::Security => "Security",
            Self::Special => "Special",
            Self::UserExperience => "User Experience",
            Self::UserManagement => "User Management",
            Self::Minecraft => "Minecraft",
            Self::Ark => "Ark",
            Self::ArmaReforger => "Arma Reforger",
            Self::FiveM => "FiveM",
            Self::Hytale => "Hytale",
        }
    }
}

/// Static definition of a Seprator addon.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AddonDefinition {
    pub id: &'static str,
    pub name: &'static str,
    pub category: AddonCategory,
    pub description: &'static str,
    pub v1_supported: bool,
    pub v2_supported: bool,
    pub required_permissions: &'static [&'static str],
    pub default_enabled: bool,
}

impl AddonDefinition {
    /// Converts the static definition into a serializable DTO.
    pub fn to_state_dto(
        &self,
        enabled: Option<bool>,
        config: Option<serde_json::Value>,
    ) -> AddonStateDto {
        AddonStateDto {
            id: self.id.to_string(),
            name: self.name.to_string(),
            category: self.category,
            description: self.description.to_string(),
            v1_supported: self.v1_supported,
            v2_supported: self.v2_supported,
            enabled: enabled.unwrap_or(self.default_enabled),
            required_permissions: self
                .required_permissions
                .iter()
                .map(|s| (*s).to_string())
                .collect(),
            game_targets: game_targets(self.id)
                .iter()
                .map(|s| (*s).to_string())
                .collect(),
            egg_targets: egg_targets(self.id)
                .iter()
                .map(|s| (*s).to_string())
                .collect(),
            config: config.unwrap_or_else(|| serde_json::json!({})),
        }
    }

    /// Returns true if this addon supports the given `PanelTarget`.
    pub fn supports_target(&self, target: PanelTarget) -> bool {
        match target {
            PanelTarget::PterodactylV1 => self.v1_supported,
            PanelTarget::PterodactylV2 | PanelTarget::Pelican => self.v2_supported,
        }
    }
}

/// Game families for game-specific addons. An empty list means the addon is panel-wide.
pub fn game_targets(id: &str) -> &'static [&'static str] {
    if id.starts_with("minecraft-") {
        &["minecraft"]
    } else if id.starts_with("ark-") {
        &["ark"]
    } else if id.starts_with("arma-reforger-") {
        &["arma-reforger"]
    } else if id.starts_with("hytale-") {
        &["hytale"]
    } else if id == "fivem-utils" {
        &["fivem"]
    } else {
        &[]
    }
}

/// Edition-level constraints layered over the broad game family. Empty means all eggs in that family.
pub fn egg_targets(id: &str) -> &'static [&'static str] {
    match id {
        "minecraft-player-count"
        | "minecraft-motd-changer"
        | "minecraft-icon-changer"
        | "minecraft-mod-installer"
        | "minecraft-modpack-installer"
        | "minecraft-plugin-installer"
        | "minecraft-version-changer"
        | "minecraft-votifier-tester" => &["minecraft-java"],
        "minecraft-bedrock-map-manager"
        | "minecraft-bedrock-version-changer"
        | "minecraft-bedrock-pack-installer"
        | "minecraft-bedrock-script-installer" => &["minecraft-bedrock"],
        _ => &[],
    }
}

const fn addon(
    id: &'static str,
    name: &'static str,
    category: AddonCategory,
    description: &'static str,
    v1_supported: bool,
    v2_supported: bool,
    required_permissions: &'static [&'static str],
    default_enabled: bool,
) -> AddonDefinition {
    AddonDefinition {
        id,
        name,
        category,
        description,
        v1_supported,
        v2_supported,
        required_permissions,
        default_enabled,
    }
}

/// Complete registry of all 61 Seprator addons across 15 categories.
pub const ALL_ADDONS: [AddonDefinition; 61] = [
    // 1. Appearance (1)
    addon(
        "theme-settings",
        "Theme Settings",
        AddonCategory::Appearance,
        "User-level theme, accent, blur, and layout preferences.",
        true,
        true,
        &["theme.read"],
        true,
    ),
    // 2. Billing (1)
    addon(
        "billing",
        "Billing System",
        AddonCategory::Billing,
        "Storefront, plans, promo codes, invoices, credits, and auto-renewal.",
        true,
        true,
        &["billing.manage"],
        false,
    ),
    // 3. Database (1)
    addon(
        "database-manager",
        "Database Manager",
        AddonCategory::Database,
        "Enhanced database creation, password rotation, and phpMyAdmin SSO.",
        true,
        true,
        &["database.read"],
        true,
    ),
    // 4. Essentials (4)
    addon(
        "upload-from-url",
        "Upload from URL",
        AddonCategory::Essentials,
        "Fetch remote files directly into server storage with MIME validation.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "pwa",
        "Progressive Web App",
        AddonCategory::Essentials,
        "Installable PWA manifest, service worker caching, and offline fallback.",
        true,
        true,
        &[],
        true,
    ),
    addon(
        "direct-folder-upload",
        "Direct Folder Upload",
        AddonCategory::Essentials,
        "Upload nested directories directly via browser file manager.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "ddos-alert",
        "DDoS Alert",
        AddonCategory::Essentials,
        "Account-level DDoS telemetry and deduplicated webhook alerts.",
        true,
        true,
        &["alert.read"],
        false,
    ),
    // 5. Management (20)
    addon(
        "subdomain-manager",
        "Subdomain Manager",
        AddonCategory::Management,
        "Create and manage DNS SRV/A game subdomains.",
        true,
        true,
        &["allocation.read"],
        true,
    ),
    addon(
        "staff-request",
        "Staff Request",
        AddonCategory::Management,
        "Time-boxed server access requests for support staff.",
        true,
        true,
        &["user.read"],
        false,
    ),
    addon(
        "server-importer",
        "Server Importer",
        AddonCategory::Management,
        "Async FTP/SFTP server file migration worker.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "restrict-files",
        "Restrict Files",
        AddonCategory::Management,
        "Per-subuser path-based file access restrictions.",
        true,
        true,
        &["user.update"],
        false,
    ),
    addon(
        "server-splitter",
        "Server Splitter",
        AddonCategory::Management,
        "Split CPU, RAM, and disk allocations into sub-servers.",
        true,
        false,
        &["server.split"],
        false,
    ),
    addon(
        "server-type-changer",
        "Server Type Changer",
        AddonCategory::Management,
        "Switch server egg/runtime preset safely.",
        true,
        true,
        &["startup.update"],
        false,
    ),
    addon(
        "startup-presets",
        "Startup Presets",
        AddonCategory::Management,
        "Save and apply curated startup command & variable presets.",
        true,
        true,
        &["startup.read"],
        true,
    ),
    addon(
        "schedule-presets",
        "Schedule Presets",
        AddonCategory::Management,
        "One-click cron & task chain templates.",
        true,
        true,
        &["schedule.create"],
        true,
    ),
    addon(
        "console-log-upload",
        "Console Log Upload",
        AddonCategory::Management,
        "Shareable redacted console log paste uploads.",
        true,
        true,
        &["control.console"],
        true,
    ),
    addon(
        "move-files",
        "Move Files",
        AddonCategory::Management,
        "Batch move/relocate files across server directories.",
        true,
        true,
        &["file.update"],
        true,
    ),
    addon(
        "quick-file-access",
        "Quick File Access",
        AddonCategory::Management,
        "Pin frequently edited paths and configs per server.",
        true,
        true,
        &["file.read"],
        true,
    ),
    addon(
        "recycle-bin",
        "Recycle Bin",
        AddonCategory::Management,
        "Soft-delete recovery bin with configurable retention expiry.",
        true,
        true,
        &["file.delete"],
        true,
    ),
    addon(
        "simple-schedule",
        "Simple Schedule",
        AddonCategory::Management,
        "Human-friendly schedule builder without raw cron syntax.",
        true,
        true,
        &["schedule.read"],
        true,
    ),
    addon(
        "auto-suspend",
        "Auto Suspend",
        AddonCategory::Management,
        "Automated idle/overdue server suspension policies.",
        true,
        true,
        &["admin.server.suspend"],
        false,
    ),
    addon(
        "server-wiper",
        "Server Wiper",
        AddonCategory::Management,
        "Scheduled map/world/data wipe automation.",
        true,
        true,
        &["file.delete", "schedule.create"],
        false,
    ),
    addon(
        "node-status",
        "Node Status",
        AddonCategory::Management,
        "Public and authenticated real-time node health dashboard.",
        true,
        true,
        &[],
        true,
    ),
    addon(
        "discord-bot",
        "Discord Bot",
        AddonCategory::Management,
        "Native async Discord bot for server status and alerts.",
        true,
        true,
        &["admin.integrations"],
        false,
    ),
    addon(
        "ads-layout",
        "Ads Layout",
        AddonCategory::Management,
        "Admin-managed, script-free sponsored banner, sidebar, and footer placements.",
        true,
        false,
        &["admin.appearance"],
        false,
    ),
    addon(
        "fastdl",
        "FastDL Manager",
        AddonCategory::Management,
        "Distributed FastDL asset sync and HTTP serving.",
        true,
        true,
        &["file.read"],
        false,
    ),
    addon(
        "wings-agent",
        "Wings Agent",
        AddonCategory::Management,
        "Extended node telemetry, port inspection, and agent bridge.",
        true,
        true,
        &["admin.node.read"],
        true,
    ),
    // 6. Network (1)
    addon(
        "reverse-proxy",
        "Reverse Proxy",
        AddonCategory::Network,
        "Manage NGINX reverse proxy vhosts and TLS routes.",
        true,
        true,
        &["allocation.read"],
        false,
    ),
    // 7. Security (4)
    addon(
        "demo-mode",
        "Demo Mode",
        AddonCategory::Security,
        "Read-only sandbox mode with demo banner.",
        true,
        true,
        &["admin.settings"],
        false,
    ),
    addon(
        "cloudflare-turnstile",
        "Cloudflare Turnstile",
        AddonCategory::Security,
        "Bot protection on auth and registration forms.",
        true,
        true,
        &["admin.security"],
        false,
    ),
    addon(
        "network-statistics",
        "Network Statistics",
        AddonCategory::Security,
        "Live per-server receive/transmit rates from the panel resource stream with a short in-session history graph.",
        true,
        true,
        &["allocation.read"],
        true,
    ),
    addon(
        "firewall-manager",
        "Firewall Manager",
        AddonCategory::Security,
        "Server-scoped nftables firewall rule management.",
        true,
        true,
        &["allocation.update"],
        false,
    ),
    // 8. Special (3)
    addon(
        "custom-mod-manager",
        "Custom Mod Manager",
        AddonCategory::Special,
        "Install curated server templates and custom mod bundles.",
        true,
        true,
        &["file.create"],
        false,
    ),
    addon(
        "github-source-control",
        "GitHub Source Control",
        AddonCategory::Special,
        "Clone, pull, inspect diffs, and switch branches from GitHub.",
        true,
        true,
        &["file.update"],
        true,
    ),
    addon(
        "radar",
        "Radar",
        AddonCategory::Special,
        "Network and filesystem anomaly/security scanner.",
        true,
        true,
        &["admin.security"],
        false,
    ),
    // 9. User Experience (4)
    addon(
        "system-notifications",
        "System Notifications",
        AddonCategory::UserExperience,
        "Account-scoped in-app notification center for live server status changes.",
        true,
        true,
        &[],
        true,
    ),
    addon(
        "language-translations",
        "Language Translations",
        AddonCategory::UserExperience,
        "17-locale i18n switcher and dictionary loader.",
        true,
        true,
        &[],
        true,
    ),
    addon(
        "server-sorter",
        "Server Sorter",
        AddonCategory::UserExperience,
        "Sort, filter, and group servers across 3 display modes.",
        true,
        true,
        &[],
        true,
    ),
    addon(
        "site-alerts",
        "Site Alerts",
        AddonCategory::UserExperience,
        "Global dismissible announcement banners with CTA buttons.",
        true,
        true,
        &[],
        true,
    ),
    // 10. User Management (2)
    addon(
        "account-info-update",
        "Account Info Update",
        AddonCategory::UserManagement,
        "Enable password-verified self-service email changes through the panel account API.",
        true,
        true,
        &["account.update"],
        true,
    ),
    addon(
        "user-register",
        "User Registration",
        AddonCategory::UserManagement,
        "Self-service account registration flow.",
        true,
        true,
        &[],
        false,
    ),
    // 11. Minecraft (14)
    addon(
        "minecraft-player-count",
        "Minecraft Player Count",
        AddonCategory::Minecraft,
        "Query live Java Edition player count, version, MOTD, and latency from server addons.",
        true,
        true,
        &["control.read"],
        true,
    ),
    addon(
        "minecraft-configuration",
        "Minecraft Configuration",
        AddonCategory::Minecraft,
        "Structured editor for server.properties and paper/spigot YAML.",
        true,
        true,
        &["file.update"],
        true,
    ),
    addon(
        "minecraft-motd-changer",
        "Minecraft MOTD Changer",
        AddonCategory::Minecraft,
        "Visual gradient & color-code MOTD editor.",
        true,
        true,
        &["file.update"],
        true,
    ),
    addon(
        "minecraft-icon-changer",
        "Minecraft Icon Changer",
        AddonCategory::Minecraft,
        "Upload and auto-resize 64x64 server-icon.png.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "minecraft-mod-installer",
        "Minecraft Mod Installer",
        AddonCategory::Minecraft,
        "Search and install verified Modrinth mods for this server loader and game version.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "minecraft-modpack-installer",
        "Minecraft Modpack Installer",
        AddonCategory::Minecraft,
        "Install and update Modrinth/CurseForge modpacks.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "minecraft-plugin-installer",
        "Minecraft Plugin Installer",
        AddonCategory::Minecraft,
        "Search and install verified Modrinth plugins for this server loader and game version.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "minecraft-version-changer",
        "Minecraft Version Changer",
        AddonCategory::Minecraft,
        "Switch Paper, Purpur, Fabric, Forge, and Vanilla builds.",
        true,
        true,
        &["file.create", "startup.update"],
        true,
    ),
    addon(
        "minecraft-world-manager",
        "Minecraft World Manager",
        AddonCategory::Minecraft,
        "Manage, backup, reset, and inspect Java worlds.",
        true,
        true,
        &["file.update"],
        true,
    ),
    addon(
        "minecraft-bedrock-map-manager",
        "Minecraft Bedrock Map Manager",
        AddonCategory::Minecraft,
        "Import/export .mcworld Bedrock maps.",
        true,
        true,
        &["file.read", "file.read-content", "file.create", "file.archive", "file.delete", "file.update"],
        true,
    ),
    addon(
        "minecraft-bedrock-version-changer",
        "Minecraft Bedrock Version Changer",
        AddonCategory::Minecraft,
        "Upgrade or pin Bedrock Dedicated Server versions.",
        true,
        true,
        &["startup.read", "startup.update", "settings.reinstall"],
        true,
    ),
    addon(
        "minecraft-bedrock-pack-installer",
        "Minecraft Bedrock Pack Installer",
        AddonCategory::Minecraft,
        "Install .mcpack/.mcaddon behavior and resource packs.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "minecraft-bedrock-script-installer",
        "Minecraft Bedrock Script Installer",
        AddonCategory::Minecraft,
        "Manage Bedrock Script API packs and manifests.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "minecraft-votifier-tester",
        "Minecraft Votifier Tester",
        AddonCategory::Minecraft,
        "Test NuVotifier RSA/v2 payloads against the server.",
        true,
        true,
        &["allocation.read"],
        true,
    ),
    // 12. Ark (1)
    addon(
        "ark-mod-installer",
        "Ark Mod Installer",
        AddonCategory::Ark,
        "Search and install ARK Steam Workshop / CurseForge mods.",
        true,
        true,
        &["file.create"],
        true,
    ),
    // 13. Arma Reforger (2)
    addon(
        "arma-reforger-mod-manager",
        "Arma Reforger Mod Manager",
        AddonCategory::ArmaReforger,
        "Manage Workshop mod IDs, dependencies, and load order.",
        true,
        true,
        &["file.update"],
        true,
    ),
    addon(
        "arma-reforger-admin-tools",
        "Arma Reforger Admin Tools",
        AddonCategory::ArmaReforger,
        "Scenario config, ban lists, and RCON admin helpers.",
        true,
        true,
        &["file.update"],
        true,
    ),
    // 14. FiveM (1)
    addon(
        "fivem-utils",
        "FiveM Utils",
        AddonCategory::FiveM,
        "Cache cleaner, artifact updater, txAdmin, and server.cfg tools.",
        true,
        true,
        &["file.update"],
        true,
    ),
    // 15. Hytale (2)
    addon(
        "hytale-mod-installer",
        "Hytale Mod Installer",
        AddonCategory::Hytale,
        "Browse and install Hytale mods and asset packs.",
        true,
        true,
        &["file.create"],
        true,
    ),
    addon(
        "hytale-world-manager",
        "Hytale World Manager",
        AddonCategory::Hytale,
        "Manage Hytale world saves, seeds, and snapshots.",
        true,
        true,
        &["file.update"],
        true,
    ),
];

/// Returns all 61 registered addons.
pub fn all_addons() -> &'static [AddonDefinition] {
    &ALL_ADDONS
}

/// Finds an addon by its unique ID.
pub fn find_addon(id: &str) -> Option<&'static AddonDefinition> {
    ALL_ADDONS.iter().find(|a| a.id == id)
}

/// Returns all addons belonging to the given category.
pub fn addons_by_category(category: AddonCategory) -> Vec<&'static AddonDefinition> {
    ALL_ADDONS
        .iter()
        .filter(|a| a.category == category)
        .collect()
}

/// Returns all addons compatible with the given panel target.
pub fn addons_for_target(target: PanelTarget) -> Vec<&'static AddonDefinition> {
    ALL_ADDONS
        .iter()
        .filter(|a| a.supports_target(target))
        .collect()
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::*;

    #[test]
    fn registry_has_exactly_61_unique_addons_across_15_categories() {
        assert_eq!(ALL_ADDONS.len(), 61);
        assert_eq!(AddonCategory::ALL.len(), 15);

        let ids: HashSet<&str> = ALL_ADDONS.iter().map(|a| a.id).collect();
        assert_eq!(ids.len(), 61, "duplicate addon IDs detected");

        for cat in AddonCategory::ALL {
            assert!(
                !addons_by_category(cat).is_empty(),
                "category {cat:?} has no addons"
            );
        }
    }

    #[test]
    fn lookup_and_target_filtering_work() {
        let mc = find_addon("minecraft-mod-installer").expect("addon exists");
        assert_eq!(mc.category, AddonCategory::Minecraft);
        assert!(mc.supports_target(PanelTarget::PterodactylV1));
        assert!(mc.supports_target(PanelTarget::PterodactylV2));

        let splitter = find_addon("server-splitter").expect("splitter exists");
        assert!(splitter.supports_target(PanelTarget::PterodactylV1));
        assert!(!splitter.supports_target(PanelTarget::PterodactylV2));
        assert!(addons_for_target(PanelTarget::PterodactylV2).len() < 61);
    }
}
