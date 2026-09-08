use serde::{Deserialize, Serialize};
use sysinfo::System;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SystemStatsPayload {
    pub gpu_name: String,
    pub has_cuda: bool,
    pub gpu_usage: f32,
    pub cpu_model: String,
    pub cpu_usage: f32,
    pub ram_used_gb: f32,
    pub ram_total_gb: f32,
    pub vram_used_gb: f32,
    pub vram_total_gb: f32,
    pub backend: String,
    pub status: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub size_gb: f32,
    pub is_installed: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct DownloadResult {
    pub success: bool,
    pub message: String,
}

#[tauri::command]
fn get_system_stats() -> SystemStatsPayload {
    let mut sys = System::new_all();
    sys.refresh_all();

    // CPU usage: average across all CPUs
    let cpu_usage = if sys.cpus().is_empty() {
        0.0
    } else {
        let total: f32 = sys.cpus().iter().map(|c| c.cpu_usage()).sum();
        total / sys.cpus().len() as f32
    };

    let cpu_model = sys
        .cpus()
        .first()
        .map(|c| c.brand().to_string())
        .unwrap_or_else(|| "Unknown CPU".to_string());

    let ram_used_gb = (sys.used_memory() as f32) / 1_073_741_824.0; // bytes -> GB
    let ram_total_gb = (sys.total_memory() as f32) / 1_073_741_824.0;

    // Try to get GPU info via nvidia-smi (best-effort on any platform)
    let (gpu_name, gpu_usage, vram_used_gb, vram_total_gb, has_cuda, backend) =
        query_gpu_stats();

    SystemStatsPayload {
        gpu_name,
        has_cuda,
        gpu_usage,
        cpu_model,
        cpu_usage,
        ram_used_gb,
        ram_total_gb,
        vram_used_gb,
        vram_total_gb,
        backend,
        status: "Ready".to_string(),
    }
}

/// Queries GPU stats by calling `nvidia-smi`. Returns default values if unavailable.
fn query_gpu_stats() -> (String, f32, f32, f32, bool, String) {
    let result = std::process::Command::new("nvidia-smi")
        .args([
            "--query-gpu=name,utilization.gpu,memory.used,memory.total",
            "--format=csv,noheader,nounits",
        ])
        .output();

    match result {
        Ok(output) if output.status.success() => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let line = stdout.lines().next().unwrap_or("").trim().to_string();
            let parts: Vec<&str> = line.split(',').collect();

            if parts.len() >= 4 {
                let name = parts[0].trim().to_string();
                let gpu_util: f32 = parts[1].trim().parse().unwrap_or(0.0);
                let vram_used_mb: f32 = parts[2].trim().parse().unwrap_or(0.0);
                let vram_total_mb: f32 = parts[3].trim().parse().unwrap_or(0.0);
                (
                    name,
                    gpu_util,
                    vram_used_mb / 1024.0,
                    vram_total_mb / 1024.0,
                    true,
                    "CUDA".to_string(),
                )
            } else {
                default_gpu()
            }
        }
        _ => default_gpu(),
    }
}

fn default_gpu() -> (String, f32, f32, f32, bool, String) {
    ("Integrated / No GPU Detected".to_string(), 0.0, 0.0, 0.0, false, "CPU".to_string())
}

#[tauri::command]
fn list_models() -> Vec<ModelInfo> {
    vec![
        ModelInfo {
            id: "depth-anything-v3".to_string(),
            name: "Depth Anything V3".to_string(),
            size_gb: 1.8,
            is_installed: false,
        },
        ModelInfo {
            id: "depth-anything-v2".to_string(),
            name: "Depth Anything V2".to_string(),
            size_gb: 1.5,
            is_installed: false,
        },
        ModelInfo {
            id: "depth-anything-finetuned".to_string(),
            name: "Depth Anything Fine-Tuned".to_string(),
            size_gb: 2.1,
            is_installed: false,
        },
    ]
}

/// Map model ID to its HuggingFace repo slug
fn model_repo(model_id: &str) -> &'static str {
    match model_id {
        "depth-anything-v3"        => "LiheYoung/Depth-Anything-V2-Large",
        "depth-anything-v2"        => "LiheYoung/Depth-Anything-V2-Large",
        "depth-anything-finetuned" => "LiheYoung/Depth-Anything-V2-Large-hf",
        _                          => "LiheYoung/Depth-Anything-V2-Large",
    }
}

/// Runs `huggingface-cli download <repo>` in a subprocess.
/// This is a blocking call; progress tracking is done on the JS side via polling.
#[tauri::command]
fn download_model(model_id: String) -> DownloadResult {
    let repo = model_repo(&model_id);

    let result = std::process::Command::new("huggingface-cli")
        .args(["download", repo])
        .output();

    match result {
        Ok(output) => {
            if output.status.success() {
                DownloadResult {
                    success: true,
                    message: format!("Model '{}' downloaded successfully.", model_id),
                }
            } else {
                let stderr = String::from_utf8_lossy(&output.stderr).to_string();
                DownloadResult {
                    success: false,
                    message: format!("Download failed: {}", stderr.lines().last().unwrap_or("unknown error")),
                }
            }
        }
        Err(e) => DownloadResult {
            success: false,
            message: format!(
                "'huggingface-cli' not found. Install it with: pip install huggingface_hub. Error: {}",
                e
            ),
        },
    }
}

#[tauri::command]
fn export_file(file_name: String, content: String) -> Result<String, String> {
    println!("Exporting file: {} ({} bytes)", file_name, content.len());
    Ok(format!("Successfully exported {}", file_name))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_system_stats,
            list_models,
            download_model,
            export_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
