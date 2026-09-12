use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::mpsc;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Option<Vec<FileEntry>>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FolderDialogResult {
    pub path: String,
    pub tree: FileEntry,
}

const ACCEPTED_3D_EXTENSIONS: &[&str] = &[
    "obj", "glb", "ply",
];

#[tauri::command]
pub fn read_directory_tree(path: String, max_depth: Option<u32>) -> Result<FileEntry, String> {
    let depth = max_depth.unwrap_or(10);
    read_entry(Path::new(&path), depth).map_err(|e| e.to_string())
}

fn read_entry(path: &Path, depth: u32) -> std::io::Result<FileEntry> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string_lossy().to_string());
    let path_str = path.to_string_lossy().to_string();
    let is_dir = path.is_dir();

    if is_dir && depth > 0 {
        let mut children: Vec<FileEntry> = match path.read_dir() {
            Ok(entries) => entries
                .filter_map(|e| e.ok())
                .filter_map(|e| read_entry(&e.path(), depth - 1).ok())
                .filter(|entry| {
                    if entry.is_dir {
                        // Only keep subdirectories if they have at least one accepted 3D file or folder
                        entry.children.as_ref().map_or(false, |c| !c.is_empty())
                    } else {
                        true
                    }
                })
                .collect(),
            Err(_) => vec![],
        };
        // Dirs first, then files, both sorted alphabetically
        children.sort_by(|a, b| {
            b.is_dir
                .cmp(&a.is_dir)
                .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
        Ok(FileEntry {
            name,
            path: path_str,
            is_dir: true,
            children: Some(children),
        })
    } else if is_dir {
        Ok(FileEntry {
            name,
            path: path_str,
            is_dir: true,
            children: Some(vec![]),
        })
    } else {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();
        if !ACCEPTED_3D_EXTENSIONS.contains(&ext.as_str()) {
            return Err(std::io::Error::new(
                std::io::ErrorKind::InvalidData,
                "Not an accepted 3D file",
            ));
        }

        Ok(FileEntry {
            name,
            path: path_str,
            is_dir: false,
            children: None,
        })
    }
}

fn file_path_to_string(fp: tauri_plugin_dialog::FilePath) -> Result<String, String> {
    let path_buf: PathBuf = fp.into_path().map_err(|e| e.to_string())?;
    Ok(path_buf.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn open_folder_dialog(app: tauri::AppHandle) -> Result<Option<FolderDialogResult>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = mpsc::channel();
    app.dialog().file().pick_folder(move |folder_path| {
        let _ = tx.send(folder_path);
    });

    let folder_path = rx.recv().map_err(|e| e.to_string())?;
    match folder_path {
        Some(path) => {
            let path_str = file_path_to_string(path)?;
            let tree = read_entry(Path::new(&path_str), 10).map_err(|e| e.to_string())?;
            Ok(Some(FolderDialogResult { path: path_str, tree }))
        }
        None => Ok(None),
    }
}

#[derive(Deserialize)]
pub struct FileFilter {
    pub name: String,
    pub extensions: Vec<String>,
}

#[tauri::command]
pub async fn open_file_dialog(
    app: tauri::AppHandle,
    filters: Option<Vec<FileFilter>>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = mpsc::channel();
    let mut dialog = app.dialog().file();
    if let Some(fs) = filters {
        for f in fs {
            let exts: Vec<&str> = f.extensions.iter().map(|s| s.as_str()).collect();
            dialog = dialog.add_filter(&f.name, &exts);
        }
    }
    dialog.pick_file(move |file_path| {
        let _ = tx.send(file_path);
    });

    let file_path = rx.recv().map_err(|e| e.to_string())?;
    match file_path {
        Some(path) => {
            let path_str = file_path_to_string(path)?;
            Ok(Some(path_str))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn open_files_dialog(
    app: tauri::AppHandle,
    filters: Option<Vec<FileFilter>>,
) -> Result<Option<Vec<String>>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = mpsc::channel();
    let mut dialog = app.dialog().file();
    if let Some(fs) = filters {
        for f in fs {
            let exts: Vec<&str> = f.extensions.iter().map(|s| s.as_str()).collect();
            dialog = dialog.add_filter(&f.name, &exts);
        }
    }
    dialog.pick_files(move |file_paths| {
        let _ = tx.send(file_paths);
    });

    let file_paths = rx.recv().map_err(|e| e.to_string())?;
    match file_paths {
        Some(paths) => {
            let mut list = Vec::new();
            for p in paths {
                list.push(file_path_to_string(p)?);
            }
            Ok(Some(list))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn open_save_folder_dialog(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = mpsc::channel();
    app.dialog().file().pick_folder(move |folder_path| {
        let _ = tx.send(folder_path);
    });

    let folder_path = rx.recv().map_err(|e| e.to_string())?;
    match folder_path {
        Some(path) => {
            let path_str = file_path_to_string(path)?;
            Ok(Some(path_str))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub fn read_image_data_url(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("Failed to read image file: {}", e))?;
    let ext = std::path::Path::new(&path)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("png")
        .to_lowercase();

    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "tif" | "tiff" => "image/tiff",
        _ => "image/png",
    };

    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(format!("data:{};base64,{}", mime, b64))
}

#[tauri::command]
pub fn read_file_binary(path: String) -> Result<Vec<u8>, String> {
    std::fs::read(&path).map_err(|e| format!("Failed to read file: {}", e))
}

#[tauri::command]
pub fn save_temp_image(
    app: tauri::AppHandle,
    filename: String,
    base64_data: String,
) -> Result<String, String> {
    use base64::Engine;
    use crate::python::runtime::zenith_data_dir;

    let inputs_dir = zenith_data_dir(&app).join("inputs");
    std::fs::create_dir_all(&inputs_dir)
        .map_err(|e| format!("Failed to create inputs dir: {}", e))?;

    let clean_b64 = if let Some(idx) = base64_data.find(',') {
        &base64_data[idx + 1..]
    } else {
        &base64_data
    };

    let bytes = base64::engine::general_purpose::STANDARD
        .decode(clean_b64.trim())
        .map_err(|e| format!("Failed to decode base64: {}", e))?;

    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis().to_string())
        .unwrap_or_else(|_| "temp".to_string());

    let safe_filename = std::path::Path::new(&filename)
        .file_name()
        .map(|f| f.to_string_lossy().to_string())
        .unwrap_or_else(|| "imported_image.png".to_string());

    let target_path = inputs_dir.join(format!("{}_{}", timestamp, safe_filename));
    std::fs::write(&target_path, bytes)
        .map_err(|e| format!("Failed to write temp image {}: {}", target_path.display(), e))?;

    Ok(target_path.to_string_lossy().to_string())
}

