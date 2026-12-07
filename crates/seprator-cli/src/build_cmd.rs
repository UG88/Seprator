use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use sha2::{Digest, Sha384};

/// Generates an SRI `sha384-<base64>` manifest for all `.js` and `.css` assets under `assets_dir`.
pub fn generate_sri_manifest(assets_dir: &Path) -> std::io::Result<BTreeMap<String, String>> {
    let mut manifest = BTreeMap::new();
    if !assets_dir.is_dir() {
        return Ok(manifest);
    }
    collect_sri(assets_dir, assets_dir, &mut manifest)?;
    Ok(manifest)
}

fn collect_sri(
    root: &Path,
    dir: &Path,
    manifest: &mut BTreeMap<String, String>,
) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let path = entry?.path();
        if path.is_dir() {
            collect_sri(root, &path, manifest)?;
        } else if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
            if matches!(ext, "js" | "css" | "mjs") {
                let bytes = fs::read(&path)?;
                let mut hasher = Sha384::new();
                hasher.update(&bytes);
                let digest = hasher.finalize();
                let rel = path
                    .strip_prefix(root)
                    .unwrap_or(&path)
                    .to_string_lossy()
                    .replace('\\', "/");
                manifest.insert(rel, format!("sha384-{}", base64_encode(&digest)));
            }
        }
    }
    Ok(())
}

/// Runs `pnpm install && pnpm build` in `frontend_dir` (unless `skip_install` is true)
/// and writes `sri-manifest.json` in `out_dir`.
pub fn run_build(
    frontend_dir: &Path,
    out_dir: &Path,
    skip_install: bool,
) -> Result<PathBuf, String> {
    if !skip_install {
        let status = Command::new("pnpm")
            .arg("install")
            .current_dir(frontend_dir)
            .status()
            .map_err(|e| format!("failed to run pnpm install: {e}"))?;
        if !status.success() {
            return Err(format!("pnpm install exited with {status}"));
        }
    }

    let status = Command::new("pnpm")
        .arg("build")
        .current_dir(frontend_dir)
        .status()
        .map_err(|e| format!("failed to run pnpm build: {e}"))?;
    if !status.success() {
        return Err(format!("pnpm build exited with {status}"));
    }

    let manifest =
        generate_sri_manifest(out_dir).map_err(|e| format!("failed to compute SRI: {e}"))?;
    fs::create_dir_all(out_dir).map_err(|e| format!("failed to create out dir: {e}"))?;
    let manifest_path = out_dir.join("sri-manifest.json");
    let json = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    fs::write(&manifest_path, json).map_err(|e| format!("failed to write manifest: {e}"))?;
    Ok(manifest_path)
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}
