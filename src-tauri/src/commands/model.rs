use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::models::installer::{cancel_model_pipeline, install_model_pipeline, remove_model_pipeline};
use crate::models::manifest::{load_manifest, normalize_model_id};
use crate::models::registry::is_model_implemented;
use crate::models::state::{load_model_state, verify_installed_on_disk, InstallStatus};
use crate::python::runtime::{bundled_python_exe, requirements_file_path};
use crate::models::installer::check_dependencies;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ModelStatusResponse {
    pub model_id: String,
    pub status: String,
    pub is_installed: bool,
    pub is_downloading: bool,
    pub runtime_installed: bool,
    pub env_installed: bool,
    pub weights_installed: bool,
    pub error_message: Option<String>,
}

#[tauri::command]
pub fn get_model_status(app: AppHandle, model_id: String) -> ModelStatusResponse {
    let normalized = normalize_model_id(&model_id);
    let runtime_ok = bundled_python_exe(&app).is_ok();

    if !is_model_implemented(normalized) {
        return ModelStatusResponse {
            model_id: model_id.clone(),
            status: "coming_soon".to_string(),
            is_installed: false,
            is_downloading: false,
            runtime_installed: runtime_ok,
            env_installed: false,
            weights_installed: false,
            error_message: None,
        };
    }

    let manifest = match load_manifest(&app, normalized) {
        Ok(m) => m,
        Err(_) => {
            return ModelStatusResponse {
                model_id: model_id.clone(),
                status: "not_installed".to_string(),
                is_installed: false,
                is_downloading: false,
                runtime_installed: runtime_ok,
                env_installed: false,
                weights_installed: false,
                error_message: None,
            };
        }
    };

    let (weights_ok, interrupted) = verify_installed_on_disk(&app, &manifest);

    // Check dependencies
    let env_ok = if let Ok(req_path) = requirements_file_path(&app, &manifest.requirements) {
        check_dependencies(&app, &req_path)
            .map(|(_inst, missing)| missing.is_empty())
            .unwrap_or(false)
    } else {
        false
    };

    let mut state_record = load_model_state(&app, normalized);

    let is_installed = weights_ok && env_ok && runtime_ok;

    if is_installed && state_record.status != InstallStatus::Installed {
        state_record.status = InstallStatus::Installed;
        if state_record.installed_files.is_empty() {
            state_record.installed_files = manifest.model_files.iter().map(|f| f.filename.clone()).collect();
        }
        let _ = crate::models::state::save_model_state(&app, normalized, &state_record);
    }

    let status_str = if is_installed {
        "installed"
    } else if interrupted {
        "interrupted"
    } else {
        match state_record.status {
            InstallStatus::Downloading => "downloading",
            InstallStatus::InstallingDependencies => "installing_dependencies",
            InstallStatus::Verifying => "verifying",
            InstallStatus::Corrupted => "corrupted",
            InstallStatus::Error => "error",
            _ => "not_installed",
        }
    };

    ModelStatusResponse {
        model_id: model_id.clone(),
        status: status_str.to_string(),
        is_installed,
        is_downloading: status_str == "downloading" || status_str == "installing_dependencies" || status_str == "verifying",
        runtime_installed: runtime_ok,
        env_installed: env_ok,
        weights_installed: weights_ok,
        error_message: state_record.error_message,
    }
}

/// Legacy alias for frontend compatibility
#[tauri::command]
pub fn get_model_install_status(app: AppHandle, model_id: String) -> ModelStatusResponse {
    get_model_status(app, model_id)
}

#[tauri::command]
pub async fn install_model(app: AppHandle, model_id: String) -> Result<String, String> {
    install_model_pipeline(app, model_id).await
}

#[tauri::command]
pub fn cancel_model_installation(app: AppHandle, model_id: String) -> Result<(), String> {
    cancel_model_pipeline(&app, &model_id);
    Ok(())
}

#[tauri::command]
pub fn remove_model(app: AppHandle, model_id: String) -> Result<(), String> {
    remove_model_pipeline(&app, &model_id)
}

/// Legacy compatibility command for install_model_env
#[tauri::command]
pub async fn install_model_env(app: AppHandle, model_id: String) -> Result<String, String> {
    let normalized = normalize_model_id(&model_id);
    let manifest = load_manifest(&app, normalized)?;
    let req_path = requirements_file_path(&app, &manifest.requirements)?;
    let (_installed, missing) = check_dependencies(&app, &req_path)?;
    if !missing.is_empty() {
        crate::models::installer::install_missing_dependencies(&app, normalized, &missing).await?;
    }
    Ok("Environment ready.".to_string())
}

/// Legacy compatibility command for download_model_weights
#[tauri::command]
pub async fn download_model_weights(
    app: AppHandle,
    model_id: String,
    _download_url: String,
    _expected_sha256: Option<String>,
) -> Result<String, String> {
    install_model(app, model_id).await
}
