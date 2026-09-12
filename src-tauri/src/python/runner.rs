use std::io::{BufRead, BufReader, Read};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::python::runtime::{bundled_python_exe, inference_script_path, python_env_dir};

lazy_static::lazy_static! {
    pub static ref GLOBAL_INFERENCE_CANCEL: Arc<AtomicBool> = Arc::new(AtomicBool::new(false));
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct InferenceOutputs {
    pub point_cloud: String,
    pub gaussian_splat: String,
    pub depth_map: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct InferenceExecutionResult {
    pub success: bool,
    pub outputs: Option<InferenceOutputs>,
    pub error: String,
    pub duration_seconds: f32,
}

/// Spawns a Python command configured with Zenith's bundled runtime and environment
pub fn create_python_command(app: &AppHandle) -> Result<Command, String> {
    let python_exe = bundled_python_exe(app)?;
    let env_dir = python_env_dir(app);

    let mut cmd = Command::new(&python_exe);
    cmd.env("PYTHONUNBUFFERED", "1");
    cmd.env("PYTHONNOUSERSITE", "1");

    // Configure PYTHONPATH to include the shared environment
    let mut python_path = env_dir.to_string_lossy().to_string();
    if let Ok(existing_pp) = std::env::var("PYTHONPATH") {
        python_path = format!("{};{}", python_path, existing_pp);
    }
    cmd.env("PYTHONPATH", python_path);

    Ok(cmd)
}

/// Executes the bundled inference.py script with structured JSON IPC
pub async fn execute_inference(
    app: AppHandle,
    model_id: String,
    input_path: String,
    output_dir: String,
    weights_path: PathBuf,
    variant: String,
) -> Result<InferenceExecutionResult, String> {
    GLOBAL_INFERENCE_CANCEL.store(false, Ordering::SeqCst);

    let script = inference_script_path(&app)?;
    let env_dir = python_env_dir(&app);

    std::fs::create_dir_all(&output_dir)
        .map_err(|e| format!("Failed to create output directory {}: {}", output_dir, e))?;

    let start = std::time::Instant::now();

    let _ = app.emit("zenith://inference-progress", serde_json::json!({
        "stage": "starting",
        "progress": 0.02,
        "percent": 2,
        "message": "Initializing model runner..."
    }));

    let mut cmd = create_python_command(&app)?;
    if let Some(parent) = script.parent() {
        let parent_str = parent.to_string_lossy().to_string();
        let env_dir_str = env_dir.to_string_lossy().to_string();
        let mut full_pp = format!("{};{}", env_dir_str, parent_str);
        if let Ok(existing_pp) = std::env::var("PYTHONPATH") {
            full_pp = format!("{};{}", full_pp, existing_pp);
        }
        cmd.env("PYTHONPATH", full_pp);
    }

    let mut child = cmd
        .arg(&script)
        .arg("--operation")
        .arg("generate")
        .arg("--model")
        .arg(&model_id)
        .arg("--variant")
        .arg(&variant)
        .arg("--input")
        .arg(&input_path)
        .arg("--output-dir")
        .arg(&output_dir)
        .arg("--weights")
        .arg(weights_path.to_str().unwrap_or(""))
        .arg("--env-dir")
        .arg(env_dir.to_str().unwrap_or(""))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to launch bundled Python process: {}", e))?;

    let mut captured_outputs: Option<InferenceOutputs> = None;
    let mut captured_error: Option<String> = None;

    if let Some(stdout) = child.stdout.take() {
        let reader = BufReader::new(stdout);
        for line in reader.lines().flatten() {
            if GLOBAL_INFERENCE_CANCEL.load(Ordering::SeqCst) {
                let _ = child.kill();
                let duration = start.elapsed().as_secs_f32();
                return Ok(InferenceExecutionResult {
                    success: false,
                    outputs: None,
                    error: "Inference cancelled by user.".to_string(),
                    duration_seconds: duration,
                });
            }

            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&line) {
                let event_type = val.get("type").and_then(|v| v.as_str()).unwrap_or("");

                match event_type {
                    "progress" => {
                        let stage = val.get("stage").and_then(|v| v.as_str()).unwrap_or("Processing");
                        let progress = val.get("progress").and_then(|v| v.as_f64()).unwrap_or(0.0);
                        let percent = (progress * 100.0).round() as u8;

                        let _ = app.emit("zenith://inference-progress", serde_json::json!({
                            "stage": stage,
                            "progress": progress,
                            "percent": percent,
                            "message": stage
                        }));
                    }
                    "complete" => {
                        if let Some(outputs_obj) = val.get("outputs") {
                            if let Ok(parsed) = serde_json::from_value::<InferenceOutputs>(outputs_obj.clone()) {
                                captured_outputs = Some(parsed);
                            }
                        }
                    }
                    "error" => {
                        let msg = val.get("message").and_then(|v| v.as_str()).unwrap_or("Unknown inference error");
                        captured_error = Some(msg.to_string());
                    }
                    _ => {}
                }
            }
        }
    }

    let mut stderr_text = String::new();
    if let Some(mut stderr) = child.stderr.take() {
        let _ = stderr.read_to_string(&mut stderr_text);
    }

    let exit_status = child.wait().map_err(|e| format!("Error waiting for Python process: {}", e))?;
    let duration = start.elapsed().as_secs_f32();

    if exit_status.success() && captured_outputs.is_some() {
        let outputs = captured_outputs.unwrap();
        let _ = app.emit("zenith://inference-progress", serde_json::json!({
            "stage": "complete",
            "progress": 1.0,
            "percent": 100,
            "message": "Generation complete!"
        }));

        let _ = app.emit("zenith://inference-result", serde_json::json!({
            "success": true,
            "output_dir": output_dir,
            "depth_path": &outputs.depth_map,
            "ply_path": &outputs.gaussian_splat,
            "glb_path": &outputs.point_cloud,
            "error": "",
            "duration_seconds": duration,
        }));

        Ok(InferenceExecutionResult {
            success: true,
            outputs: Some(outputs),
            error: String::new(),
            duration_seconds: duration,
        })
    } else {
        let err_msg = captured_error.unwrap_or_else(|| {
            if !stderr_text.trim().is_empty() {
                stderr_text.lines().last().unwrap_or("Inference failed").to_string()
            } else {
                format!("Inference process failed with exit code: {}", exit_status)
            }
        });

        let _ = app.emit("zenith://inference-result", serde_json::json!({
            "success": false,
            "output_dir": output_dir,
            "depth_path": "",
            "ply_path": "",
            "glb_path": "",
            "error": &err_msg,
            "duration_seconds": duration,
        }));

        Ok(InferenceExecutionResult {
            success: false,
            outputs: None,
            error: err_msg,
            duration_seconds: duration,
        })
    }
}
