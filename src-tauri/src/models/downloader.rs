use futures_util::StreamExt;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

use crate::models::manifest::ModelManifest;
use crate::models::state::model_weights_dir;
use crate::models::verifier::verify_file_sha256;

lazy_static::lazy_static! {
    pub static ref GLOBAL_DOWNLOAD_CANCEL: Arc<AtomicBool> = Arc::new(AtomicBool::new(false));
}

/// Checks available disk space on Windows using GetDiskFreeSpaceExW
pub fn check_available_disk_space(dir: &Path, required_bytes: u64) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::ffi::OsStrExt;

        let wide: Vec<u16> = dir.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
        let mut free_bytes_available: u64 = 0;
        let mut total_number_of_bytes: u64 = 0;
        let mut total_number_of_free_bytes: u64 = 0;

        unsafe {
            extern "system" {
                fn GetDiskFreeSpaceExW(
                    lpDirectoryName: *const u16,
                    lpFreeBytesAvailableToCaller: *mut u64,
                    lpTotalNumberOfBytes: *mut u64,
                    lpTotalNumberOfFreeBytes: *mut u64,
                ) -> i32;
            }
            let res = GetDiskFreeSpaceExW(
                wide.as_ptr(),
                &mut free_bytes_available,
                &mut total_number_of_bytes,
                &mut total_number_of_free_bytes,
            );
            if res != 0 {
                // Require requested bytes + 1 GB buffer
                let buffer = 1024 * 1024 * 1024;
                let needed = required_bytes.saturating_add(buffer);
                if free_bytes_available < needed {
                    return Err(format!(
                        "Insufficient disk space. Needed: {:.2} GB, Available: {:.2} GB.",
                        needed as f64 / (1024.0 * 1024.0 * 1024.0),
                        free_bytes_available as f64 / (1024.0 * 1024.0 * 1024.0)
                    ));
                }
            }
        }
    }
    Ok(())
}

/// Emits structured model download/installation progress to the React frontend
pub fn emit_model_progress(
    app: &AppHandle,
    model_id: &str,
    stage: &str,
    message: &str,
    percent: u8,
    downloaded_bytes: u64,
    total_bytes: u64,
) {
    let dl_mb = downloaded_bytes as f64 / (1024.0 * 1024.0);
    let total_mb = total_bytes as f64 / (1024.0 * 1024.0);

    let downloaded_str = if total_bytes > 0 {
        if total_mb >= 1024.0 {
            format!("{:.2} GB / {:.2} GB", dl_mb / 1024.0, total_mb / 1024.0)
        } else {
            format!("{:.0} MB / {:.0} MB", dl_mb, total_mb)
        }
    } else if downloaded_bytes > 0 {
        format!("{:.1} MB", dl_mb)
    } else {
        String::new()
    };

    let _ = app.emit("zenith://model-progress", serde_json::json!({
        "model_id": model_id,
        "modelId": model_id,
        "stage": stage,
        "message": message,
        "percent": percent,
        "downloaded_bytes": downloaded_bytes,
        "downloadedBytes": downloaded_bytes,
        "total_bytes": total_bytes,
        "totalBytes": total_bytes,
        "downloaded_str": downloaded_str,
        "downloadedStr": downloaded_str,
    }));
}

