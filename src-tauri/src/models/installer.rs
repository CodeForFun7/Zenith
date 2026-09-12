use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use tauri::AppHandle;

use crate::models::downloader::{download_model_manifest, emit_model_progress, GLOBAL_DOWNLOAD_CANCEL};
use crate::models::manifest::{load_manifest, normalize_model_id};
use crate::models::registry::is_model_implemented;
use crate::models::state::{
    load_model_state, model_weights_dir, save_model_state, verify_installed_on_disk, InstallStatus,
};
use crate::python::runtime::{
    bundled_python_exe, ensure_zenith_dirs, python_env_dir, requirements_file_path, verify_bundled_python,
};

/// Inspects the shared environment and returns (installed, missing) package lists
pub fn check_dependencies(
    app: &AppHandle,
    requirements_path: &Path,
) -> Result<(Vec<String>, Vec<String>), String> {
    let python_exe = bundled_python_exe(app)?;
    let env_dir = python_env_dir(app);

    std::fs::create_dir_all(&env_dir)
        .map_err(|e| format!("Failed to create environment directory: {}", e))?;

    // Read required packages from requirements file
    let req_content = std::fs::read_to_string(requirements_path)
        .map_err(|e| format!("Failed to read requirements {}: {}", requirements_path.display(), e))?;

    let required_packages: Vec<String> = req_content
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
        .map(|l| l.split_whitespace().next().unwrap_or(l).split(&['=', '>', '<', '~'][..]).next().unwrap_or(l).to_string())
        .collect();

    // Check installed packages using bundled Python's importlib.metadata + direct filesystem fallback
    let check_script = r#"
import sys, json, os, importlib.metadata
env_dir = sys.argv[1]
installed = set()
try:
    for d in importlib.metadata.distributions(path=[env_dir]):
        name = d.metadata.get('Name')
        if name:
            installed.add(name.lower().replace('_', '-'))
except Exception:
    pass

# Direct filesystem fallback for dist-info and known packages
try:
    for item in os.listdir(env_dir):
        if item.endswith('.dist-info'):
            pkg_name = item.split('-')[0].lower().replace('_', '-')
            installed.add(pkg_name)
        elif item == 'cv2':
            installed.add('opencv-python')
        elif item == 'PIL':
            installed.add('pillow')
        elif item in ('torch', 'torchvision', 'safetensors', 'numpy'):
            installed.add(item)
except Exception:
    pass

print(json.dumps(list(installed)))
"#;

    let output = Command::new(&python_exe)
        .arg("-c")
        .arg(check_script)
        .arg(env_dir.to_str().unwrap_or(""))
        .output()
        .map_err(|e| format!("Failed to inspect Python environment: {}", e))?;

    let installed_names: Vec<String> = if output.status.success() {
        let stdout = String::from_utf8_lossy(&output.stdout);
        serde_json::from_str(&stdout).unwrap_or_default()
    } else {
        Vec::new()
    };

    let mut installed = Vec::new();
    let mut missing = Vec::new();

    for req in required_packages {
        let normalized_req = req.to_lowercase().replace('_', "-");
        // Special case: Pillow package name in metadata is 'pillow'
        let match_found = installed_names.iter().any(|inst| {
            let inst_norm = inst.to_lowercase().replace('_', "-");
            inst_norm == normalized_req
        });

        if match_found {
            installed.push(req);
        } else {
            missing.push(req);
        }
    }

    Ok((installed, missing))
}

