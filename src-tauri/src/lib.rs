mod system;
mod filesystem;
mod export;
mod window;

pub mod python;
pub mod models;
pub mod commands;

pub use system::*;
pub use filesystem::*;
pub use export::*;
pub use window::*;

pub use python::runtime::{
    check_runtime_installed, get_runtime_info, get_zenith_data_dir, install_runtime,
};
pub use commands::model::{
    cancel_model_installation, download_model_weights, get_model_install_status, get_model_status,
    install_model, install_model_env, remove_model,
};
pub use commands::inference::{cancel_inference, generate, run_inference};

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            // Ensure Zenith data directories exist on startup
            let handle = app.handle();
            let _ = python::runtime::ensure_zenith_dirs(handle);

            // Explicitly set window icon for Windows taskbar and window header
            if let Some(window) = app.get_webview_window("main") {
                if let Some(icon) = app.default_window_icon() {
                    let _ = window.set_icon(icon.clone());
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Window controls
            minimize_window,
            toggle_maximize_window,
            close_window,
            // System
            get_system_stats,
            // Runtime
            check_runtime_installed,
            install_runtime,
            get_runtime_info,
            get_zenith_data_dir,
            // Model management
            get_model_status,
            get_model_install_status,
            install_model,
            cancel_model_installation,
            remove_model,
            install_model_env,
            download_model_weights,
            // Inference
            run_inference,
            generate,
            cancel_inference,
            // Filesystem
            read_directory_tree,
            open_folder_dialog,
            open_file_dialog,
            open_files_dialog,
            open_save_folder_dialog,
            read_image_data_url,
            read_file_binary,
            save_temp_image,
            // Export
            export_files,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
