use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use crate::runtime::{zenith_data_dir, python_exe};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ModelInstallStatus {
    pub model_id: String,
    pub runtime_installed: bool,
    pub env_installed: bool,
    pub weights_installed: bool,
}

pub fn model_env_dir(app: &AppHandle, model_id: &str) -> PathBuf {
    zenith_data_dir(app).join("environments").join(model_id)
}

pub fn model_weights_dir(app: &AppHandle, model_id: &str) -> PathBuf {
    zenith_data_dir(app).join("models").join(model_id)
}

pub fn python_in_env(app: &AppHandle, model_id: &str) -> PathBuf {
    let env = model_env_dir(app, model_id);
    if cfg!(target_os = "windows") {
        env.join("Scripts").join("python.exe")
    } else {
        env.join("bin").join("python3")
    }
}

fn weights_installed(app: &AppHandle, model_id: &str) -> bool {
    let dir = model_weights_dir(app, model_id);
    let candidates = [
        "depth_anything_v2_vitg.pth",
        "depth_anything_v2_vitl.pth",
        "depth_anything_v2_vitb.pth",
        "depth_anything_v2_vits.pth",
        "model.safetensors",
        "model.pth",
        "weights.pth",
    ];
    candidates.iter().any(|name| {
        let p = dir.join(name);
        p.exists() && std::fs::metadata(&p).map(|m| m.len() > 10 * 1024 * 1024).unwrap_or(false)
    })
}

#[tauri::command]
pub fn get_model_install_status(app: AppHandle, model_id: String) -> ModelInstallStatus {
    ModelInstallStatus {
        model_id: model_id.clone(),
        runtime_installed: python_exe(&app).exists(),
        env_installed: python_in_env(&app, &model_id).exists(),
        weights_installed: weights_installed(&app, &model_id),
    }
}

