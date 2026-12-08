use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};

use anyhow::{anyhow, ensure, Context, Result};
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

pub(super) const MAX_ENTRIES: usize = 8192;
pub(super) const MAX_BYTES: u64 = 1024 * 1024 * 1024;
pub(super) const MAX_ARCHIVE: u64 = MAX_BYTES + 8 * 1024 * 1024;
pub(super) const TRANSFER_ZIP: &str = ".seprator-import.zip";

pub(super) fn valid_segment(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    !name.is_empty()
        && name.len() <= 255
        && name != "."
        && name != ".."
        && !name.ends_with([' ', '.'])
        && !name
            .chars()
            .any(|c| c.is_control() || "/\\:%?*\"<>|".contains(c))
        && !name.to_ascii_lowercase().starts_with(".seprator-")
        && !matches!(stem.as_str(), "CON" | "NUL" | "AUX" | "PRN")
        && !(stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit())
}

#[derive(Default)]
pub(super) struct WorldTree {
    paths: HashMap<String, (String, bool)>,
    entries: HashSet<String>,
    level: bool,
    database: bool,
}

impl WorldTree {
    pub(super) fn register(&mut self, path: &str, dir: bool) -> Result<()> {
        ensure!(
            path.len() <= 1024 && path.split('/').count() <= 32,
            "World path exceeds the supported depth or length"
        );
        ensure!(
            self.entries.insert(path.to_lowercase()),
            "Duplicate world entry"
        );
        let mut prefix = String::new();
        let mut parts = path.split('/').peekable();
        while let Some(part) = parts.next() {
            ensure!(
                valid_segment(part),
                "World contains an invalid file or folder name"
            );
            if !prefix.is_empty() {
                prefix.push('/');
            }
            prefix.push_str(part);
            let directory = dir || parts.peek().is_some();
            let entry = self
                .paths
                .entry(prefix.to_lowercase())
                .or_insert_with(|| (prefix.clone(), directory));
            ensure!(
                entry.0 == prefix && entry.1 == directory,
                "Conflicting world paths"
            );
        }
        ensure!(
            self.paths.len() <= MAX_ENTRIES,
            "World contains too many files or folders"
        );
        self.level |= !dir && path == "level.dat";
        self.database |= !dir && path.starts_with("db/");
        Ok(())
    }

    pub(super) fn finish(&self) -> Result<()> {
        ensure!(
            self.level && self.database,
            "Expected level.dat and a populated db directory at the world root"
        );
        Ok(())
    }
}

pub(super) fn add_file(
    writer: &mut ZipWriter<File>,
    path: &str,
    reader: impl Read,
    size: u64,
) -> Result<()> {
    let mut reader = reader.take(size + 1);
    writer.start_file(
        path,
        SimpleFileOptions::default().compression_method(CompressionMethod::Deflated),
    )?;
    let mut written = 0;
    if path == "level.dat" {
        let mut header = [0u8; 9];
        reader
            .read_exact(&mut header)
            .context("Incomplete Bedrock level.dat header")?;
        let length = u32::from_le_bytes(header[4..8].try_into()?);
        ensure!(
            size == 8 + u64::from(length) && header[8] == 10,
            "Invalid Bedrock level.dat header"
        );
        writer.write_all(&header)?;
        written += header.len() as u64;
    }
    written += io::copy(&mut reader, writer)?;
    ensure!(
        written == size,
        "World file size changed or ZIP entry length is invalid"
    );
    Ok(())
}

// Bound central-directory parsing before the ZIP reader allocates its index.
// All supported worlds fit in single-disk ZIP32 archives.
fn check_directory(file: &mut File) -> Result<()> {
    let length = file.metadata()?.len();
    let tail_len = length.min(65_535 + 22);
    file.seek(SeekFrom::End(-(tail_len as i64)))?;
    let mut tail = vec![0; tail_len as usize];
    file.read_exact(&mut tail)?;
    let offset = tail
        .windows(4)
        .rposition(|v| v == b"PK\x05\x06")
        .ok_or_else(|| anyhow!("Missing ZIP directory"))?;
    let record = &tail[offset..];
    ensure!(record.len() >= 22, "Incomplete ZIP directory");
    let u16_at = |i| u16::from_le_bytes([record[i], record[i + 1]]);
    let u32_at = |i| u32::from_le_bytes([record[i], record[i + 1], record[i + 2], record[i + 3]]);
    ensure!(
        record.len() == 22 + usize::from(u16_at(20)) && u32_at(4) == 0 && u16_at(8) == u16_at(10),
        "Expected a single-disk ZIP world"
    );
    let directory_size = u64::from(u32_at(12));
    ensure!(
        usize::from(u16_at(10)) <= MAX_ENTRIES && directory_size <= 4 * 1024 * 1024,
        "World ZIP directory is too large"
    );
    ensure!(
        u64::from(u32_at(16)) + directory_size == length - record.len() as u64,
        "Invalid or unsupported ZIP directory layout"
    );
    file.rewind()?;
    Ok(())
}

pub(super) struct PreparedWorld {
    pub zip: File,
    pub files: BTreeMap<String, u64>,
}

pub(super) fn prepare_import(mut input: File) -> Result<PreparedWorld> {
    check_directory(&mut input)?;
    let mut source = ZipArchive::new(input).context("Invalid world ZIP archive")?;
    ensure!(
        source.len() <= MAX_ENTRIES,
        "World contains too many entries"
    );
    let mut writer = ZipWriter::new(tempfile::tempfile()?);
    let mut tree = WorldTree::default();
    let mut total = 0u64;
    let mut files = BTreeMap::new();
    for index in 0..source.len() {
        let entry = source
            .by_index(index)
            .context("Unsupported or corrupt world ZIP entry")?;
        let name = entry.name()?.into_owned();
        let path = name.strip_suffix('/').unwrap_or(&name);
        let dir = entry.is_dir();
        ensure!(
            !entry.is_symlink() && !entry.encrypted(),
            "Links and encrypted files are unsupported"
        );
        let kind = entry.unix_mode().unwrap_or(0) & 0o170000;
        ensure!(
            kind == 0 || (dir && kind == 0o040000) || (!dir && kind == 0o100000),
            "Unsupported world file type"
        );
        tree.register(path, dir)?;
        if dir {
            writer.add_directory(path, SimpleFileOptions::default())?;
        } else {
            let size = entry.size();
            total = total
                .checked_add(size)
                .filter(|n| *n <= MAX_BYTES)
                .ok_or_else(|| anyhow!("World exceeds the 1 GiB expanded limit"))?;
            add_file(&mut writer, path, entry, size)?;
            files.insert(path.to_owned(), size);
        }
    }
    tree.finish()?;
    let mut file = writer.finish()?;
    file.rewind()?;
    Ok(PreparedWorld { zip: file, files })
}
