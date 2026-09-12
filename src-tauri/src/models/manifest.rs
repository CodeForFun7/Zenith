use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::python::runtime::manifest_file_path;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ModelFile {
    pub filename: String,
    pub url: String,
    pub size: u64,
    pub sha256: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ModelManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default = "default_variant")]
    pub variant: String,
    pub python_version: String,
    pub requirements: String,
    pub entrypoint: String,
    pub model_files: Vec<ModelFile>,
}

fn default_variant() -> String {
    "vitg".to_string()
}

impl ModelManifest {
    pub fn total_bytes(&self) -> u64 {
        self.model_files.iter().map(|f| f.size).sum()
    }

    pub fn primary_file(&self) -> Option<&ModelFile> {
        self.model_files.first()
    }
}

/// Normalizes a model identifier (e.g. depth-anything-v2 -> depth-v2)
pub fn normalize_model_id(id: &str) -> &str {
    match id {
        "depth-anything-v2" | "depth-v2" => "depth-v2",
        "depth-anything-v3" | "depth-v3" => "depth-v3",
        "depth-anything-finetuned" | "depth-finetuned" => "depth-finetuned",
        other => other,
    }
}

/// Loads and validates the model manifest from the bundled JSON resource
pub fn load_manifest(app: &AppHandle, model_id: &str) -> Result<ModelManifest, String> {
    let normalized = normalize_model_id(model_id);
    let filename = format!("{}.json", normalized);

    let path = manifest_file_path(app, &filename)?;
    let content = std::fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read manifest file {}: {}", path.display(), e))?;

    let manifest: ModelManifest = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse model manifest JSON {}: {}", path.display(), e))?;

    Ok(manifest)
}
