use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression;
use tar::{Archive, Builder};
use thiserror::Error;

pub const MAX_BACKUPS: usize = 5;

#[derive(Debug, Error)]
pub enum BackupError {
    #[error("panel path does not exist: {0}")]
    MissingSource(String),
    #[error("no backup archives found in {0}")]
    NoBackupsFound(String),
    #[error("io error: {0}")]
    Io(#[from] io::Error),
}

/// Creates a `.tar.gz` backup of `source_dir` atomically (writes to `.tmp` then renames)
/// inside `backup_dir`, then prunes old backups to keep at most `MAX_BACKUPS` (5).
pub fn create_atomic_backup(
    source_dir: &Path,
    backup_dir: &Path,
    label: &str,
) -> Result<PathBuf, BackupError> {
    if !source_dir.is_dir() {
        return Err(BackupError::MissingSource(source_dir.display().to_string()));
    }
    fs::create_dir_all(backup_dir)?;

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis();
    let filename = format!("{label}_{ts}.tar.gz");
    let tmp_path = backup_dir.join(format!(".{filename}.tmp"));
    let final_path = backup_dir.join(filename);

    {
        let file = File::create(&tmp_path)?;
        let enc = GzEncoder::new(file, Compression::default());
        let mut tar = Builder::new(enc);
        append_dir_filtered(&mut tar, source_dir, source_dir, backup_dir)?;
        let enc = tar.into_inner()?;
        enc.finish()?;
    }

    fs::rename(&tmp_path, &final_path)?;
    prune_backups(backup_dir, MAX_BACKUPS)?;
    Ok(final_path)
}

fn append_dir_filtered<W: io::Write>(
    tar: &mut Builder<W>,
    root: &Path,
    dir: &Path,
    backup_dir: &Path,
) -> io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if path == backup_dir {
            continue;
        }
        let rel = path.strip_prefix(root).unwrap_or(&path);
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        if matches!(
            rel_str.as_str(),
            "vendor" | "node_modules" | ".seprator-backups" | "storage/logs" | "storage/framework/cache"
        ) {
            continue;
        }
        let ft = entry.file_type()?;
        if ft.is_dir() {
            tar.append_dir(rel, &path)?;
            append_dir_filtered(tar, root, &path, backup_dir)?;
        } else if ft.is_file() {
            tar.append_path_with_name(&path, rel)?;
        }
    }
    Ok(())
}

/// Lists `.tar.gz` backup files in `backup_dir` sorted oldest-first by filename.
pub fn list_backups(backup_dir: &Path) -> Result<Vec<PathBuf>, BackupError> {
    if !backup_dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut entries: Vec<PathBuf> = fs::read_dir(backup_dir)?
        .filter_map(|e| e.ok().map(|d| d.path()))
        .filter(|p| {
            p.is_file()
                && p.file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| !n.starts_with('.') && n.ends_with(".tar.gz"))
                    .unwrap_or(false)
        })
        .collect();
    entries.sort();
    Ok(entries)
}

/// Prunes oldest `.tar.gz` backups in `backup_dir` so at most `max_keep` remain.
pub fn prune_backups(backup_dir: &Path, max_keep: usize) -> Result<usize, BackupError> {
    let backups = list_backups(backup_dir)?;
    if backups.len() <= max_keep {
        return Ok(0);
    }
    let to_remove = backups.len() - max_keep;
    for path in backups.iter().take(to_remove) {
        fs::remove_file(path)?;
    }
    Ok(to_remove)
}

/// Restores either the given `archive_path` or the newest `.tar.gz` in `backup_dir` into `dest_dir`.
pub fn restore_backup(
    backup_dir: &Path,
    archive_path: Option<&Path>,
    dest_dir: &Path,
) -> Result<PathBuf, BackupError> {
    let target_archive = match archive_path {
        Some(p) => p.to_path_buf(),
        None => list_backups(backup_dir)?
            .pop()
            .ok_or_else(|| BackupError::NoBackupsFound(backup_dir.display().to_string()))?,
    };

    fs::create_dir_all(dest_dir)?;
    let file = File::open(&target_archive)?;
    let dec = GzDecoder::new(file);
    let mut archive = Archive::new(dec);
    archive.unpack(dest_dir)?;
    Ok(target_archive)
}
