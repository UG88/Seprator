use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::{write_file_ensuring_parent, CompatError, SEPRATOR_AUTHOR, SEPRATOR_VERSION};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct V2InstallOptions {
    pub sepratord_url: String,
}

impl Default for V2InstallOptions {
    fn default() -> Self {
        Self {
            sepratord_url: "http://127.0.0.1:8443".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct V2ApplyReport {
    pub is_pelican: bool,
    pub theme_dir: PathBuf,
    pub extension_dir: PathBuf,
    pub generated_files: Vec<PathBuf>,
}

/// Applies the Pterodactyl v2 / Pelican adapter:
/// 1. Native theme package at `themes/seprator/` (`theme.json`, `tokens.css`).
/// 2. Native Extension SDK scaffold at `extensions/seprator/` (`composer.json`, `package.json`,
///    `src/Backend/SepratorExtensionServiceProvider.php`, `src/Frontend/index.ts`).
pub fn apply_v2(
    panel_root: &Path,
    is_pelican: bool,
    options: &V2InstallOptions,
) -> Result<V2ApplyReport, CompatError> {
    let theme_dir = panel_root.join("themes/seprator");
    let extension_dir = panel_root.join("extensions/seprator");
    let mut generated_files = Vec::new();

    let theme_json = theme_dir.join("theme.json");
    write_file_ensuring_parent(&theme_json, &render_theme_json(is_pelican))?;
    generated_files.push(theme_json);

    let tokens_css = theme_dir.join("tokens.css");
    write_file_ensuring_parent(&tokens_css, &render_tokens_css())?;
    generated_files.push(tokens_css);

    let ext_composer = extension_dir.join("composer.json");
    write_file_ensuring_parent(&ext_composer, &render_extension_composer_json())?;
    generated_files.push(ext_composer);

    let ext_package = extension_dir.join("package.json");
    write_file_ensuring_parent(&ext_package, &render_extension_package_json())?;
    generated_files.push(ext_package);

    let ext_provider = extension_dir.join("src/Backend/SepratorExtensionServiceProvider.php");
    write_file_ensuring_parent(&ext_provider, &render_extension_provider(options))?;
    generated_files.push(ext_provider);

    let ext_frontend = extension_dir.join("src/Frontend/index.ts");
    write_file_ensuring_parent(&ext_frontend, &render_extension_frontend_ts(options))?;
    generated_files.push(ext_frontend);

    Ok(V2ApplyReport {
        is_pelican,
        theme_dir,
        extension_dir,
        generated_files,
    })
}

fn render_theme_json(is_pelican: bool) -> String {
    let target = if is_pelican {
        "pelican"
    } else {
        "pterodactyl-v2"
    };
    serde_json::to_string_pretty(&serde_json::json!({
        "id": "seprator",
        "name": "Seprator",
        "version": SEPRATOR_VERSION,
        "author": SEPRATOR_AUTHOR,
        "target": target,
        "tokens": "tokens.css",
        "assetsDir": "assets"
    }))
    .expect("valid static theme json")
}

fn render_tokens_css() -> String {
    format!(
        r#"/*
 * Seprator Design Token Bridge (Pterodactyl v2 / Pelican)
 * Author: {SEPRATOR_AUTHOR} | Version: {SEPRATOR_VERSION}
 */
:root {{
    --background: var(--seprator-bg, #0b0f17);
    --foreground: var(--seprator-text, #e2e8f0);
    --card: var(--seprator-surface, #111827);
    --card-foreground: var(--seprator-text, #e2e8f0);
    --primary: var(--seprator-primary, #6366f1);
    --primary-foreground: var(--seprator-primary-foreground, #ffffff);
    --secondary: var(--seprator-surface-elevated, #1e293b);
    --secondary-foreground: var(--seprator-text-muted, #94a3b8);
    --border: var(--seprator-border, rgba(148, 163, 184, 0.16));
    --radius: var(--seprator-radius, 0.5rem);
}}
"#
    )
}

fn render_extension_composer_json() -> String {
    serde_json::to_string_pretty(&serde_json::json!({
        "name": "untilgamer/seprator-extension",
        "description": "Clean-room Seprator Extension SDK package for Pterodactyl v2 / Pelican",
        "version": SEPRATOR_VERSION,
        "authors": [{ "name": SEPRATOR_AUTHOR }],
        "autoload": {
            "psr-4": {
                "Seprator\\Extension\\": "src/Backend/"
            }
        },
        "extra": {
            "laravel": {
                "providers": [
                    "Seprator\\Extension\\SepratorExtensionServiceProvider"
                ]
            }
        }
    }))
    .expect("valid static composer json")
}

fn render_extension_package_json() -> String {
    serde_json::to_string_pretty(&serde_json::json!({
        "name": "@seprator/panel-extension",
        "version": SEPRATOR_VERSION,
        "author": SEPRATOR_AUTHOR,
        "private": true,
        "type": "module",
        "main": "src/Frontend/index.ts"
    }))
    .expect("valid static package json")
}

fn render_extension_provider(options: &V2InstallOptions) -> String {
    format!(
        r#"<?php

namespace Seprator\Extension;

use Illuminate\Support\ServiceProvider;

/**
 * Clean-room Seprator Extension SDK Provider (v2 / Pelican)
 * Author: {SEPRATOR_AUTHOR} | Version: {SEPRATOR_VERSION}
 */
class SepratorExtensionServiceProvider extends ServiceProvider
{{
    public function register(): void
    {{
        config(['seprator.daemon_url' => env('SEPRATOR_DAEMON_URL', '{}')]);
        config(['seprator.version' => '{SEPRATOR_VERSION}']);
    }}

    public function boot(): void
    {{
        // Register native v2/Pelican extension slots without mutating core files.
    }}
}}
"#,
        options.sepratord_url
    )
}

fn render_extension_frontend_ts(options: &V2InstallOptions) -> String {
    format!(
        r#"export const SEPRATOR_EXTENSION = {{
  id: 'seprator',
  name: 'Seprator',
  version: '{SEPRATOR_VERSION}',
  author: '{SEPRATOR_AUTHOR}',
  daemonUrl: '{}',
}} as const;
"#,
        options.sepratord_url
    )
}
