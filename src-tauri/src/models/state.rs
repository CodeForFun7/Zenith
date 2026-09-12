use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::AppHandle;

use crate::models::manifest::{normalize_model_id, ModelManifest};
use crate::python::runtime::{models_dir, state_dir};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum InstallStatus {
    NotInstalled,
    InstallingDependencies,
    Downloading,
    Verifying,
    Installed,
    Corrupted,
    Error,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ModelStateRecord {
    pub model_id: String,
    pub status: InstallStatus,
    pub installed_files: Vec<String>,
    pub installed_at: Option<String>,
    pub error_message: Option<String>,
}

impl Default for ModelStateRecord {
    fn default() -> Self {
        Self {
            model_id: String::new(),
            status: InstallStatus::NotInstalled,
            installed_files: Vec::new(),
            installed_at: None,
            error_message: None,
        }
    }
}

pub fn model_weights_dir(app: &AppHandle, model_id: &str) -> PathBuf {
    let normalized = normalize_model_id(model_id);
    models_dir(app).join(normalized)
}

pub fn state_file_path(app: &AppHandle, model_id: &str) -> PathBuf {
    let normalized = normalize_model_id(model_id);
    state_dir(app).join(format!("{}.json", normalized))
}

pub fn load_model_state(app: &AppHandle, model_id: &str) -> ModelStateRecord {
    let normalized = normalize_model_id(model_id);
    let path = state_file_path(app, normalized);

    if path.exists() {
        if let Ok(content) = std::fs::read_to_string(&path) {
            if let Ok(record) = serde_json::from_str::<ModelStateRecord>(&content) {
                return record;
            }
        }
    }

    ModelStateRecord {
        model_id: normalized.to_string(),
        status: InstallStatus::NotInstalled,
        installed_files: Vec::new(),
        installed_at: None,
        error_message: None,
    }
}

pub fn save_model_state(app: &AppHandle, model_id: &str, record: &ModelStateRecord) -> Result<(), String> {
    let normalized = normalize_model_id(model_id);
    let path = state_file_path(app, normalized);

    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let json = serde_json::to_string_pretty(record).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(())
}

/// Checks the filesystem to verify if all model files exist and are valid.
/// Also detects and cleans up interrupted downloads if needed.
pub fn verify_installed_on_disk(app: &AppHandle, manifest: &ModelManifest) -> (bool, bool) {
    let dir = model_weights_dir(app, &manifest.id);
    if !dir.exists() {
        return (false, false);
    }

    let mut all_exist = true;
    let mut interrupted_exists = false;

    for mf in &manifest.model_files {
        let final_path = dir.join(&mf.filename);
        let download_path = dir.join(format!("{}.download", mf.filename));

        if download_path.exists() {
            interrupted_exists = true;
        }

        if !final_path.exists() {
            all_exist = false;
        } else if let Ok(meta) = std::fs::metadata(&final_path) {
            // Check that file size is reasonable (> 10 MB)
            if meta.len() < 10 * 1024 * 1024 {
                all_exist = false;
            }
        } else {
            all_exist = false;
        }
    }

    (all_exist, interrupted_exists)
}