/// Installs missing dependencies into the shared environment using bundled Python's pip
/// with real-time terminal output and live progress reporting.
pub async fn install_missing_dependencies(
    app: &AppHandle,
    model_id: &str,
    missing: &[String],
) -> Result<(), String> {
    if missing.is_empty() {
        return Ok(());
    }

    let python_exe = bundled_python_exe(app)?;
    let env_dir = python_env_dir(app);

    println!("\n============================================================");
    println!("[Zenith Dependencies] Installing {} missing Python package(s):", missing.len());
    for p in missing {
        println!("  • {}", p);
    }
    println!("Target environment: {}", env_dir.display());
    println!("============================================================\n");
    let _ = std::io::stdout().flush();

    let python_clone = python_exe.clone();
    let env_clone = env_dir.clone();
    let missing_clone = missing.to_vec();
    let app_handle = app.clone();
    let model_id_str = model_id.to_string();

    tokio::task::spawn_blocking(move || {
        let total_pkgs = missing_clone.len();

        for (idx, pkg) in missing_clone.iter().enumerate() {
            let pkg_pct = 10 + ((idx as f64 / total_pkgs as f64) * 20.0).round() as u8; // 10% to 30%

            println!("[Zenith Dependencies] [{}/{}] Installing {}...", idx + 1, total_pkgs, pkg);
            let _ = std::io::stdout().flush();

            emit_model_progress(
                &app_handle,
                &model_id_str,
                "installing_deps",
                &format!("[{}/{}] Installing {}...", idx + 1, total_pkgs, pkg),
                pkg_pct,
                0,
                0,
            );

            let mut cmd = Command::new(&python_clone);
            cmd.arg("-m")
                .arg("pip")
                .arg("install")
                .arg("--target")
                .arg(env_clone.to_str().unwrap_or("."))
                .arg("--no-warn-script-location")
                .arg(pkg)
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());

            let mut child = cmd.spawn()
                .map_err(|e| format!("Failed to spawn pip install for {}: {}", pkg, e))?;

            // Stream stdout in real time
            if let Some(stdout) = child.stdout.take() {
                let reader = BufReader::new(stdout);
                for line in reader.lines().flatten() {
                    let trimmed = line.trim();
                    if !trimmed.is_empty() {
                        println!("  [pip] {}", trimmed);
                        let _ = std::io::stdout().flush();

                        if trimmed.starts_with("Downloading") || trimmed.starts_with("Collecting") {
                            let summary = if trimmed.len() > 65 {
                                format!("{}...", &trimmed[..65])
                            } else {
                                trimmed.to_string()
                            };
                            emit_model_progress(
                                &app_handle,
                                &model_id_str,
                                "installing_deps",
                                &format!("[{}/{}] {}", idx + 1, total_pkgs, summary),
                                pkg_pct,
                                0,
                                0,
                            );
                        }
                    }
                }
            }

            // Stream stderr
            let mut stderr_msg = String::new();
            if let Some(stderr) = child.stderr.take() {
                let reader = BufReader::new(stderr);
                for line in reader.lines().flatten() {
                    let trimmed = line.trim();
                    if !trimmed.is_empty() {
                        eprintln!("  [pip stderr] {}", trimmed);
                        let _ = std::io::stderr().flush();
                        stderr_msg = trimmed.to_string();
                    }
                }
            }

            let status = child.wait().map_err(|e| format!("Pip wait error: {}", e))?;
            if !status.success() {
                return Err(format!("Failed to install package '{}': {}", pkg, stderr_msg));
            }

            println!("[Zenith Dependencies] ✓ Successfully installed [{}/{}] {}\n", idx + 1, total_pkgs, pkg);
            let _ = std::io::stdout().flush();
        }

        println!("[Zenith Dependencies] All dependencies installed successfully!\n");
        let _ = std::io::stdout().flush();
        Ok(())
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))??;

    emit_model_progress(
        app,
        model_id,
        "installing_deps",
        "Dependencies ready. Starting model download...",
        30,
        0,
        0,
    );

    Ok(())
}

