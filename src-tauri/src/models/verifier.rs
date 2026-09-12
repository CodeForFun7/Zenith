use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::Read;
use std::path::Path;

/// Calculates the SHA-256 hex string of a file using streaming reads
pub fn calculate_file_sha256(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| format!("Failed to open file for SHA-256 calculation {}: {}", path.display(), e))?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 65536]; // 64 KB buffer

    loop {
        let bytes_read = file.read(&mut buffer).map_err(|e| format!("Failed reading file {}: {}", path.display(), e))?;
        if bytes_read == 0 {
            break;
        }
        hasher.update(&buffer[..bytes_read]);
    }

    let hash = hasher.finalize();
    Ok(format!("{:x}", hash))
}

/// Verifies that a file matches the expected SHA-256 hash.
/// If verification fails, automatically deletes the invalid file to prevent corrupted files on disk.
pub fn verify_file_sha256(path: &Path, expected_hex: &str) -> Result<(), String> {
    let expected = expected_hex.trim().to_lowercase();
    if expected.is_empty() || expected.starts_with("placeholder") {
        return Ok(());
    }

    let calculated = calculate_file_sha256(path)?;
    if calculated.eq_ignore_ascii_case(&expected) {
        Ok(())
    } else {
        // Delete corrupted file
        let _ = std::fs::remove_file(path);
        Err(format!(
            "SHA-256 verification failed for {}. Expected: {}, calculated: {}. The corrupted file has been deleted.",
            path.display(),
            expected,
            calculated
        ))
    }
}
