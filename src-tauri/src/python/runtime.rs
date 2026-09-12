use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RuntimeInfo {
    pub is_installed: bool,
    pub python_path: String,
    pub version: String,
    pub zenith_data_dir: String,
    pub environment_dir: String,
}

/// Returns the Zenith application data directory (%LOCALAPPDATA%/Zenith on Windows)
pub fn zenith_data_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| {
            if cfg!(target_os = "windows") {
                if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
                    return PathBuf::from(local_app_data).join("Zenith");
                }
            }
            PathBuf::from(".")
        })
        .join("Zenith")
}

/// Ensures the required Zenith user-data directories exist
pub fn ensure_zenith_dirs(app: &AppHandle) -> Result<(), String> {
    let data_dir = zenith_data_dir(app);
    let dirs = [
        data_dir.join("environment"),
        data_dir.join("models"),
        data_dir.join("outputs"),
        data_dir.join("state"),
    ];

    for d in dirs {
        std::fs::create_dir_all(&d).map_err(|e| format!("Failed to create directory {}: {}", d.display(), e))?;
    }
    Ok(())
}

/// Returns the shared Python environment directory: %LOCALAPPDATA%/Zenith/environment
pub fn python_env_dir(app: &AppHandle) -> PathBuf {
    zenith_data_dir(app).join("environment")
}

/// Returns the models directory: %LOCALAPPDATA%/Zenith/models
pub fn models_dir(app: &AppHandle) -> PathBuf {
    zenith_data_dir(app).join("models")
}

/// Returns the state directory: %LOCALAPPDATA%/Zenith/state
pub fn state_dir(app: &AppHandle) -> PathBuf {
    zenith_data_dir(app).join("state")
}

/// Locates the bundled Python 3.12 executable inside Zenith's installation or dev environment.
/// Never invokes system python or modifies PATH.
pub fn bundled_python_exe(app: &AppHandle) -> Result<PathBuf, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    // 1. App resource directory
    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("runtime").join("python").join("python.exe"));
        candidates.push(res_dir.join("python").join("python.exe"));
    }

    // 2. Relative to current executable (installed production path)
    if let Ok(curr_exe) = std::env::current_exe() {
        if let Some(parent) = curr_exe.parent() {
            candidates.push(parent.join("runtime").join("python").join("python.exe"));
            candidates.push(parent.join("resources").join("runtime").join("python").join("python.exe"));
            candidates.push(parent.join("python").join("python.exe"));
        }
    }

    // 3. Development working directory candidates
    candidates.push(PathBuf::from("src-tauri").join("runtime").join("python").join("python.exe"));
    candidates.push(PathBuf::from("runtime").join("python").join("python.exe"));
    candidates.push(PathBuf::from("..").join("src-tauri").join("runtime").join("python").join("python.exe"));

    for path in candidates {
        if path.exists() && path.is_file() {
            return Ok(path);
        }
    }

    Err("Bundled Python 3.12 runtime not found in application directory. Please ensure Zenith was installed properly.".to_string())
}

/// Resolves the inference.py script bundled with Zenith
pub fn inference_script_path(app: &AppHandle) -> Result<PathBuf, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("python").join("inference").join("inference.py"));
        candidates.push(res_dir.join("inference").join("inference.py"));
    }

    if let Ok(curr_exe) = std::env::current_exe() {
        if let Some(parent) = curr_exe.parent() {
            candidates.push(parent.join("python").join("inference").join("inference.py"));
            candidates.push(parent.join("resources").join("python").join("inference").join("inference.py"));
        }
    }

    candidates.push(PathBuf::from("src-tauri").join("python").join("inference").join("inference.py"));
    candidates.push(PathBuf::from("python").join("inference").join("inference.py"));
    candidates.push(PathBuf::from("..").join("src-tauri").join("python").join("inference").join("inference.py"));

    for path in candidates {
        if path.exists() && path.is_file() {
            return Ok(path);
        }
    }

    Err("Inference script 'inference.py' not found in application resources.".to_string())
}

/// Resolves a requirements file bundled with Zenith (e.g. "depth-v2.txt")
pub fn requirements_file_path(app: &AppHandle, filename: &str) -> Result<PathBuf, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("requirements").join(filename));
    }

    if let Ok(curr_exe) = std::env::current_exe() {
        if let Some(parent) = curr_exe.parent() {
            candidates.push(parent.join("requirements").join(filename));
            candidates.push(parent.join("resources").join("requirements").join(filename));
        }
    }

    candidates.push(PathBuf::from("src-tauri").join("requirements").join(filename));
    candidates.push(PathBuf::from("requirements").join(filename));
    candidates.push(PathBuf::from("..").join("src-tauri").join("requirements").join(filename));

    for path in candidates {
        if path.exists() && path.is_file() {
            return Ok(path);
        }
    }

    Err(format!("Requirements file '{}' not found in application resources.", filename))
}

/// Resolves a model manifest file bundled with Zenith (e.g. "depth-v2.json")
pub fn manifest_file_path(app: &AppHandle, filename: &str) -> Result<PathBuf, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("models").join(filename));
    }

    if let Ok(curr_exe) = std::env::current_exe() {
        if let Some(parent) = curr_exe.parent() {
            candidates.push(parent.join("models").join(filename));
            candidates.push(parent.join("resources").join("models").join(filename));
        }
    }

    candidates.push(PathBuf::from("src-tauri").join("models").join(filename));
    candidates.push(PathBuf::from("models").join(filename));
    candidates.push(PathBuf::from("..").join("src-tauri").join("models").join(filename));

    for path in candidates {
        if path.exists() && path.is_file() {
            return Ok(path);
        }
    }

    Err(format!("Model manifest file '{}' not found in application resources.", filename))
}

/// Verifies that the bundled Python 3.12 executable runs and reports its version
pub fn verify_bundled_python(app: &AppHandle) -> Result<String, String> {
    let exe = bundled_python_exe(app)?;
    let output = std::process::Command::new(&exe)
        .arg("--version")
        .output()
        .map_err(|e| format!("Failed to execute bundled Python {}: {}", exe.display(), e))?;

    if !output.status.success() {
        return Err("Bundled Python exited with non-zero status.".to_string());
    }

    let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if !version.contains("3.12") {
        return Err(format!("Bundled Python version mismatch: expected 3.12, got '{}'", version));
    }

    Ok(version)
}

#[tauri::command]
pub fn check_runtime_installed(app: AppHandle) -> bool {
    bundled_python_exe(&app).is_ok()
}

#[tauri::command]
pub fn get_runtime_info(app: AppHandle) -> RuntimeInfo {
    let exe = bundled_python_exe(&app).ok();
    let is_installed = exe.is_some();
    let exe_path = exe.as_ref().map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
    let version = verify_bundled_python(&app).unwrap_or_default();
    let data_dir = zenith_data_dir(&app).to_string_lossy().to_string();
    let env_dir = python_env_dir(&app).to_string_lossy().to_string();

    RuntimeInfo {
        is_installed,
        python_path: exe_path,
        version,
        zenith_data_dir: data_dir,
        environment_dir: env_dir,
    }
}

#[tauri::command]
pub fn get_zenith_data_dir(app: AppHandle) -> String {
    zenith_data_dir(&app).to_string_lossy().to_string()
}

#[tauri::command]
pub async fn install_runtime(app: AppHandle) -> Result<String, String> {
    if bundled_python_exe(&app).is_ok() {
        return Ok("Bundled Python 3.12 runtime is ready.".to_string());
    }
    Err("Bundled Python 3.12 runtime was not found in Zenith installation.".to_string())
}
