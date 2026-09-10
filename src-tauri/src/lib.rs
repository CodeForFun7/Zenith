mod system;
mod filesystem;
mod export;
mod runtime;
mod model_mgr;
mod inference;
mod window;

pub use system::*;
pub use filesystem::*;
pub use export::*;
pub use runtime::*;
pub use model_mgr::*;
pub use inference::*;
pub use window::*;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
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
            get_model_install_status,
            install_model_env,
            download_model_weights,
            // Inference
            run_inference,
            cancel_inference,
            // Filesystem
            read_directory_tree,
            open_folder_dialog,
            open_file_dialog,
            open_files_dialog,
            open_save_folder_dialog,
            read_image_data_url,
            read_file_binary,
            // Export
            export_files,
            export_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application")
}
