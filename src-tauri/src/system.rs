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

#[tauri::command]
pub fn get_system_stats() -> SystemStatsPayload {
    let mut sys = System::new_all();
    sys.refresh_all();

    let cpu_usage = if sys.cpus().is_empty() {
        0.0
    } else {
        let total: f32 = sys.cpus().iter().map(|c| c.cpu_usage()).sum();
        total / sys.cpus().len() as f32
    };

    let cpu_model = sys.cpus().first().map(|c| c.brand().to_string()).unwrap_or_else(|| "Unknown CPU".to_string());
    let ram_used_gb = (sys.used_memory() as f32) / 1_073_741_824.0;
    let ram_total_gb = (sys.total_memory() as f32) / 1_073_741_824.0;
    let (gpu_name, gpu_usage, vram_used_gb, vram_total_gb, has_cuda, backend) = query_gpu_stats();

    SystemStatsPayload {
        gpu_name, has_cuda, gpu_usage, cpu_model, cpu_usage,
        ram_used_gb, ram_total_gb, vram_used_gb, vram_total_gb,
        backend, status: "Ready".to_string(),
    }
}

fn query_gpu_stats() -> (String, f32, f32, f32, bool, String) {
    let result = std::process::Command::new("nvidia-smi")
        .args(["--query-gpu=name,utilization.gpu,memory.used,memory.total", "--format=csv,noheader,nounits"])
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
                (name, gpu_util, vram_used_mb / 1024.0, vram_total_mb / 1024.0, true, "CUDA".to_string())
            } else { default_gpu() }
        }
        _ => default_gpu(),
    }
}

fn default_gpu() -> (String, f32, f32, f32, bool, String) {
    ("Integrated / No GPU Detected".to_string(), 0.0, 0.0, 0.0, false, "CPU".to_string())
}
