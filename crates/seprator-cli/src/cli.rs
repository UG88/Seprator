use std::path::PathBuf;

use clap::{Parser, Subcommand, ValueEnum};

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum InstallTarget {
    Auto,
    V1,
    V2,
}

impl std::fmt::Display for InstallTarget {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            InstallTarget::Auto => write!(f, "auto"),
            InstallTarget::V1 => write!(f, "v1"),
            InstallTarget::V2 => write!(f, "v2"),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum ReleaseChannel {
    Stable,
    Beta,
}

impl std::fmt::Display for ReleaseChannel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ReleaseChannel::Stable => write!(f, "stable"),
            ReleaseChannel::Beta => write!(f, "beta"),
        }
    }
}

#[derive(Debug, Parser)]
#[command(
    name = "seprator",
    about = "Seprator CLI & lifecycle manager for Pterodactyl v1, v2, and Pelican",
    version = seprator_core::config::VERSION,
    author = seprator_core::config::AUTHOR
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Commands,
}

#[derive(Debug, Subcommand)]
pub enum Commands {
    /// Audit PHP, Node, Composer, permissions, and detect Pterodactyl v1/v2/Pelican.
    Doctor {
        #[arg(long, default_value = "/var/www/pterodactyl")]
        panel_path: PathBuf,
        #[arg(long)]
        json: bool,
    },
    /// Install Seprator into a Pterodactyl v1, v2, or Pelican panel directory.
    Install {
        #[arg(long, default_value = "/var/www/pterodactyl")]
        panel_path: PathBuf,
        #[arg(long, default_value = "http://127.0.0.1:8443")]
        daemon_url: String,
        #[arg(long)]
        backup_dir: Option<PathBuf>,
        #[arg(long, value_enum, default_value_t = InstallTarget::Auto)]
        target: InstallTarget,
        #[arg(long)]
        non_interactive: bool,
    },
    /// Verify a signed release manifest (SHA-256 + Ed25519), create an atomic backup (MAX_BACKUPS=5), and apply update.
    Update {
        #[arg(long, default_value = "/var/www/pterodactyl")]
        panel_path: PathBuf,
        #[arg(long, value_enum, default_value_t = ReleaseChannel::Stable)]
        channel: ReleaseChannel,
        #[arg(long)]
        local_archive: Option<PathBuf>,
        #[arg(long)]
        manifest: Option<PathBuf>,
        #[arg(long)]
        public_key: Option<String>,
        #[arg(long)]
        backup_dir: Option<PathBuf>,
    },
    /// Restore the latest verified backup archive (or a specific archive path).
    Rollback {
        #[arg(long, default_value = "/var/www/pterodactyl")]
        panel_path: PathBuf,
        #[arg(long)]
        backup_dir: Option<PathBuf>,
        #[arg(long)]
        backup: Option<PathBuf>,
    },
    /// Watch for new Seprator releases on a poll interval with auto-rollback on failure.
    Watch {
        #[arg(long, default_value = "/var/www/pterodactyl")]
        panel_path: PathBuf,
        #[arg(long, value_enum, default_value_t = ReleaseChannel::Stable)]
        channel: ReleaseChannel,
        #[arg(long, default_value_t = 300)]
        interval: u64,
        #[arg(long)]
        once: bool,
    },
    /// Compile, validate, or apply Seprator theme tokens.
    Theme {
        #[command(subcommand)]
        action: ThemeCommands,
    },
    /// Build frontend assets and generate an SRI sha384 manifest.
    Build {
        #[arg(long, default_value = "frontend")]
        frontend_dir: PathBuf,
        #[arg(long, default_value = "frontend/dist")]
        out_dir: PathBuf,
        #[arg(long)]
        skip_install: bool,
    },
    /// Print Seprator version and author information.
    Version,
    /// Cleanly uninstall Seprator Blade hooks, providers, routes, and assets from a panel.
    Uninstall {
        #[arg(long, default_value = "/var/www/pterodactyl")]
        panel_path: PathBuf,
        #[arg(long)]
        restore_backup: bool,
        #[arg(long)]
        backup_dir: Option<PathBuf>,
    },
}

#[derive(Debug, Subcommand)]
pub enum ThemeCommands {
    /// Compile theme JSON (or default theme) to --seprator-* CSS.
    CompileCss {
        #[arg(long)]
        input: Option<PathBuf>,
        #[arg(long)]
        output: Option<PathBuf>,
        #[arg(long)]
        v2: bool,
    },
    /// Validate WCAG 2.1 contrast ratios for a theme JSON.
    Validate {
        #[arg(long)]
        input: Option<PathBuf>,
    },
    /// Compile and apply theme CSS to a panel directory.
    Apply {
        #[arg(long)]
        input: Option<PathBuf>,
        #[arg(long, default_value = "/var/www/pterodactyl")]
        panel_path: PathBuf,
    },
}
