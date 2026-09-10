use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RuntimeInfo {
    pub is_installed: bool,
    pub python_path: String,
    pub version: String,
    pub zenith_data_dir: String,
}

/// Returns the Zenith-managed data directory (OS app data dir + /Zenith)
pub fn zenith_data_dir(app: &AppHandle) -> PathBuf {
    app.path().app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("Zenith")
}

/// Returns the path to the managed Python executable
pub fn python_exe(app: &AppHandle) -> PathBuf {
    let base = zenith_data_dir(app).join("runtime").join("python");
    let primary = if cfg!(target_os = "windows") {
        base.join("python.exe")
    } else {
        base.join("bin").join("python3")
    };
    if primary.exists() {
        return primary;
    }
    let nested = if cfg!(target_os = "windows") {
        base.join("python").join("python.exe")
    } else {
        base.join("python").join("bin").join("python3")
    };
    if nested.exists() {
        return nested;
    }
    primary
}

#[tauri::command]
pub fn get_runtime_info(app: AppHandle) -> RuntimeInfo {
    let exe = python_exe(&app);
    let data_dir = zenith_data_dir(&app);
    let is_installed = exe.exists();

    let version = if is_installed {
        std::process::Command::new(&exe)
            .arg("--version")
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .unwrap_or_else(|| "Unknown".to_string())
            .trim()
            .to_string()
    } else {
        String::new()
    };

    RuntimeInfo {
        is_installed,
        python_path: exe.to_string_lossy().to_string(),
        version,
        zenith_data_dir: data_dir.to_string_lossy().to_string(),
    }
}

#[tauri::command]
pub fn check_runtime_installed(app: AppHandle) -> bool {
    python_exe(&app).exists()
}

#[tauri::command]
pub fn get_zenith_data_dir(app: AppHandle) -> String {
    zenith_data_dir(&app).to_string_lossy().to_string()
}

/// Install Python 3.12 into Zenith's managed directory using python-build-standalone.
/// Emits progress events: zenith://runtime-progress
#[tauri::command]
pub async fn install_runtime(app: AppHandle) -> Result<String, String> {
    let data_dir = zenith_data_dir(&app);
    let runtime_dir = data_dir.join("runtime").join("python");

    if python_exe(&app).exists() {
        return Ok("Python runtime already installed.".to_string());
    }

    std::fs::create_dir_all(&runtime_dir).map_err(|e| e.to_string())?;

    emit_runtime_progress(&app, "downloading", "Downloading Python 3.12 runtime...", 5);

    let (url, archive_name) = python_download_url();
    let cache_dir = data_dir.join("cache");
    std::fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
    let archive_path = cache_dir.join(&archive_name);

    emit_runtime_progress(&app, "downloading", "Fetching Python archive...", 10);

    // Run blocking HTTP download off the async thread
    let url_clone = url.clone();
    let archive_path_clone = archive_path.clone();
    tokio::task::spawn_blocking(move || download_file(&url_clone, &archive_path_clone))
        .await
        .map_err(|e| format!("Task join error: {}", e))?
        .map_err(|e| format!("Download failed: {}", e))?;

    emit_runtime_progress(&app, "extracting", "Extracting Python runtime...", 50);

    // Run blocking tar extraction off the async thread
    let archive_path_clone2 = archive_path.clone();
    let runtime_dir_clone = runtime_dir.clone();
    tokio::task::spawn_blocking(move || extract_archive(&archive_path_clone2, &runtime_dir_clone))
        .await
        .map_err(|e| format!("Task join error: {}", e))?
        .map_err(|e| format!("Extraction failed: {}", e))?;

    emit_runtime_progress(&app, "complete", "Python 3.12 runtime installed.", 100);
    Ok("Python 3.12 runtime installed successfully.".to_string())
}

fn emit_runtime_progress(app: &AppHandle, stage: &str, message: &str, percent: u8) {
    use tauri::Emitter;
    let _ = app.emit("zenith://runtime-progress", serde_json::json!({
        "stage": stage,
        "message": message,
        "percent": percent
    }));
}

fn python_download_url() -> (String, String) {
    // python-build-standalone GitHub releases
    let base = "https://github.com/indygreg/python-build-standalone/releases/download/20240107";
    if cfg!(target_os = "windows") {
        (
            format!("{}/cpython-3.12.1+20240107-x86_64-pc-windows-msvc-install_only.tar.gz", base),
            "python-3.12-windows.tar.gz".to_string(),
        )
    } else if cfg!(target_os = "macos") {
        (
            format!("{}/cpython-3.12.1+20240107-aarch64-apple-darwin-install_only.tar.gz", base),
            "python-3.12-macos.tar.gz".to_string(),
        )
    } else {
        (
            format!("{}/cpython-3.12.1+20240107-x86_64-unknown-linux-gnu-install_only.tar.gz", base),
            "python-3.12-linux.tar.gz".to_string(),
        )
    }
}

fn download_file(url: &str, dest: &Path) -> Result<(), String> {
    let response = reqwest::blocking::get(url).map_err(|e| e.to_string())?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status()));
    }
    let bytes = response.bytes().map_err(|e| e.to_string())?;
    std::fs::write(dest, bytes).map_err(|e| e.to_string())
}

fn extract_archive(archive_path: &Path, dest: &Path) -> Result<(), String> {
    let file = std::fs::File::open(archive_path).map_err(|e| e.to_string())?;
    let gz = flate2::read::GzDecoder::new(file);
    let mut tar = tar::Archive::new(gz);
    tar.unpack(dest).map_err(|e| e.to_string())?;

    // If python-build-standalone extracted into dest/python/, flatten it up to dest/
    let nested = dest.join("python");
    let nested_exe = if cfg!(target_os = "windows") {
        nested.join("python.exe")
    } else {
        nested.join("bin").join("python3")
    };
    if nested_exe.exists() {
        if let Ok(entries) = std::fs::read_dir(&nested) {
            for entry in entries.flatten() {
                let target = dest.join(entry.file_name());
                if !target.exists() {
                    let _ = std::fs::rename(entry.path(), target);
                }
            }
        }
        let _ = std::fs::remove_dir_all(&nested);
    }
    Ok(())
}

