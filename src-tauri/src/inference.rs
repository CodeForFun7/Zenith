use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager};
use crate::model_mgr::python_in_env;

lazy_static::lazy_static! {
    static ref CANCEL_FLAG: Arc<Mutex<bool>> = Arc::new(Mutex::new(false));
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct InferenceResult {
    pub success: bool,
    pub output_path: String,
    pub error: String,
    pub duration_seconds: f32,
}

#[tauri::command]
pub async fn run_inference(
    app: AppHandle,
    model_id: String,
    input_path: String,
    output_path: String,
    variant: Option<String>,
) -> Result<InferenceResult, String> {
    use tauri::Emitter;

    // Reset cancel flag
    *CANCEL_FLAG.lock().unwrap() = false;

    let python = python_in_env(&app, &model_id);
    if !python.exists() {
        return Err(format!("Model environment for {} not installed.", model_id));
    }

    // Runner script path (bundled in app resources)
    let resource_dir = app.path().resource_dir().map_err(|e| e.to_string())?;
    let runner_script = resource_dir.join("python").join("runner").join("main.py");

    if !runner_script.exists() {
        return Err("Python runner script not found in app resources.".to_string());
    }

    let start = std::time::Instant::now();
    let var = variant.unwrap_or_else(|| "large".to_string());

    let _ = app.emit("zenith://inference-progress", serde_json::json!({
        "step": "starting", "message": "Starting inference...", "percent": 5
    }));

    let mut child = std::process::Command::new(&python)
        .args([
            runner_script.to_str().unwrap_or("."),
            "--model", &model_id,
            "--variant", &var,
            "--input", &input_path,
            "--output", &output_path,
        ])
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;

    // Read stdout line by line for progress
    use std::io::BufRead;
    if let Some(stdout) = child.stdout.take() {
        let reader = std::io::BufReader::new(stdout);
        for line in reader.lines() {
            if *CANCEL_FLAG.lock().unwrap() {
                let _ = child.kill();
                return Ok(InferenceResult {
                    success: false,
                    output_path: String::new(),
                    error: "Cancelled by user.".to_string(),
                    duration_seconds: start.elapsed().as_secs_f32(),
                });
            }
            if let Ok(line) = line {
                // Lines from python are JSON progress: {"step": ..., "message": ..., "percent": ...}
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(&line) {
                    let _ = app.emit("zenith://inference-progress", json);
                }
            }
        }
    }

    let exit_status = child.wait().map_err(|e| e.to_string())?;
    let duration = start.elapsed().as_secs_f32();

    if exit_status.success() {
        let _ = app.emit("zenith://inference-result", serde_json::json!({
            "success": true, "output_path": &output_path, "error": "", "duration_seconds": duration
        }));
        Ok(InferenceResult {
            success: true,
            output_path,
            error: String::new(),
            duration_seconds: duration,
        })
    } else {
        let err_msg = format!("Inference failed with exit code: {}", exit_status);
        let _ = app.emit("zenith://inference-result", serde_json::json!({
            "success": false, "output_path": "", "error": &err_msg, "duration_seconds": duration
        }));
        Ok(InferenceResult {
            success: false,
            output_path: String::new(),
            error: err_msg,
            duration_seconds: duration,
        })
    }
}

#[tauri::command]
pub fn cancel_inference() {
    *CANCEL_FLAG.lock().unwrap() = true;
}
