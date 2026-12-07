use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use thiserror::Error;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReleaseManifest {
    pub version: String,
    pub channel: String,
    pub sha256: String,
    pub signature: String,
    pub download_url: String,
}

#[derive(Debug, Error)]
pub enum VerifyError {
    #[error("sha256 mismatch: expected {expected}, got {actual}")]
    Sha256Mismatch { expected: String, actual: String },
    #[error("invalid hex encoding: {0}")]
    InvalidHex(String),
    #[error("invalid ed25519 public key: {0}")]
    InvalidPublicKey(String),
    #[error("invalid ed25519 signature: {0}")]
    InvalidSignature(String),
}

/// Computes lowercase hex SHA-256 of `data`.
pub fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex_encode(&hasher.finalize())
}

/// Verifies `data` against an expected hex SHA-256 digest (case-insensitive).
pub fn verify_sha256(data: &[u8], expected_hex: &str) -> Result<(), VerifyError> {
    let actual = sha256_hex(data);
    let expected = expected_hex.trim().to_ascii_lowercase();
    if actual != expected {
        return Err(VerifyError::Sha256Mismatch { expected, actual });
    }
    Ok(())
}

/// Verifies an Ed25519 signature (hex-encoded 64 bytes) over `message`
/// using a hex-encoded 32-byte Ed25519 verifying key.
pub fn verify_ed25519(
    message: &[u8],
    sig_hex: &str,
    pubkey_hex: &str,
) -> Result<(), VerifyError> {
    let key_bytes = hex_decode(pubkey_hex.trim())?;
    let key_arr: [u8; 32] = key_bytes
        .try_into()
        .map_err(|_| VerifyError::InvalidPublicKey("expected 32-byte key".to_string()))?;
    let verifying_key = VerifyingKey::from_bytes(&key_arr)
        .map_err(|e| VerifyError::InvalidPublicKey(e.to_string()))?;

    let sig_bytes = hex_decode(sig_hex.trim())?;
    let sig_arr: [u8; 64] = sig_bytes
        .try_into()
        .map_err(|_| VerifyError::InvalidSignature("expected 64-byte signature".to_string()))?;
    let signature = Signature::from_bytes(&sig_arr);

    verifying_key
        .verify(message, &signature)
        .map_err(|e| VerifyError::InvalidSignature(e.to_string()))
}

/// Verifies a `ReleaseManifest` against `archive_bytes` (SHA-256) and `pubkey_hex`
/// (Ed25519 over `"<version>:<channel>:<sha256>"`).
pub fn verify_manifest_and_archive(
    manifest: &ReleaseManifest,
    archive_bytes: &[u8],
    pubkey_hex: &str,
) -> Result<(), VerifyError> {
    verify_sha256(archive_bytes, &manifest.sha256)?;
    let signed_payload = format!(
        "{}:{}:{}",
        manifest.version.trim(),
        manifest.channel.trim(),
        manifest.sha256.trim().to_ascii_lowercase()
    );
    verify_ed25519(signed_payload.as_bytes(), &manifest.signature, pubkey_hex)
}

/// Returns `true` if `remote` is strictly newer than `current` using numeric dot-separated semver.
pub fn is_newer_version(remote: &str, current: &str) -> bool {
    parse_semver(remote) > parse_semver(current)
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v');
    let core = clean.split('-').next().unwrap_or(clean);
    let mut parts = core.split('.').map(|p| p.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

pub fn hex_decode(s: &str) -> Result<Vec<u8>, VerifyError> {
    if s.len() % 2 != 0 {
        return Err(VerifyError::InvalidHex("odd hex length".to_string()));
    }
    (0..s.len())
        .step_by(2)
        .map(|i| {
            u8::from_str_radix(&s[i..i + 2], 16)
                .map_err(|e| VerifyError::InvalidHex(e.to_string()))
        })
        .collect()
}
