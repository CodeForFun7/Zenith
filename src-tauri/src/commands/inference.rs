use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use tauri::AppHandle;

use crate::models::manifest::{load_manifest, normalize_model_id};
use crate::models::state::model_weights_dir;
use crate::python::runner::{execute_inference, GLOBAL_INFERENCE_CANCEL};
use crate::python::runtime::zenith_data_dir;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct GeneratePayload {
    pub model: Option<String>,
    pub model_id: Option<String>,
    pub input: Option<String>,
    pub input_path: Option<String>,
    pub output_dir: Option<String>,
    pub variant: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct InferenceResponse {
    pub success: bool,
    pub output_dir: String,
    pub depth_path: String,
    pub ply_path: String,
    pub glb_path: String,
    pub error: String,
    pub duration_seconds: f32,
}

#[tauri::command]
pub async fn run_inference(
    app: AppHandle,
    model_id: String,
    input_path: String,
    output_dir: Option<String>,
    variant: Option<String>,
) -> Result<InferenceResponse, String> {
    let normalized = normalize_model_id(&model_id).to_string();

    // 1. Verify model manifest & weights
    let manifest = load_manifest(&app, &normalized)
        .map_err(|e| format!("Failed to load model manifest for {}: {}", normalized, e))?;

    let weights_dir = model_weights_dir(&app, &normalized);
    let primary_file = manifest.primary_file()
        .ok_or_else(|| "Model manifest does not define any model files.".to_string())?;
    let weights_path = weights_dir.join(&primary_file.filename);

    if !weights_path.exists() {
        return Err(format!(
            "Model weights not found at: {}. Please download Depth Anything V2 first.",
            weights_path.display()
        ));
    }

    // 2. Resolve or create output directory
    let target_out_dir = match output_dir {
        Some(dir) if !dir.trim().is_empty() => PathBuf::from(dir),
        _ => {
            let timestamp = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis().to_string())
                .unwrap_or_else(|_| "latest".to_string());
            zenith_data_dir(&app).join("outputs").join(format!("proj_{}", timestamp))
        }
    };

    let target_out_str = target_out_dir.to_string_lossy().to_string();
    let chosen_variant = variant.unwrap_or_else(|| manifest.variant.clone());

    // 3. Launch bundled Python inference subprocess
    let exec_res = execute_inference(
        app,
        normalized,
        input_path,
        target_out_str.clone(),
        weights_path,
        chosen_variant,
    ).await?;

    if exec_res.success {
        if let Some(outputs) = exec_res.outputs {
            Ok(InferenceResponse {
                success: true,
                output_dir: target_out_str,
                depth_path: outputs.depth_map,
                ply_path: outputs.gaussian_splat,
                glb_path: outputs.point_cloud,
                error: String::new(),
                duration_seconds: exec_res.duration_seconds,
            })
        } else {
            Ok(InferenceResponse {
                success: false,
                output_dir: target_out_str,
                depth_path: String::new(),
                ply_path: String::new(),
                glb_path: String::new(),
                error: "Inference completed but returned no outputs.".to_string(),
                duration_seconds: exec_res.duration_seconds,
            })
        }
    } else {
        Ok(InferenceResponse {
            success: false,
            output_dir: target_out_str,
            depth_path: String::new(),
            ply_path: String::new(),
            glb_path: String::new(),
            error: exec_res.error,
            duration_seconds: exec_res.duration_seconds,
        })
    }
}

/// Generic generate command accepting flexible payload matching Section 19
#[tauri::command]
pub async fn generate(app: AppHandle, payload: GeneratePayload) -> Result<InferenceResponse, String> {
    let model = payload.model.or(payload.model_id).unwrap_or_else(|| "depth-v2".to_string());
    let input = payload.input.or(payload.input_path).ok_or_else(|| "Missing input image path.".to_string())?;

    run_inference(app, model, input, payload.output_dir, payload.variant).await
}

#[tauri::command]
pub fn cancel_inference() {
    GLOBAL_INFERENCE_CANCEL.store(true, Ordering::SeqCst);
}
