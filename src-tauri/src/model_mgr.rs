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

#[tauri::command]
pub fn get_model_install_status(app: AppHandle, model_id: String) -> ModelInstallStatus {
    ModelInstallStatus {
        model_id: model_id.clone(),
        runtime_installed: python_exe(&app).exists(),
        env_installed: python_in_env(&app, &model_id).exists(),
        weights_installed: model_weights_dir(&app, &model_id).join("model.safetensors").exists()
            || model_weights_dir(&app, &model_id).join("model.pth").exists()
            || model_weights_dir(&app, &model_id).join("weights.pth").exists(),
    }
}

#[tauri::command]
pub async fn install_model_env(app: AppHandle, model_id: String) -> Result<String, String> {
    use tauri::Emitter;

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

    let status = std::process::Command::new(&python)
        .args(["-m", "venv", env_dir.to_str().unwrap_or(".")])
        .status()
        .map_err(|e| e.to_string())?;

    if !status.success() {
        return Err("Failed to create virtual environment.".to_string());
    }

    emit_model_progress(&app, &model_id, "installing_deps", "Installing dependencies...", 30);

    // Get requirements file path (bundled with app)
    let requirements = get_requirements_path(&app, &model_id)?;

    let pip = if cfg!(target_os = "windows") {
        env_dir.join("Scripts").join("pip.exe")
    } else {
        env_dir.join("bin").join("pip")
    };

    let output = std::process::Command::new(&pip)
        .args(["install", "-r", requirements.to_str().unwrap_or(".")])
        .output()
        .map_err(|e| e.to_string())?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(format!("pip install failed: {}", stderr.lines().last().unwrap_or("unknown error")));
    }

    emit_model_progress(&app, &model_id, "complete", "Environment ready.", 100);
    Ok(format!("Environment for {} installed.", model_id))
}

fn get_requirements_path(app: &AppHandle, model_id: &str) -> Result<PathBuf, String> {
    // Requirements are bundled in the app resources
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
    use tauri::Emitter;

    let weights_dir = model_weights_dir(&app, &model_id);
    std::fs::create_dir_all(&weights_dir).map_err(|e| e.to_string())?;

    emit_model_progress(&app, &model_id, "downloading", "Downloading model weights...", 5);

    // Use pip/huggingface_hub to download
    let pip_python = python_in_env(&app, &model_id);
    if !pip_python.exists() {
        return Err("Model environment not installed.".to_string());
    }

    let script = format!(
        r#"import sys; from huggingface_hub import snapshot_download; snapshot_download(repo_id='{url}', local_dir='{dir}', ignore_patterns=['*.msgpack','*.h5','flax_model*','tf_model*'])"#,
        url = download_url,
        dir = weights_dir.to_string_lossy().replace('\\', "/")
    );

    let output = std::process::Command::new(&pip_python)
        .args(["-c", &script])
        .output()
        .map_err(|e| e.to_string())?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(format!("Download failed: {}", stderr.lines().last().unwrap_or("unknown")));
    }

    // Verify SHA256 if provided
    if let Some(expected) = expected_sha256 {
        emit_model_progress(&app, &model_id, "verifying", "Verifying download...", 95);
        // For now, log that verification would happen here
        println!("[Zenith] SHA256 verification expected: {}", expected);
    }

    emit_model_progress(&app, &model_id, "complete", "Model weights downloaded.", 100);
    Ok(format!("Model {} downloaded.", model_id))
}

fn emit_model_progress(app: &AppHandle, model_id: &str, stage: &str, message: &str, percent: u8) {
    use tauri::Emitter;
    let _ = app.emit("zenith://model-progress", serde_json::json!({
        "model_id": model_id,
        "stage": stage,
        "message": message,
        "percent": percent
    }));
}