#[tauri::command]
pub async fn install_model_env(app: AppHandle, model_id: String) -> Result<String, String> {
    let python = python_exe(&app);
    if !python.exists() {
        return Err("Python runtime not installed. Please install runtime first.".to_string());
    }

    let env_dir = model_env_dir(&app, &model_id);
    if python_in_env(&app, &model_id).exists() {
        return Ok(format!("Environment for {} already exists.", model_id));
    }

    std::fs::create_dir_all(&env_dir).map_err(|e| e.to_string())?;

    emit_model_progress(&app, &model_id, "creating_env", "Creating virtual environment...", 10);

    // Wrap blocking venv creation in spawn_blocking
    let python_clone = python.clone();
    let env_dir_clone = env_dir.clone();
    let status = tokio::task::spawn_blocking(move || {
        std::process::Command::new(&python_clone)
            .args(["-m", "venv", env_dir_clone.to_str().unwrap_or(".")])
            .status()
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
    .map_err(|e| e.to_string())?;

    if !status.success() {
        return Err("Failed to create virtual environment.".to_string());
    }

    emit_model_progress(&app, &model_id, "installing_deps", "Installing dependencies...", 30);

    let requirements = get_requirements_path(&app, &model_id)?;

    let pip = if cfg!(target_os = "windows") {
        env_dir.join("Scripts").join("pip.exe")
    } else {
        env_dir.join("bin").join("pip")
    };

    // Wrap blocking pip install in spawn_blocking
    let pip_clone = pip.clone();
    let req_clone = requirements.clone();
    let output = tokio::task::spawn_blocking(move || {
        std::process::Command::new(&pip_clone)
            .args(["install", "-r", req_clone.to_str().unwrap_or(".")])
            .output()
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
    .map_err(|e| e.to_string())?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(format!("pip install failed: {}", stderr.lines().last().unwrap_or("unknown error")));
    }

    emit_model_progress(&app, &model_id, "complete", "Environment ready.", 100);
    Ok(format!("Environment for {} installed.", model_id))
}

fn get_requirements_path(app: &AppHandle, model_id: &str) -> Result<PathBuf, String> {
    let resource_dir = app.path().resource_dir().map_err(|e| e.to_string())?;
    let filename = match model_id {
        "depth-anything-v2" => "requirements_v2.txt",
        "depth-anything-v3" => "requirements_v3.txt",
        _ => return Err(format!("Unknown model: {}", model_id)),
    };
    Ok(resource_dir.join("python").join(filename))
}

#[tauri::command]
pub async fn download_model_weights(
    app: AppHandle,
    model_id: String,
    download_url: String,
    expected_sha256: Option<String>,
) -> Result<String, String> {
    let weights_dir = model_weights_dir(&app, &model_id);
    std::fs::create_dir_all(&weights_dir).map_err(|e| e.to_string())?;

    emit_model_progress(&app, &model_id, "downloading", "Preparing download…", 1);

    let is_direct_file = download_url.ends_with(".pth")
        || download_url.ends_with(".safetensors")
        || download_url.ends_with(".bin")
        || (download_url.starts_with("https://") && download_url.contains("/resolve/"));

    if is_direct_file {
        let filename = download_url
            .split('/')
            .last()
            .unwrap_or("weights.pth")
            .to_string();
        let dest = weights_dir.join(&filename);

        download_file_async(&app, &model_id, &download_url, &dest).await?;
    } else {
        let pip_python = python_in_env(&app, &model_id);
        if !pip_python.exists() {
            return Err("Model environment not installed.".to_string());
        }

        let script = format!(
            r#"import sys; from huggingface_hub import snapshot_download; snapshot_download(repo_id='{url}', local_dir='{dir}', ignore_patterns=['*.msgpack','*.h5','flax_model*','tf_model*'])"#,
            url = download_url,
            dir = weights_dir.to_string_lossy().replace('\\', "/")
        );
        let pip_python_clone = pip_python.clone();
        let script_clone = script.clone();

        let output = tokio::task::spawn_blocking(move || {
            std::process::Command::new(&pip_python_clone)
                .args(["-c", &script_clone])
                .output()
        })
        .await
        .map_err(|e| format!("Task join error: {}", e))?
        .map_err(|e| e.to_string())?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            return Err(format!("Download failed: {}", stderr.lines().last().unwrap_or("unknown")));
        }
    }

    // SHA-256 verification (skip placeholder values)
    if let Some(expected) = expected_sha256 {
        if !expected.is_empty() && !expected.starts_with("placeholder") {
            emit_model_progress(&app, &model_id, "verifying", "Verifying download…", 99);
            let weights_dir_clone = weights_dir.clone();
            let expected_clone = expected.clone();
            tokio::task::spawn_blocking(move || verify_sha256_in_dir(&weights_dir_clone, &expected_clone))
                .await
                .map_err(|e| format!("Task join error: {}", e))??;
        }
    }

    emit_model_progress(&app, &model_id, "complete", "Model weights ready!", 100);
    Ok(format!("Model {} downloaded.", model_id))
}

/// Resumable async HTTP download using reqwest with byte streaming and live progress.
async fn download_file_async(
    app: &AppHandle,
    model_id: &str,
    url: &str,
    dest: &std::path::Path,
) -> Result<(), String> {
    use tokio::io::AsyncWriteExt;
    use futures_util::StreamExt;
    use std::time::Duration;

    let part_path = dest.with_extension("pth.part");

    // Check if partial file exists for resume
    let existing_bytes = if part_path.exists() {
        tokio::fs::metadata(&part_path).await.map(|m| m.len()).unwrap_or(0)
    } else {
        0
    };

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Zenith/0.1")
        .redirect(reqwest::redirect::Policy::limited(20))
        .connect_timeout(Duration::from_secs(30))
        .tcp_keepalive(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {}", e))?;

    emit_model_progress(app, model_id, "downloading", "Connecting to download server…", 1);

    let mut request = client.get(url).header("Accept", "application/octet-stream");

    if existing_bytes > 0 {
        request = request.header("Range", format!("bytes={}-", existing_bytes));
    }

    let response = request.send().await.map_err(|e| format!("Download request failed: {}", e))?;
    let status = response.status();

    if !status.is_success() && status != reqwest::StatusCode::PARTIAL_CONTENT {
        return Err(format!("Server returned HTTP {} for URL: {}", status, url));
    }

    let is_resume = status == reqwest::StatusCode::PARTIAL_CONTENT;

    // Determine total bytes of the entire target file
    let total_bytes: u64 = if is_resume {
        response.headers()
            .get(reqwest::header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.split('/').last())
            .and_then(|s| s.trim().parse::<u64>().ok())
            .unwrap_or_else(|| existing_bytes + response.content_length().unwrap_or(0))
    } else {
        response.content_length().unwrap_or(0)
    };

    let mut file = if is_resume {
        tokio::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&part_path)
            .await
            .map_err(|e| format!("Cannot open partial download file: {}", e))?
    } else {
        tokio::fs::File::create(&part_path)
            .await
            .map_err(|e| format!("Cannot create file: {}", e))?
    };

    let mut downloaded: u64 = if is_resume { existing_bytes } else { 0 };
    let mut last_reported_bytes: u64 = downloaded;
    let mut last_reported_time = std::time::Instant::now();

    // Initial progress emission
    let initial_pct = if total_bytes > 0 {
        ((downloaded as f64 / total_bytes as f64) * 100.0) as u8
    } else {
        1
    };
    emit_model_progress_full(
        app,
        model_id,
        "downloading",
        "Downloading model weights…",
        initial_pct.min(99),
        downloaded,
        total_bytes,
    );

    let mut stream = response.bytes_stream();

    while let Some(chunk_result) = stream.next().await {
        let chunk = chunk_result.map_err(|e| format!("Download stream interrupted: {}", e))?;
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("Failed writing to disk: {}", e))?;
        downloaded += chunk.len() as u64;

        let elapsed = last_reported_time.elapsed().as_millis();
        let bytes_diff = downloaded.saturating_sub(last_reported_bytes);

        // Throttle progress emissions: emit every ~3MB or at least every 250ms
        if bytes_diff >= 3 * 1024 * 1024 || elapsed >= 250 {
            last_reported_bytes = downloaded;
            last_reported_time = std::time::Instant::now();

            let pct = if total_bytes > 0 {
                ((downloaded as f64 / total_bytes as f64) * 100.0).min(99.0) as u8
            } else {
                50
            };

            let dl_mb = downloaded as f64 / 1024.0 / 1024.0;
            let total_mb = total_bytes as f64 / 1024.0 / 1024.0;
            let msg = if total_bytes > 0 {
                if total_mb >= 1024.0 {
                    format!("Downloading… {:.2} GB / {:.2} GB", dl_mb / 1024.0, total_mb / 1024.0)
                } else {
                    format!("Downloading… {:.0} MB / {:.0} MB", dl_mb, total_mb)
                }
            } else {
                format!("Downloading… {:.1} MB", dl_mb)
            };

            emit_model_progress_full(
                app,
                model_id,
                "downloading",
                &msg,
                pct,
                downloaded,
                total_bytes,
            );
        }
    }

    file.flush().await.map_err(|e| format!("Flush error: {}", e))?;
    drop(file);

    // If destination file already exists, remove it before renaming
    if dest.exists() {
        let _ = tokio::fs::remove_file(dest).await;
    }

    // Rename .part -> final filename
    tokio::fs::rename(&part_path, dest)
        .await
        .map_err(|e| format!("Failed to finalize downloaded file: {}", e))?;

    emit_model_progress_full(
        app,
        model_id,
        "complete",
        "Download complete ✓",
        100,
        downloaded,
        total_bytes,
    );

    Ok(())
}

fn verify_sha256_in_dir(dir: &std::path::Path, expected_hex: &str) -> Result<(), String> {
    use sha2::{Digest, Sha256};
    for entry in std::fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.is_file() {
            let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
            let hash = format!("{:x}", Sha256::digest(&bytes));
            if hash == expected_hex {
                return Ok(());
            }
        }
    }
    Err(format!("SHA-256 verification failed. Expected: {}", expected_hex))
}

fn emit_model_progress_full(
    app: &AppHandle,
    model_id: &str,
    stage: &str,
    message: &str,
    percent: u8,
    downloaded_bytes: u64,
    total_bytes: u64,
) {
    use tauri::Emitter;
    let dl_mb = downloaded_bytes as f64 / 1024.0 / 1024.0;
    let total_mb = total_bytes as f64 / 1024.0 / 1024.0;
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

fn emit_model_progress(app: &AppHandle, model_id: &str, stage: &str, message: &str, percent: u8) {
    emit_model_progress_full(app, model_id, stage, message, percent, 0, 0);
}