/// Full model installation pipeline:
/// 1. Verifies bundled Python 3.12 runtime
/// 2. Checks and installs missing dependencies into %LOCALAPPDATA%/Zenith/environment
/// 3. Streams model files to .download
/// 4. Verifies SHA-256
/// 5. Renames .download -> final filename
/// 6. Saves state and emits completion
pub async fn install_model_pipeline(app: AppHandle, model_id: String) -> Result<String, String> {
    let normalized = normalize_model_id(&model_id).to_string();

    if !is_model_implemented(&normalized) {
        return Err(format!("Model '{}' is not available yet (Coming Soon).", model_id));
    }

    ensure_zenith_dirs(&app)?;

    // 1. Verify bundled Python runtime
    emit_model_progress(&app, &normalized, "checking_runtime", "Verifying bundled Python 3.12 runtime...", 5, 0, 0);
    let python_version = verify_bundled_python(&app)?;

    // 2. Load manifest
    let manifest = load_manifest(&app, &normalized)?;

    // Check if model weights & dependencies are already completely installed!
    let (weights_ok, _) = verify_installed_on_disk(&app, &manifest);
    let req_path = requirements_file_path(&app, &manifest.requirements)?;
    let (_installed, missing) = check_dependencies(&app, &req_path)?;

    if weights_ok && missing.is_empty() {
        println!("\n[Zenith Installer] ✓ Model '{}' is already fully installed and verified on disk.", normalized);
        let mut state_record = load_model_state(&app, &normalized);
        state_record.status = InstallStatus::Installed;
        state_record.installed_files = manifest.model_files.iter().map(|f| f.filename.clone()).collect();
        if state_record.installed_at.is_none() {
            state_record.installed_at = Some(chrono_iso_now());
        }
        state_record.error_message = None;
        let _ = save_model_state(&app, &normalized, &state_record);

        emit_model_progress(
            &app,
            &normalized,
            "complete",
            "Depth Anything V2 is already installed and ready!",
            100,
            manifest.total_bytes(),
            manifest.total_bytes(),
        );

        return Ok(format!("Model '{}' is already installed and ready.", normalized));
    }

    // 3. Update state to InstallingDependencies
    let mut state_record = load_model_state(&app, &normalized);
    state_record.status = InstallStatus::InstallingDependencies;
    state_record.error_message = None;
    let _ = save_model_state(&app, &normalized, &state_record);

    // 4. Check and install missing dependencies
    emit_model_progress(&app, &normalized, "checking_deps", "Checking shared Python environment...", 10, 0, 0);
    let req_path = requirements_file_path(&app, &manifest.requirements)?;
    let (installed, missing) = check_dependencies(&app, &req_path)?;

    if !installed.is_empty() {
        println!("[Zenith Dependencies] Already installed in environment: {}", installed.join(", "));
    }

    if !missing.is_empty() {
        install_missing_dependencies(&app, &normalized, &missing).await?;
    } else {
        println!("[Zenith Dependencies] All required dependencies are already installed.");
    }

    // 5. Update state to Downloading
    state_record.status = InstallStatus::Downloading;
    let _ = save_model_state(&app, &normalized, &state_record);

    // 6. Download and verify model files
    let downloaded_files = match download_model_manifest(&app, &manifest).await {
        Ok(files) => files,
        Err(err) => {
            state_record.status = if err.contains("cancelled") {
                InstallStatus::NotInstalled
            } else {
                InstallStatus::Error
            };
            state_record.error_message = Some(err.clone());
            let _ = save_model_state(&app, &normalized, &state_record);
            return Err(err);
        }
    };

    // 7. Mark as Installed
    state_record.status = InstallStatus::Installed;
    state_record.installed_files = downloaded_files
        .iter()
        .map(|p| p.file_name().unwrap_or_default().to_string_lossy().to_string())
        .collect();
    state_record.installed_at = Some(chrono_iso_now());
    state_record.error_message = None;
    save_model_state(&app, &normalized, &state_record)?;

    emit_model_progress(
        &app,
        &normalized,
        "complete",
        "Depth Anything V2 is ready for inference!",
        100,
        manifest.total_bytes(),
        manifest.total_bytes(),
    );

    println!("\n[Zenith Installer] ✓ Depth Anything V2 is fully installed and ready for inference!\n");

    Ok(format!("Model '{}' installed successfully using Python {}", normalized, python_version))
}

/// Cancels an active download or installation
pub fn cancel_model_pipeline(_app: &AppHandle, _model_id: &str) {
    GLOBAL_DOWNLOAD_CANCEL.store(true, std::sync::atomic::Ordering::SeqCst);
}

/// Removes downloaded model files and resets state to NotInstalled
pub fn remove_model_pipeline(app: &AppHandle, model_id: &str) -> Result<(), String> {
    let normalized = normalize_model_id(model_id);
    let dir = model_weights_dir(app, normalized);

    if dir.exists() {
        std::fs::remove_dir_all(&dir)
            .map_err(|e| format!("Failed removing model directory {}: {}", dir.display(), e))?;
    }

    let mut state_record = load_model_state(app, normalized);
    state_record.status = InstallStatus::NotInstalled;
    state_record.installed_files.clear();
    state_record.installed_at = None;
    state_record.error_message = None;
    save_model_state(app, normalized, &state_record)?;

    Ok(())
}

fn chrono_iso_now() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| format!("{}", d.as_secs()))
        .unwrap_or_else(|_| "0".to_string())
}