/// Streams and verifies all model files defined in the manifest with real-time terminal progress
pub async fn download_model_manifest(
    app: &AppHandle,
    manifest: &ModelManifest,
) -> Result<Vec<PathBuf>, String> {
    GLOBAL_DOWNLOAD_CANCEL.store(false, Ordering::SeqCst);

    let target_dir = model_weights_dir(app, &manifest.id);
    std::fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed to create model directory {}: {}", target_dir.display(), e))?;

    // Check disk space
    let total_bytes = manifest.total_bytes();
    check_available_disk_space(&target_dir, total_bytes)?;

    let mut finalized_files: Vec<PathBuf> = Vec::new();

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Zenith/0.1")
        .redirect(reqwest::redirect::Policy::limited(20))
        .connect_timeout(Duration::from_secs(30))
        .tcp_keepalive(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {}", e))?;

    for mf in &manifest.model_files {
        if GLOBAL_DOWNLOAD_CANCEL.load(Ordering::SeqCst) {
            return Err("Download cancelled by user.".to_string());
        }

        let final_path = target_dir.join(&mf.filename);
        let temp_path = target_dir.join(format!("{}.download", mf.filename));

        // If final file already exists and verifies, skip downloading
        if final_path.exists() {
            if let Ok(meta) = std::fs::metadata(&final_path) {
                if meta.len() == mf.size {
                    println!("[Zenith Model Downloader] File already exists with matching size ({:.2} GB): {}", mf.size as f64 / (1024.0 * 1024.0 * 1024.0), mf.filename);
                    finalized_files.push(final_path);
                    continue;
                }
            }
            if let Ok(()) = verify_file_sha256(&final_path, &mf.sha256) {
                println!("[Zenith Model Downloader] File already exists and verified: {}", mf.filename);
                finalized_files.push(final_path);
                continue;
            }
        }

        println!("\n============================================================");
        println!("[Zenith Model Downloader] Downloading model file: {}", mf.filename);
        println!("  Target size: {:.2} GB ({} bytes)", mf.size as f64 / (1024.0 * 1024.0 * 1024.0), mf.size);
        println!("  Source URL:  {}", mf.url);
        println!("  Destination: {}", final_path.display());
        println!("============================================================\n");
        let _ = std::io::stdout().flush();

        emit_model_progress(
            app,
            &manifest.id,
            "downloading",
            &format!("Connecting to download server for {}...", mf.filename),
            30,
            0,
            mf.size,
        );

        // Check if partial download exists for resuming
        let existing_bytes = if temp_path.exists() {
            tokio::fs::metadata(&temp_path).await.map(|m| m.len()).unwrap_or(0)
        } else {
            0
        };

        if existing_bytes > 0 {
            println!("[Zenith Model Downloader] Resuming from existing {} MB...", existing_bytes / (1024 * 1024));
        }

        let mut request = client.get(&mf.url).header("Accept", "application/octet-stream");
        if existing_bytes > 0 && existing_bytes < mf.size {
            request = request.header("Range", format!("bytes={}-", existing_bytes));
        }

        let response = request.send().await.map_err(|e| format!("HTTP request failed for {}: {}", mf.url, e))?;
        let status = response.status();

        if !status.is_success() && status != reqwest::StatusCode::PARTIAL_CONTENT {
            return Err(format!("Download server returned HTTP {} for {}", status, mf.url));
        }

        let is_resume = status == reqwest::StatusCode::PARTIAL_CONTENT;

        let total_file_bytes: u64 = if is_resume {
            response.headers()
                .get(reqwest::header::CONTENT_RANGE)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.split('/').last())
                .and_then(|s| s.trim().parse::<u64>().ok())
                .unwrap_or_else(|| existing_bytes + response.content_length().unwrap_or(0))
        } else {
            response.content_length().unwrap_or(mf.size)
        };

        let mut file = if is_resume {
            tokio::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(&temp_path)
                .await
                .map_err(|e| format!("Cannot open partial download {}: {}", temp_path.display(), e))?
        } else {
            tokio::fs::File::create(&temp_path)
                .await
                .map_err(|e| format!("Cannot create temporary file {}: {}", temp_path.display(), e))?
        };

        let mut downloaded: u64 = if is_resume { existing_bytes } else { 0 };
        let mut last_reported_bytes = downloaded;
        let mut last_reported_time = Instant::now();

        let mut stream = response.bytes_stream();

        while let Some(chunk_result) = stream.next().await {
            if GLOBAL_DOWNLOAD_CANCEL.load(Ordering::SeqCst) {
                let _ = file.flush().await;
                drop(file);
                println!("\n[Zenith Model Downloader] Download cancelled by user.");
                let _ = std::io::stdout().flush();
                return Err("Download cancelled by user.".to_string());
            }

            let chunk = chunk_result.map_err(|e| format!("Stream interrupted for {}: {}", mf.filename, e))?;
            file.write_all(&chunk)
                .await
                .map_err(|e| format!("Failed writing chunk to disk: {}", e))?;
            downloaded += chunk.len() as u64;

            let elapsed_ms = last_reported_time.elapsed().as_millis();
            let bytes_diff = downloaded.saturating_sub(last_reported_bytes);

            // Update terminal and UI every ~2MB or at least every 200ms
            if bytes_diff >= 2 * 1024 * 1024 || elapsed_ms >= 200 {
                let speed_mb_s = if elapsed_ms > 0 {
                    (bytes_diff as f64 / (elapsed_ms as f64 / 1000.0)) / (1024.0 * 1024.0)
                } else {
                    0.0
                };

                last_reported_bytes = downloaded;
                last_reported_time = Instant::now();

                // Calculate percentage (30% to 98% range for full install lifecycle, or direct 0-100% of the file)
                let file_pct = if total_file_bytes > 0 {
                    ((downloaded as f64 / total_file_bytes as f64) * 100.0).min(99.0) as u8
                } else {
                    50
                };

                let dl_gb = downloaded as f64 / (1024.0 * 1024.0 * 1024.0);
                let total_gb = total_file_bytes as f64 / (1024.0 * 1024.0 * 1024.0);

                // Print terminal progress bar on single line with carriage return:
                let bar_width = 30;
                let filled = ((file_pct as usize) * bar_width) / 100;
                let empty = bar_width.saturating_sub(filled);
                print!(
                    "\r[Zenith Model Downloader] [{}{}] {:3}% | {:.2} GB / {:.2} GB ({:.1} MB/s)   ",
                    "=".repeat(filled),
                    "-".repeat(empty),
                    file_pct,
                    dl_gb,
                    total_gb,
                    speed_mb_s
                );
                let _ = std::io::stdout().flush();

                let msg = format!("Downloading model weights ({:.1} MB/s)", speed_mb_s);
                emit_model_progress(
                    app,
                    &manifest.id,
                    "downloading",
                    &msg,
                    file_pct,
                    downloaded,
                    total_file_bytes,
                );
            }
        }

        file.flush().await.map_err(|e| format!("Flush error: {}", e))?;
        drop(file);

        println!("\n[Zenith Model Downloader] Download stream completed ({:.2} GB).", downloaded as f64 / (1024.0 * 1024.0 * 1024.0));
        println!("[Zenith Model Downloader] Calculating and verifying SHA-256 checksum...");
        let _ = std::io::stdout().flush();

        // Verification phase
        emit_model_progress(
            app,
            &manifest.id,
            "verifying",
            "Verifying model checksum (SHA-256)...",
            99,
            downloaded,
            total_file_bytes,
        );

        let temp_clone = temp_path.clone();
        let expected_sha256 = mf.sha256.clone();
        tokio::task::spawn_blocking(move || verify_file_sha256(&temp_clone, &expected_sha256))
            .await
            .map_err(|e| format!("Verification task error: {}", e))??;

        println!("[Zenith Model Downloader] ✓ SHA-256 verified successfully!");

        // Move verified file: .download -> final filename
        if final_path.exists() {
            let _ = tokio::fs::remove_file(&final_path).await;
        }

        tokio::fs::rename(&temp_path, &final_path)
            .await
            .map_err(|e| format!("Failed renaming verified model file: {}", e))?;

        println!("[Zenith Model Downloader] Finalized file: {}\n", final_path.display());
        let _ = std::io::stdout().flush();

        finalized_files.push(final_path);
    }

    Ok(finalized_files)
}
